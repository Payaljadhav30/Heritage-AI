from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView
from rest_framework.routers import DefaultRouter
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView

from apps.accounts.views import AdminUserViewSet, MeView, RegisterView
from apps.contributions.views import ContributionViewSet
from apps.heritage import views as heritage
from apps.hotspots.views import HotspotViewSet, ScaleViewSet, TourViewSet
from apps.jobs.views import JobViewSet
from apps.learning import views as learning
from apps.models3d.views import ModelVersionViewSet
from apps.monuments.views import MonumentImageViewSet, MonumentViewSet
from apps.photocollections.views import CollectionViewSet, PhotoViewSet
from apps.quizzes import views as quizzes
from apps.reconstruction.views import RunViewSet, system_tools
from apps.reports import views as reports

router = DefaultRouter()
router.register("monuments", MonumentViewSet, basename="monument")
router.register(r"monuments/(?P<monument_slug>[-\w]+)/images", MonumentImageViewSet, basename="monument-image")
router.register("jobs", JobViewSet, basename="job")
router.register("collections", CollectionViewSet, basename="collection")
router.register("photos", PhotoViewSet, basename="photo")
router.register("reconstructions", RunViewSet, basename="reconstruction")
router.register("models", ModelVersionViewSet, basename="model")
router.register("hotspots", HotspotViewSet, basename="hotspot")
router.register("tours", TourViewSet, basename="tour")
router.register("scale", ScaleViewSet, basename="scale")
router.register("sources", heritage.SourceViewSet, basename="source")
router.register("sections", heritage.SectionViewSet, basename="section")
router.register("questions", quizzes.QuestionAdminViewSet, basename="question")
router.register("contributions", ContributionViewSet, basename="contribution")
router.register("admin/users", AdminUserViewSet, basename="admin-user")

api = [
    path("auth/register/", RegisterView.as_view(), name="register"),
    path("auth/token/", TokenObtainPairView.as_view(), name="token"),
    path("auth/token/refresh/", TokenRefreshView.as_view(), name="token-refresh"),
    path("auth/me/", MeView.as_view(), name="me"),
    path("system/tools/", system_tools, name="system-tools"),
    path("system/ai-status/", heritage.ai_status, name="ai-status"),
    path("monuments/<slug:slug>/content/", heritage.monument_content, name="monument-content"),
    path("monuments/<slug:slug>/ask/", heritage.ask, name="monument-ask"),
    path("monuments/<slug:slug>/quiz/", quizzes.quiz_for_monument, name="monument-quiz"),
    path("monuments/<slug:slug>/quiz/attempts/", quizzes.submit_attempt, name="monument-quiz-attempt"),
    path("monuments/<slug:slug>/quiz/class-report/", quizzes.class_report, name="monument-class-report"),
    path("learning/favourites/", learning.favourites, name="favourites"),
    path("learning/complete-section/", learning.complete_section, name="complete-section"),
    path("learning/dashboard/", learning.dashboard, name="dashboard"),
    path("reports/study.pdf", reports.study_report, name="study-report"),
    path("reports/passport.pdf", reports.heritage_passport, name="passport"),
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
