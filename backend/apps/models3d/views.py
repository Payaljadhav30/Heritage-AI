import os
import tempfile
from pathlib import Path

from django.conf import settings
from django.core.files import File
from rest_framework import serializers, viewsets
from rest_framework.decorators import action
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response

from apps.accounts.permissions import IsAdminOrReadOnly, IsResearcherOrAdmin, is_admin, role_of
from apps.monuments.models import Monument

from .models import ModelVersion
from .services import IMPORT_FORMATS, prepare_import


class ModelVersionSerializer(serializers.ModelSerializer):
    display_url = serializers.SerializerMethodField()
    provenance_text = serializers.CharField(read_only=True)
    monument_slug = serializers.CharField(source="monument.slug", read_only=True)
    monument_name = serializers.CharField(source="monument.name", read_only=True)
    hotspot_count = serializers.IntegerField(source="hotspots.count", read_only=True)

    class Meta:
        model = ModelVersion
        fields = ["id", "monument", "monument_slug", "monument_name", "label", "origin", "kind", "status", "display_url",
                  "file_format", "file_size_bytes", "run", "source_collection", "tool", "tool_version", "platform",
                  "produced_on", "attribution", "notes", "provenance_text", "hotspot_count", "created_at"]
        read_only_fields = ["origin", "kind", "file_format", "file_size_bytes", "run", "display_url"]

    def get_display_url(self, obj):
        f = obj.display_file or obj.source_file
        if not f:
            return None
        req = self.context.get("request")
        return req.build_absolute_uri(f.url) if req else f.url


class ModelVersionViewSet(viewsets.ModelViewSet):
    serializer_class = ModelVersionSerializer
    permission_classes = [IsAdminOrReadOnly]
    filterset_fields = ["monument", "status", "origin", "kind"]
    parser_classes = [JSONParser, MultiPartParser, FormParser]
    http_method_names = ["get", "patch", "delete", "post", "head", "options"]

    def get_queryset(self):
        qs = ModelVersion.objects.select_related("monument").order_by("-created_at")
        slug = self.request.query_params.get("monument_slug")
        if slug:
            qs = qs.filter(monument__slug=slug)
        if not is_admin(self.request.user):
            qs = qs.filter(status="published", monument__status="published")
        return qs

    def create(self, request, *args, **kwargs):
        return Response({"detail": "Use /api/models/import/ or start a reconstruction run."}, status=405)

    @action(detail=False, methods=["post"], url_path="import")
    def import_external(self, request):
        if not is_admin(request.user):
            return Response({"detail": "Administrator role required."}, status=403)
        f = request.FILES.get("file")
        origin = request.data.get("origin", "external")
        if origin not in ("external", "demo_sample"):
            return Response({"detail": "origin must be 'external' or 'demo_sample'."}, status=400)
        if not f:
            return Response({"detail": "No file uploaded (field: file)."}, status=400)
        ext = Path(f.name).suffix.lower().lstrip(".")
        if ext not in IMPORT_FORMATS:
            return Response({"detail": f"Unsupported format .{ext}."}, status=400)
        if f.size > settings.MAX_MODEL_UPLOAD_MB * 1024 * 1024:
            return Response({"detail": f"File exceeds {settings.MAX_MODEL_UPLOAD_MB} MB."}, status=400)
        tool = (request.data.get("tool") or "").strip()
        if origin == "external" and not tool:
            return Response({"detail": "Provenance required: name the tool used to reconstruct it."}, status=400)
        if origin == "demo_sample" and not (request.data.get("attribution") or "").strip():
            return Response({"detail": "Attribution (creator and licence) is required for demo sample models."}, status=400)
        try:
            monument = Monument.objects.get(pk=request.data.get("monument"))
        except (Monument.DoesNotExist, ValueError, TypeError):
            return Response({"detail": "Unknown monument."}, status=400)
        with tempfile.TemporaryDirectory() as td:
            src = Path(td) / f"upload.{ext}"
            with open(src, "wb") as out:
                for chunk in f.chunks():
                    out.write(chunk)
            try:
                display, kind, fmt, log = prepare_import(src)
            except Exception as exc:  # noqa: BLE001
                return Response({"detail": f"Could not read the model: {exc}"}, status=400)
            mv = ModelVersion(
                monument=monument, label=(request.data.get("label") or f"{monument.name} — imported")[:200], origin=origin,
                kind=kind, file_format=fmt, tool=tool[:120], tool_version=(request.data.get("tool_version") or "")[:60],
                platform=(request.data.get("platform") or "")[:120], produced_on=request.data.get("produced_on") or None,
                attribution=request.data.get("attribution") or "", notes=request.data.get("notes") or "",
                conversion_log=log, created_by=request.user,
                source_collection_id=request.data.get("source_collection") or None,
            )
            with open(src, "rb") as fh:
                mv.source_file.save(f"source.{ext}", File(fh), save=False)
            with open(display, "rb") as fh:
                mv.display_file.save(f"display.{fmt}", File(fh), save=False)
            mv.file_size_bytes = mv.display_file.size
            mv.save()
        from apps.quality.tasks import generate_reports_for

        generate_reports_for(mv)
        return Response(ModelVersionSerializer(mv, context={"request": request}).data, status=201)

    @action(detail=True, methods=["get"])
    def quality(self, request, pk=None):
        mv = self.get_object()
        r = getattr(mv, "quality_report", None)
        if not r:
            return Response({"detail": "No quality report yet."}, status=404)
        return Response({"metrics": r.metrics, "findings": r.findings, "limitations": r.limitations,
                         "generated_at": r.generated_at})

    @action(detail=True, methods=["get"])
    def coverage(self, request, pk=None):
        mv = self.get_object()
        if not (is_admin(request.user) or role_of(request.user) == "researcher"):
            return Response({"detail": "Researcher or admin role required."}, status=403)
        r = getattr(mv, "coverage_report", None)
        if not r:
            return Response({"detail": "Coverage needs camera poses from a local COLMAP run; this model has none."}, status=404)
        return Response({"camera_count": r.camera_count, "sectors": r.sectors, "elevation": r.elevation,
                         "suggestions": r.suggestions, "cameras": r.cameras, "limitations": r.limitations})

    @action(detail=True, methods=["post"])
    def publish(self, request, pk=None):
        mv = self.get_object()
        if not is_admin(request.user):
            return Response({"detail": "Administrator role required."}, status=403)
        mv.status = "published" if request.data.get("publish", True) not in (False, "false") else "draft"
        mv.save(update_fields=["status"])
        return Response(ModelVersionSerializer(mv, context={"request": request}).data)

    @action(detail=True, methods=["post"])
    def compare(self, request, pk=None):
        from apps.quality.analysis import compare
        from apps.quality.models import ChangeComparison

        if not (is_admin(request.user) or role_of(request.user) == "researcher"):
            return Response({"detail": "Researcher or admin role required."}, status=403)
        a = self.get_object()
        try:
            b = self.get_queryset().get(pk=request.data.get("other"))
            metrics = compare((a.display_file or a.source_file).path, (b.display_file or b.source_file).path)
        except ModelVersion.DoesNotExist:
            return Response({"detail": "Unknown model version to compare with."}, status=400)
        except ValueError as exc:
            return Response({"detail": str(exc)}, status=400)
        lim = ("Relative difference only: both models are centred and scaled to their own bounding box before comparison, "
               "so absolute size changes are not detected and alignment is approximate (no registration step).")
        ChangeComparison.objects.create(a=a, b=b, metrics=metrics, limitations=lim)
        return Response({"label": "relative difference", "metrics": metrics, "limitations": lim})

    def perform_destroy(self, instance):
        for f in (instance.display_file, instance.source_file):
            if f and os.path.exists(f.path):
                f.delete(save=False)
        instance.delete()


__all__ = ["ModelVersionViewSet", "IsResearcherOrAdmin"]
