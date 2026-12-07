from django.conf import settings
from django.db import transaction
from django.utils import timezone
from rest_framework import mixins, serializers, status, viewsets
from rest_framework.decorators import action
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response

from apps.accounts.permissions import IsAdminRole
from apps.jobs.services import enqueue
from apps.jobs.views import JobSerializer

from .models import Photo, PhotoCollection
from .validation import UploadRejected, validate_image_upload


class PhotoSerializer(serializers.ModelSerializer):
    url = serializers.SerializerMethodField()
    analysis = serializers.SerializerMethodField()

    class Meta:
        model = Photo
        fields = ["id", "original_filename", "url", "width", "height", "size_bytes", "excluded", "uploaded_at", "analysis"]

    def get_url(self, obj):
        f = obj.processing_copy or obj.original
        req = self.context.get("request")
        return req.build_absolute_uri(f.url) if req else f.url

    def get_analysis(self, obj):
        a = getattr(obj, "analysis", None)
        if not a:
            return None
        return {
            "label": a.label, "reasons": a.reasons, "blur_variance": a.blur_variance, "brightness": a.brightness,
            "contrast": a.contrast, "overexposed_pct": a.overexposed_pct, "underexposed_pct": a.underexposed_pct,
            "megapixels": a.megapixels, "phash": a.phash, "has_exif": a.has_exif, "exif": a.exif,
            "gps": [a.gps_lat, a.gps_lon] if a.gps_lat is not None else None, "camera": a.camera,
            "duplicate_of": a.duplicate_of_id, "histogram": a.histogram,
        }


class CollectionSerializer(serializers.ModelSerializer):
    monument_name = serializers.CharField(source="monument.name", read_only=True)
    monument_slug = serializers.CharField(source="monument.slug", read_only=True)
    photo_count = serializers.IntegerField(source="photos.count", read_only=True)

    class Meta:
        model = PhotoCollection
        fields = ["id", "monument", "monument_name", "monument_slug", "title", "description", "status", "review_reason",
                  "reviewed_at", "photo_count", "created_at"]
        read_only_fields = ["status", "review_reason", "reviewed_at"]


class CollectionViewSet(viewsets.ModelViewSet):
    """Admin-only management of photo collections (master prompt A4)."""

    queryset = PhotoCollection.objects.select_related("monument").order_by("-created_at")
    serializer_class = CollectionSerializer
    permission_classes = [IsAdminRole]
    filterset_fields = ["monument", "status"]
    parser_classes = [JSONParser, MultiPartParser, FormParser]

    def perform_create(self, serializer):
        serializer.save(created_by=self.request.user)

    @action(detail=True, methods=["get", "post"])
    def photos(self, request, pk=None):
        col = self.get_object()
        if request.method == "GET":
            qs = col.photos.select_related("analysis").order_by("id")
            return Response(PhotoSerializer(qs, many=True, context={"request": request}).data)
        if col.is_locked:
            return Response({"detail": "Collection is approved; photos can no longer be added."}, status=409)
        files = request.FILES.getlist("files")
        if not files:
            return Response({"detail": "No files received (field name: files)."}, status=400)
        if col.photos.count() + len(files) > settings.MAX_PHOTOS_PER_COLLECTION:
            return Response({"detail": f"Limit is {settings.MAX_PHOTOS_PER_COLLECTION} photos per collection."}, status=400)
        accepted, rejected = [], []
        for f in files:
            try:
                info = validate_image_upload(f)
            except UploadRejected as exc:
                rejected.append({"file": f.name, "reason": str(exc)})
                continue
            if col.photos.filter(sha256=info["sha256"]).exists():
                rejected.append({"file": f.name, "reason": "Exact same file is already in this collection."})
                continue
            photo = Photo(collection=col, original_filename=f.name[:255], sha256=info["sha256"], size_bytes=info["size"],
                          width=info["width"], height=info["height"], uploaded_by=request.user)
            photo.original.save(f.name, f, save=True)
            accepted.append(photo)
        if accepted and col.status == PhotoCollection.Status.DRAFT:
            col.status = PhotoCollection.Status.PHOTOS_UPLOADED
            col.save(update_fields=["status"])
        return Response({
            "accepted": PhotoSerializer(accepted, many=True, context={"request": request}).data,
            "rejected": rejected,
        }, status=201 if accepted else 400)

    @action(detail=True, methods=["post"])
    def analyse(self, request, pk=None):
        col = self.get_object()
        if not col.photos.exists():
            return Response({"detail": "Upload photos first."}, status=400)
        job = enqueue("imaging.analyse_collection", {"collection_id": col.id,
                                                      "feature_groups": bool(request.data.get("feature_groups"))},
                      user=request.user)
        return Response(JobSerializer(job).data, status=202)

    @action(detail=True, methods=["get"])
    def report(self, request, pk=None):
        col = self.get_object()
        rep = getattr(col, "report", None)
        if not rep:
            return Response({"detail": "No analysis has been run yet."}, status=404)
        return Response({
            "totals": rep.totals, "sufficiency": rep.sufficiency, "sufficiency_reason": rep.sufficiency_reason,
            "recommendations": rep.recommendations, "thresholds_used": rep.thresholds_used,
            "thresholds_note": "Thresholds are configurable heuristics, not scientific guarantees of reconstruction success.",
            "feature_groups": rep.feature_groups,
            "manual_groups": [{"name": g.name, "photo_ids": list(g.photos.values_list("id", flat=True)), "method": "manual"}
                              for g in col.manual_groups.all()],
            "generated_at": rep.generated_at,
        })

    @action(detail=True, methods=["post"], url_path="submit-for-review")
    def submit_for_review(self, request, pk=None):
        col = self.get_object()
        if col.status not in (PhotoCollection.Status.PHOTOS_UPLOADED, PhotoCollection.Status.REJECTED):
            return Response({"detail": f"Cannot submit from status '{col.status}'."}, status=409)
        col.status = PhotoCollection.Status.UNDER_REVIEW
        col.save(update_fields=["status"])
        return Response(CollectionSerializer(col).data)

    def _review(self, request, new_status):
        col = self.get_object()
        reason = (request.data.get("reason") or "").strip()
        if new_status == PhotoCollection.Status.REJECTED and not reason:
            return Response({"detail": "A reason is required to reject."}, status=400)
        if col.status not in (PhotoCollection.Status.UNDER_REVIEW, PhotoCollection.Status.PHOTOS_UPLOADED):
            return Response({"detail": f"Cannot review a collection in status '{col.status}'."}, status=409)
        if new_status == PhotoCollection.Status.APPROVED and not hasattr(col, "report"):
            return Response({"detail": "Run the photo analysis before approving."}, status=409)
        col.status, col.review_reason = new_status, reason
        col.reviewed_by, col.reviewed_at = request.user, timezone.now()
        col.save()
        return Response(CollectionSerializer(col).data)

    @action(detail=True, methods=["post"])
    def approve(self, request, pk=None):
        return self._review(request, PhotoCollection.Status.APPROVED)

    @action(detail=True, methods=["post"])
    def reject(self, request, pk=None):
        return self._review(request, PhotoCollection.Status.REJECTED)

    @action(detail=True, methods=["post"], url_path="manual-groups")
    def manual_groups(self, request, pk=None):
        from apps.imaging.models import ManualGroup

        col = self.get_object()
        ids = request.data.get("photo_ids") or []
        g = ManualGroup.objects.create(collection=col, name=(request.data.get("name") or "Group")[:120])
        g.photos.set(col.photos.filter(id__in=ids))
        return Response({"id": g.id, "name": g.name, "photo_ids": list(g.photos.values_list("id", flat=True)), "method": "manual"}, status=201)


class PhotoViewSet(mixins.DestroyModelMixin, mixins.UpdateModelMixin, viewsets.GenericViewSet):
    queryset = Photo.objects.select_related("collection")
    serializer_class = PhotoSerializer
    permission_classes = [IsAdminRole]
    http_method_names = ["patch", "delete"]

    def update(self, request, *args, **kwargs):
        photo = self.get_object()
        if "excluded" in request.data:
            photo.excluded = str(request.data["excluded"]).lower() in ("1", "true")
            photo.save(update_fields=["excluded"])
        return Response(PhotoSerializer(photo, context={"request": request}).data)

    @transaction.atomic
    def destroy(self, request, *args, **kwargs):
        photo = self.get_object()
        if photo.collection.is_locked:
            return Response({"detail": "Photos cannot be deleted after the collection is approved."}, status=409)
        for f in (photo.original, photo.processing_copy):
            if f:
                f.delete(save=False)
        photo.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
