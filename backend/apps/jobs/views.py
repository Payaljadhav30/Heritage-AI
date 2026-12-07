from rest_framework import mixins, serializers, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.accounts.permissions import IsAdminRole

from .models import Job
from .services import request_cancel


class JobSerializer(serializers.ModelSerializer):
    class Meta:
        model = Job
        fields = [
            "id", "kind", "payload", "status", "attempts", "max_attempts", "current_stage", "cancel_requested",
            "log", "error", "result", "created_at", "started_at", "finished_at",
        ]


class JobViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet):
    queryset = Job.objects.all()
    serializer_class = JobSerializer
    permission_classes = [IsAdminRole]
    filterset_fields = ["kind", "status"]

    @action(detail=True, methods=["post"])
    def cancel(self, request, pk=None):
        job = request_cancel(self.get_object())
        return Response(JobSerializer(job).data)
