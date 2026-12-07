from django.shortcuts import get_object_or_404
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response

from apps.accounts.permissions import IsStudentOrAbove
from apps.heritage.models import ContentSection
from apps.monuments.models import Monument
from apps.monuments.serializers import MonumentListSerializer

from .models import Achievement, Favourite, SectionProgress
from .services import evaluate_achievements


@api_view(["GET", "POST", "DELETE"])
@permission_classes([IsStudentOrAbove])
def favourites(request):
    if request.method == "GET":
        ms = Monument.objects.filter(favourited_by__user=request.user).prefetch_related("images", "model_versions")
        return Response(MonumentListSerializer(ms, many=True, context={"request": request}).data)
    m = get_object_or_404(Monument, slug=request.data.get("monument"), status="published")
    if request.method == "POST":
        Favourite.objects.get_or_create(user=request.user, monument=m)
        evaluate_achievements(request.user)
        return Response({"saved": True}, status=201)
    Favourite.objects.filter(user=request.user, monument=m).delete()
    return Response({"saved": False})


@api_view(["POST"])
@permission_classes([IsStudentOrAbove])
def complete_section(request):
    s = get_object_or_404(ContentSection, pk=request.data.get("section"), is_published=True, label="verified")
    SectionProgress.objects.get_or_create(user=request.user, section=s)
    evaluate_achievements(request.user)
    return Response({"completed": True})


@api_view(["GET"])
@permission_classes([IsStudentOrAbove])
def dashboard(request):
    u = request.user
    attempts = u.quiz_attempts.select_related("monument")[:50]
    progress = SectionProgress.objects.filter(user=u).select_related("section__monument")
    per_monument = {}
    for p in progress:
        m = p.section.monument
        d = per_monument.setdefault(m.slug, {"monument": m.name, "slug": m.slug, "completed_sections": 0,
                                             "verified_sections": ContentSection.objects.filter(
                                                 monument=m, label="verified", is_published=True, language="en").count()})
        d["completed_sections"] += 1
    return Response({
        "user": u.username,
        "saved_monuments": list(Favourite.objects.filter(user=u).values("monument__slug", "monument__name")),
        "progress": list(per_monument.values()),
        "completed_section_ids": [p.section_id for p in progress],
        "quiz_history": [{"monument": a.monument.name, "slug": a.monument.slug, "score": a.score, "total": a.total,
                          "at": a.created_at} for a in attempts],
        "achievements": list(Achievement.objects.filter(user=u).values("code", "title", "earned_at")),
    })
