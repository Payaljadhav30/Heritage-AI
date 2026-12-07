import math

from django.db import transaction
from rest_framework import mixins, serializers, viewsets
from rest_framework.decorators import action
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.response import Response

from apps.accounts.permissions import CanContribute, IsAdminRole, is_admin
from apps.monuments.models import Monument
from apps.photocollections.validation import UploadRejected, validate_image_upload

from .models import Contribution, ModerationEvent

SUGGEST_RADIUS_KM = 5.0


def haversine_km(a_lat, a_lon, b_lat, b_lon):
    r = 6371.0
    p1, p2 = math.radians(a_lat), math.radians(b_lat)
    dp, dl = p2 - p1, math.radians(b_lon - a_lon)
    h = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(h))


def suggest_monument(lat, lon):
    best = None
    for m in Monument.objects.exclude(latitude=None).exclude(longitude=None):
        d = haversine_km(lat, lon, float(m.latitude), float(m.longitude))
        if d <= SUGGEST_RADIUS_KM and (best is None or d < best[1]):
            best = (m, d)
    return best


class EventSerializer(serializers.ModelSerializer):
    moderator = serializers.CharField(source="moderator.username", default=None)

    class Meta:
        model = ModerationEvent
        fields = ["from_status", "to_status", "reason", "moderator", "created_at"]


class ContributionSerializer(serializers.ModelSerializer):
    history = EventSerializer(many=True, read_only=True)
    photo_url = serializers.SerializerMethodField()
    suggested_monument_name = serializers.CharField(source="suggested_monument.name", default=None, read_only=True)

    class Meta:
        model = Contribution
        fields = ["id", "monument", "suggested_monument", "suggested_monument_name", "photo", "photo_url",
                  "contributor_name", "location_text", "description", "licence", "consent_given", "gps_lat", "gps_lon",
                  "status", "created_at", "history"]
        read_only_fields = ["suggested_monument", "gps_lat", "gps_lon", "status"]
        extra_kwargs = {"photo": {"write_only": True}}

    def get_photo_url(self, obj):
        req = self.context.get("request")
        return req.build_absolute_uri(obj.photo.url) if req and obj.photo else None

    def validate_consent_given(self, v):
        if v is not True:
            raise serializers.ValidationError("You must consent to the licence to contribute.")
        return v

    def validate_photo(self, f):
        try:
            validate_image_upload(f)
        except UploadRejected as exc:
            raise serializers.ValidationError(str(exc)) from exc
        return f


class ContributionViewSet(mixins.CreateModelMixin, mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet):
    serializer_class = ContributionSerializer
    parser_classes = [MultiPartParser, FormParser]
    filterset_fields = ["status", "monument"]

    def get_permissions(self):
        if self.action == "moderate":
            return [IsAdminRole()]
        return [CanContribute()]

    def get_queryset(self):
        qs = Contribution.objects.prefetch_related("history").select_related("suggested_monument")
        return qs if is_admin(self.request.user) else qs.filter(contributor=self.request.user)

    def perform_create(self, serializer):
        from apps.imaging.analysis import read_exif

        c = serializer.save(contributor=self.request.user, status=Contribution.Status.PENDING)
        _, lat, lon = read_exif(c.photo.path)
        if lat is not None and lon is not None:
            c.gps_lat, c.gps_lon = lat, lon
            s = suggest_monument(lat, lon)
            if s:
                c.suggested_monument = s[0]  # suggestion only — status stays pending
            c.save()
        ModerationEvent.objects.create(contribution=c, moderator=None, from_status="", to_status="pending", reason="Submitted")

    @action(detail=True, methods=["post"])
    @transaction.atomic
    def moderate(self, request, pk=None):
        c = self.get_object()
        to = request.data.get("status")
        reason = (request.data.get("reason") or "").strip()
        if to not in ("approved", "rejected", "pending"):
            return Response({"detail": "status must be approved, rejected or pending."}, status=400)
        if to == "rejected" and not reason:
            return Response({"detail": "A reason is required to reject."}, status=400)
        if to == "approved" and not (c.monument_id or request.data.get("monument")):
            return Response({"detail": "Choose the monument before approving (GPS suggestions are never auto-applied)."}, status=400)
        if request.data.get("monument"):
            c.monument_id = int(request.data["monument"])
        ModerationEvent.objects.create(contribution=c, moderator=request.user, from_status=c.status, to_status=to, reason=reason)
        c.status = to
        c.save()
        c = Contribution.objects.prefetch_related("history").get(pk=c.pk)
        return Response(ContributionSerializer(c, context={"request": request}).data)
