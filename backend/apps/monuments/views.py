import django_filters
from django.db.models import Prefetch
from rest_framework import viewsets

from apps.accounts.permissions import IsAdminOrReadOnly, IsAdminRole, is_admin

from .models import Monument, MonumentImage
from .serializers import MonumentDetailSerializer, MonumentImageSerializer, MonumentListSerializer


class MonumentFilter(django_filters.FilterSet):
    state = django_filters.CharFilter(lookup_expr="iexact")
    period = django_filters.CharFilter(lookup_expr="icontains")

    class Meta:
        model = Monument
        fields = ["category", "state", "period", "status", "is_demo_data"]


class MonumentViewSet(viewsets.ModelViewSet):
    permission_classes = [IsAdminOrReadOnly]
    lookup_field = "slug"
    filterset_class = MonumentFilter
    search_fields = ["name", "summary", "state", "district", "dynasty", "period"]
    ordering_fields = ["name", "state", "created_at"]

    def get_queryset(self):
        from apps.models3d.models import ModelVersion

        qs = Monument.objects.prefetch_related(
            "images", Prefetch("model_versions", queryset=ModelVersion.objects.only("id", "status", "monument_id"))
        )
        if not is_admin(self.request.user):
            qs = qs.filter(status=Monument.Status.PUBLISHED)
        return qs

    def get_serializer_class(self):
        return MonumentListSerializer if self.action == "list" else MonumentDetailSerializer


class MonumentImageViewSet(viewsets.ModelViewSet):
    serializer_class = MonumentImageSerializer
    permission_classes = [IsAdminRole]

    def get_queryset(self):
        return MonumentImage.objects.filter(monument__slug=self.kwargs["monument_slug"])

    def perform_create(self, serializer):
        serializer.save(monument=Monument.objects.get(slug=self.kwargs["monument_slug"]))
