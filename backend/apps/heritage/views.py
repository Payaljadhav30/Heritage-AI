from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import serializers, viewsets
from rest_framework.decorators import action, api_view, permission_classes, throttle_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle

from apps.accounts.permissions import IsAdminRole, is_admin
from apps.jobs.services import enqueue
from apps.jobs.views import JobSerializer
from apps.monuments.models import DEMO_LABEL, Monument

from . import services
from .llm import provider_status
from .models import MT_LABEL, SECTION_KINDS, UNAVAILABLE_TEXT, Claim, ContentSection, QAQuery, Source, SourcePassage
from .retrieval import add_manual_passage


class PassageSerializer(serializers.ModelSerializer):
    class Meta:
        model = SourcePassage
        fields = ["id", "section_heading", "text", "retrieved_at"]


class SourceSerializer(serializers.ModelSerializer):
    passage_count = serializers.IntegerField(source="passages.count", read_only=True)

    class Meta:
        model = Source
        fields = ["id", "monument", "kind", "title", "url", "publisher", "retrieved_at", "notes", "passage_count"]
        read_only_fields = ["retrieved_at"]


class ClaimSerializer(serializers.ModelSerializer):
    passages = PassageSerializer(many=True, read_only=True)

    class Meta:
        model = Claim
        fields = ["id", "text", "status", "rejection_reason", "order", "passages"]


class SectionSerializer(serializers.ModelSerializer):
    kind_display = serializers.CharField(source="get_kind_display", read_only=True)
    label_display = serializers.CharField(source="get_label_display", read_only=True)
    display_body = serializers.CharField(read_only=True)
    sources = SourceSerializer(many=True, read_only=True)
    notices = serializers.SerializerMethodField()

    class Meta:
        model = ContentSection
        fields = ["id", "monument", "kind", "kind_display", "language", "body", "display_body", "label", "label_display",
                  "origin", "is_published", "is_demo_data", "machine_translated", "sources", "verified_at", "updated_at",
                  "notices"]
        read_only_fields = ["label", "origin", "is_published", "machine_translated", "verified_at"]

    def get_notices(self, obj):
        n = []
        if obj.is_demo_data and obj.label != "verified":
            n.append(DEMO_LABEL)
        if obj.machine_translated and obj.label != "verified":
            n.append(MT_LABEL)
        if obj.label == "source_backed":
            n.append("Source-backed draft — not yet verified by an administrator.")
        if obj.label == "uncertain":
            n.append("Uncertain — not verified.")
        return n


class SectionAdminSerializer(SectionSerializer):
    claims = ClaimSerializer(many=True, read_only=True)
    source_ids = serializers.PrimaryKeyRelatedField(source="sources", many=True, write_only=True, required=False,
                                                    queryset=Source.objects.all())

    class Meta(SectionSerializer.Meta):
        fields = SectionSerializer.Meta.fields + ["claims", "source_ids"]


@api_view(["GET"])
@permission_classes([AllowAny])
def monument_content(request, slug):
    m = get_object_or_404(Monument, slug=slug)
    admin = is_admin(request.user)
    if m.status != "published" and not admin:
        return Response({"detail": "Not found."}, status=404)
    lang = request.query_params.get("lang", "en")
    qs = ContentSection.objects.filter(monument=m, language=lang).prefetch_related("sources")
    if not admin:
        qs = qs.filter(is_published=True)
    by_kind = {s.kind: s for s in qs}
    out = []
    for kind, label in SECTION_KINDS:
        s = by_kind.get(kind)
        if s:
            ser = SectionAdminSerializer if admin else SectionSerializer
            out.append(ser(s).data)
        else:
            out.append({"kind": kind, "kind_display": label, "label": "unavailable", "label_display": "Unavailable",
                        "display_body": UNAVAILABLE_TEXT, "sources": [], "notices": [], "language": lang})
    refs = SourceSerializer(m.sources.all(), many=True).data
    return Response({"monument": m.slug, "language": lang, "sections": out, "references": refs, "ai": provider_status()})


class SourceViewSet(viewsets.ModelViewSet):
    serializer_class = SourceSerializer
    permission_classes = [IsAdminRole]
    filterset_fields = ["monument", "kind"]
    queryset = Source.objects.all()

    def perform_create(self, serializer):
        serializer.save(added_by=self.request.user)

    @action(detail=True, methods=["get", "post"])
    def passages(self, request, pk=None):
        s = self.get_object()
        if request.method == "POST":
            text = (request.data.get("text") or "").strip()
            if len(text) < 20:
                return Response({"detail": "Passage text is too short."}, status=400)
            add_manual_passage(s, text, request.data.get("section_heading", ""))
        return Response(PassageSerializer(s.passages.all(), many=True).data)

    @action(detail=False, methods=["post"])
    def fetch(self, request):
        mid = request.data.get("monument")
        if not Monument.objects.filter(pk=mid).exists():
            return Response({"detail": "Unknown monument."}, status=400)
        job = enqueue("heritage.fetch_sources", {"monument_id": int(mid), "source_ids": request.data.get("source_ids")},
                      user=request.user)
        return Response(JobSerializer(job).data, status=202)


class SectionViewSet(viewsets.ModelViewSet):
    serializer_class = SectionAdminSerializer
    permission_classes = [IsAdminRole]
    filterset_fields = ["monument", "kind", "language", "label", "is_published"]
    queryset = ContentSection.objects.prefetch_related("claims__passages", "sources")

    def perform_update(self, serializer):
        s = serializer.save()
        if s.label == "verified":  # any edit removes verification
            s.label, s.verified_by, s.verified_at = ContentSection.Label.SOURCE_BACKED if s.sources.exists() else "uncertain", None, None
            s.save()

    def perform_create(self, serializer):
        s = serializer.save(origin=ContentSection.Origin.MANUAL)
        s.label = ContentSection.Label.SOURCE_BACKED if s.sources.exists() else ContentSection.Label.UNCERTAIN
        s.save()

    @action(detail=True, methods=["post"])
    def verify(self, request, pk=None):
        s = self.get_object()
        if not s.body.strip():
            return Response({"detail": "Cannot verify an empty section."}, status=400)
        if not s.sources.exists():
            return Response({"detail": "Add at least one source before verifying."}, status=400)
        s.label, s.verified_by, s.verified_at = ContentSection.Label.VERIFIED, request.user, timezone.now()
        s.is_demo_data = False
        s.save()
        s.claims.exclude(status=Claim.Status.REJECTED).update(status=Claim.Status.VERIFIED)
        return Response(SectionAdminSerializer(s).data)

    @action(detail=True, methods=["post"])
    def unverify(self, request, pk=None):
        s = self.get_object()
        s.label = ContentSection.Label.SOURCE_BACKED if s.sources.exists() else ContentSection.Label.UNCERTAIN
        s.verified_by = s.verified_at = None
        s.save()
        return Response(SectionAdminSerializer(s).data)

    @action(detail=True, methods=["post"])
    def publish(self, request, pk=None):
        s = self.get_object()
        s.is_published = request.data.get("publish", True) not in (False, "false")
        s.save(update_fields=["is_published"])
        return Response(SectionAdminSerializer(s).data)

    @action(detail=True, methods=["post"], url_path="claims/(?P<claim_id>[0-9]+)/reject")
    def reject_claim(self, request, pk=None, claim_id=None):
        s = self.get_object()
        c = get_object_or_404(Claim, pk=claim_id, section=s)
        c.status, c.rejection_reason = Claim.Status.REJECTED, request.data.get("reason", "")
        c.save()
        s.body = " ".join(x.text for x in s.claims.exclude(status=Claim.Status.REJECTED))
        if s.label == "verified":
            s.label, s.verified_by, s.verified_at = ContentSection.Label.SOURCE_BACKED, None, None
        s.save()
        return Response(SectionAdminSerializer(s).data)

    @action(detail=False, methods=["post"])
    def draft(self, request):
        if not provider_status()["enabled"]:
            return Response({"detail": provider_status()["message"]}, status=409)
        mid = request.data.get("monument")
        kinds = [k for k in request.data.get("kinds", []) if k in dict(SECTION_KINDS)]
        if not Monument.objects.filter(pk=mid).exists() or not kinds:
            return Response({"detail": "monument and kinds are required."}, status=400)
        job = enqueue("heritage.draft_sections", {"monument_id": int(mid), "kinds": kinds}, user=request.user)
        return Response(JobSerializer(job).data, status=202)

    @action(detail=True, methods=["post"])
    def translate(self, request, pk=None):
        s = self.get_object()
        try:
            tr = services.translate_section(s, request.data.get("language"))
        except services.AIDisabled as exc:
            return Response({"detail": str(exc)}, status=409)
        except ValueError as exc:
            return Response({"detail": str(exc)}, status=400)
        return Response(SectionAdminSerializer(tr).data, status=201)

    @action(detail=True, methods=["post"], url_path="draft-quiz")
    def draft_quiz(self, request, pk=None):
        from apps.quizzes.views import QuestionSerializer

        s = self.get_object()
        try:
            qs = services.draft_quiz(s, int(request.data.get("n", 3)))
        except services.AIDisabled as exc:
            return Response({"detail": str(exc)}, status=409)
        except ValueError as exc:
            return Response({"detail": str(exc)}, status=400)
        return Response(QuestionSerializer(qs, many=True).data, status=201)


class AskThrottle(ScopedRateThrottle):
    scope_attr = "throttle_scope"


@api_view(["POST"])
@permission_classes([AllowAny])
@throttle_classes([AskThrottle])
def ask(request, slug):
    m = get_object_or_404(Monument, slug=slug, status="published")
    q = (request.data.get("question") or "").strip()
    if not q or len(q) > 500:
        return Response({"detail": "Ask a question of 1–500 characters."}, status=400)
    hotspot = None
    if request.data.get("hotspot"):
        from apps.hotspots.models import Hotspot

        hotspot = Hotspot.objects.filter(pk=request.data["hotspot"], model_version__monument=m, is_published=True).first()
    res = services.answer_question(m, q, hotspot)
    QAQuery.objects.create(monument=m, hotspot=hotspot, question=q, answer=res["answer"], answered=res["answered"],
                           citations=res["citations"], used_ai=res["used_ai"])
    return Response({**res, "ai": provider_status(), "scope": "Answers use verified content only."})


ask.cls.throttle_scope = "ask"


@api_view(["GET"])
@permission_classes([AllowAny])
def ai_status(request):
    return Response(provider_status())
