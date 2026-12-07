from rest_framework import serializers, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.accounts.permissions import IsAdminOrReadOnly, is_admin
from apps.heritage.models import Source

from .models import Hotspot, ScaleCalibration, Tour, TourStop


class SourceMiniSerializer(serializers.ModelSerializer):
    class Meta:
        model = Source
        fields = ["id", "title", "url", "kind", "retrieved_at"]


class HotspotSerializer(serializers.ModelSerializer):
    sources = SourceMiniSerializer(many=True, read_only=True)
    source_ids = serializers.PrimaryKeyRelatedField(source="sources", many=True, write_only=True, required=False,
                                                    queryset=Source.objects.all())

    class Meta:
        model = Hotspot
        fields = ["id", "model_version", "title", "category", "style", "description", "purpose", "historical_importance",
                  "cultural_importance", "relation_to_monument", "position", "normal", "camera_position", "sources",
                  "source_ids", "image_url", "image_credit", "is_verified", "is_published", "is_demo_data", "order",
                  "updated_at"]

    def validate_position(self, v):
        if not (isinstance(v, list) and len(v) == 3 and all(isinstance(x, (int, float)) for x in v)):
            raise serializers.ValidationError("position must be [x, y, z] numbers.")
        return v


class HotspotViewSet(viewsets.ModelViewSet):
    serializer_class = HotspotSerializer
    permission_classes = [IsAdminOrReadOnly]
    filterset_fields = ["model_version", "category"]

    def get_queryset(self):
        qs = Hotspot.objects.prefetch_related("sources").select_related("model_version")
        if not is_admin(self.request.user):
            qs = qs.filter(is_published=True, model_version__status="published")
        return qs


class TourStopSerializer(serializers.ModelSerializer):
    hotspot_detail = HotspotSerializer(source="hotspot", read_only=True)

    class Meta:
        model = TourStop
        fields = ["id", "hotspot", "order", "narration", "hotspot_detail"]


class TourSerializer(serializers.ModelSerializer):
    stops = TourStopSerializer(many=True, read_only=True)
    stop_hotspot_ids = serializers.ListField(child=serializers.IntegerField(), write_only=True, required=False)

    class Meta:
        model = Tour
        fields = ["id", "model_version", "title", "description", "is_published", "stops", "stop_hotspot_ids"]

    def _set_stops(self, tour, ids):
        tour.stops.all().delete()
        valid = set(Hotspot.objects.filter(model_version=tour.model_version, id__in=ids).values_list("id", flat=True))
        for i, hid in enumerate(h for h in ids if h in valid):
            TourStop.objects.create(tour=tour, hotspot_id=hid, order=i)

    def create(self, data):
        ids = data.pop("stop_hotspot_ids", [])
        tour = super().create(data)
        self._set_stops(tour, ids)
        return tour

    def update(self, tour, data):
        ids = data.pop("stop_hotspot_ids", None)
        tour = super().update(tour, data)
        if ids is not None:
            self._set_stops(tour, ids)
        return tour


class TourViewSet(viewsets.ModelViewSet):
    serializer_class = TourSerializer
    permission_classes = [IsAdminOrReadOnly]
    filterset_fields = ["model_version"]

    def get_queryset(self):
        qs = Tour.objects.prefetch_related("stops__hotspot")
        if not is_admin(self.request.user):
            qs = qs.filter(is_published=True, model_version__status="published")
        return qs


class ScaleSerializer(serializers.ModelSerializer):
    metres_per_unit = serializers.FloatField(read_only=True)

    class Meta:
        model = ScaleCalibration
        fields = ["id", "model_version", "point_a", "point_b", "real_distance_m", "note", "metres_per_unit"]


class ScaleViewSet(viewsets.ModelViewSet):
    serializer_class = ScaleSerializer
    permission_classes = [IsAdminOrReadOnly]
    filterset_fields = ["model_version"]
    queryset = ScaleCalibration.objects.all()

    @action(detail=True, methods=["post"])
    def measure(self, request, pk=None):
        import math

        cal = self.get_object()
        a, b = request.data.get("a"), request.data.get("b")
        try:
            d = math.dist(a, b) * cal.metres_per_unit
        except (TypeError, ValueError):
            return Response({"detail": "a and b must be [x, y, z]."}, status=400)
        return Response({"approx_distance_m": round(d, 3), "label": "Approximate — based on admin scale calibration"})
