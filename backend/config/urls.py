from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView
from rest_framework.routers import DefaultRouter
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView

from apps.accounts.views import AdminUserViewSet, MeView, RegisterView
from apps.jobs.views import JobViewSet
from apps.monuments.views import MonumentImageViewSet, MonumentViewSet
from apps.photocollections.views import CollectionViewSet, PhotoViewSet

router = DefaultRouter()
router.register("monuments", MonumentViewSet, basename="monument")
router.register(r"monuments/(?P<monument_slug>[-\w]+)/images", MonumentImageViewSet, basename="monument-image")
router.register("jobs", JobViewSet, basename="job")
router.register("collections", CollectionViewSet, basename="collection")
router.register("photos", PhotoViewSet, basename="photo")
router.register("admin/users", AdminUserViewSet, basename="admin-user")

api = [
    path("auth/register/", RegisterView.as_view(), name="register"),
    path("auth/token/", TokenObtainPairView.as_view(), name="token"),
    path("auth/token/refresh/", TokenRefreshView.as_view(), name="token-refresh"),
    path("auth/me/", MeView.as_view(), name="me"),
    path("schema/", SpectacularAPIView.as_view(), name="schema"),
    path("docs/", SpectacularSwaggerView.as_view(url_name="schema"), name="docs"),
]

urlpatterns = [
    path("django-admin/", admin.site.urls),
    path("api/", include(api)),
    path("api/", include(router.urls)),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
