from rest_framework import serializers

from .models import Monument, MonumentImage


class MonumentImageSerializer(serializers.ModelSerializer):
    url = serializers.SerializerMethodField()

    class Meta:
        model = MonumentImage
        fields = ["id", "url", "image_url", "caption", "source_url", "creator", "licence_name", "licence_url", "is_primary"]
        extra_kwargs = {"image_url": {"write_only": True}}

    def get_url(self, obj):
        if obj.file:
            req = self.context.get("request")
            return req.build_absolute_uri(obj.file.url) if req else obj.file.url
        return obj.image_url


class MonumentListSerializer(serializers.ModelSerializer):
    primary_image = serializers.SerializerMethodField()
    demo_label = serializers.CharField(read_only=True)
    has_published_model = serializers.SerializerMethodField()

    class Meta:
        model = Monument
        fields = [
            "id", "name", "slug", "category", "state", "district", "period", "unesco_year", "summary",
            "status", "is_demo_data", "demo_label", "primary_image", "has_published_model",
        ]

    def get_primary_image(self, obj):
        img = next(iter(obj.images.all()), None)
        return MonumentImageSerializer(img, context=self.context).data if img else None

    def get_has_published_model(self, obj):
        return any(mv.status == "published" for mv in obj.model_versions.all())


class MonumentDetailSerializer(MonumentListSerializer):
    images = MonumentImageSerializer(many=True, read_only=True)

    class Meta(MonumentListSerializer.Meta):
        fields = MonumentListSerializer.Meta.fields + [
            "dynasty", "latitude", "longitude", "images", "created_at", "updated_at",
        ]
        read_only_fields = ["slug", "created_at", "updated_at"]
