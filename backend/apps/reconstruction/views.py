from rest_framework import mixins, serializers, viewsets
from rest_framework.decorators import action, api_view, permission_classes
from rest_framework.response import Response

from apps.accounts.permissions import IsAdminRole
from apps.jobs.services import request_cancel
from apps.photocollections.models import PhotoCollection

from . import tools
from .backends import PROFILES
from .models import ReconstructionRun, RunStage
from .services import GuardError, create_run, requeue, resource_guard


class StageSerializer(serializers.ModelSerializer):
    class Meta:
        model = RunStage
        fields = ["id", "order", "name", "status", "command", "exit_code", "message", "seconds", "peak_memory_mb",
                  "started_at", "finished_at"]


class RunSerializer(serializers.ModelSerializer):
    stages = StageSerializer(many=True, read_only=True)
    monument_name = serializers.CharField(source="collection.monument.name", read_only=True)
    collection_title = serializers.CharField(source="collection.title", read_only=True)
    model_version_id = serializers.SerializerMethodField()

    class Meta:
        model = ReconstructionRun
        fields = ["id", "collection", "collection_title", "monument_name", "backend", "profile", "parameters", "status",
                  "result_kind", "failure_reason", "last_completed_stage", "image_count", "registered_images",
                  "peak_memory_mb", "tool_versions", "job", "created_at", "started_at", "finished_at", "stages",
                  "model_version_id"]

    def get_model_version_id(self, obj):
        mv = getattr(obj, "model_version", None)
        return mv.id if mv else None


class RunViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, mixins.CreateModelMixin, viewsets.GenericViewSet):
    queryset = ReconstructionRun.objects.select_related("collection__monument").prefetch_related("stages")
    serializer_class = RunSerializer
    permission_classes = [IsAdminRole]
    filterset_fields = ["collection", "status"]

    def create(self, request, *args, **kwargs):
        try:
            col = PhotoCollection.objects.get(pk=request.data.get("collection"))
        except (PhotoCollection.DoesNotExist, ValueError, TypeError):
            return Response({"detail": "Unknown collection."}, status=400)
        try:
            run = create_run(col, request.data.get("profile", "standard"), request.user,
                             high_override=bool(request.data.get("high_override")),
                             exclude_poor=request.data.get("exclude_poor", True) not in (False, "false", "0"))
        except GuardError as exc:
            return Response({"detail": str(exc)}, status=409)
        return Response(RunSerializer(run).data, status=201)

    @action(detail=True, methods=["get"])
    def logs(self, request, pk=None):
        run = self.get_object()
        return Response({
            "job_log": run.job.log if run.job else "",
            "stages": [{"name": s.name, "status": s.status, "command": s.command, "exit_code": s.exit_code,
                        "message": s.message, "log": s.log} for s in run.stages.all()],
        })

    @action(detail=True, methods=["post"])
    def cancel(self, request, pk=None):
        run = self.get_object()
        if run.job:
            request_cancel(run.job)
            run.job.refresh_from_db()
            if run.job.status == "cancelled" and run.status == "pending":
                run.status, run.failure_reason = "cancelled", "Cancelled before start."
                run.save()
        return Response(RunSerializer(run).data)

    @action(detail=True, methods=["post"])
    def retry(self, request, pk=None):
        try:
            run = requeue(self.get_object(), request.user)
        except GuardError as exc:
            return Response({"detail": str(exc)}, status=409)
        return Response(RunSerializer(run).data)

    @action(detail=False, methods=["post"])
    def precheck(self, request):
        try:
            col = PhotoCollection.objects.get(pk=request.data.get("collection"))
            return Response({"ok": True, **resource_guard(col, request.data.get("profile", "standard"),
                                                          bool(request.data.get("high_override")))})
        except PhotoCollection.DoesNotExist:
            return Response({"detail": "Unknown collection."}, status=400)
        except GuardError as exc:
            return Response({"ok": False, "detail": str(exc)})


@api_view(["GET"])
@permission_classes([IsAdminRole])
def system_tools(request):
    if request.query_params.get("refresh"):
        tools.detect.cache_clear()
    from apps.heritage.llm import provider_status

    return Response({"tools": tools.detect(), "resources": tools.resources(), "profiles": PROFILES,
                     "ai": provider_status()})
