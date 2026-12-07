from django.shortcuts import get_object_or_404
from rest_framework import serializers, viewsets
from rest_framework.decorators import action, api_view, permission_classes
from rest_framework.response import Response

from apps.accounts.permissions import IsAdminRole, IsStudentOrAbove, IsTeacherOrAdmin
from apps.monuments.models import Monument

from .models import Question, QuizAttempt


class QuestionSerializer(serializers.ModelSerializer):
    source_section_kind = serializers.CharField(source="source_section.get_kind_display", read_only=True)

    class Meta:
        model = Question
        fields = ["id", "monument", "source_section", "source_section_kind", "text", "choices", "correct_index",
                  "explanation", "status", "origin", "created_at"]
        read_only_fields = ["status", "origin"]

    def validate(self, attrs):
        sec = attrs.get("source_section") or getattr(self.instance, "source_section", None)
        if sec and sec.label != "verified":
            raise serializers.ValidationError("Questions must be based on a verified section.")
        ch = attrs.get("choices", getattr(self.instance, "choices", None)) or []
        ci = attrs.get("correct_index", getattr(self.instance, "correct_index", 0))
        if len(ch) < 2 or not 0 <= ci < len(ch):
            raise serializers.ValidationError("Need at least 2 choices and a valid correct_index.")
        return attrs


class StudentQuestionSerializer(serializers.ModelSerializer):
    source_section_kind = serializers.CharField(source="source_section.get_kind_display", read_only=True)

    class Meta:
        model = Question
        fields = ["id", "text", "choices", "source_section_kind"]


class QuestionAdminViewSet(viewsets.ModelViewSet):
    queryset = Question.objects.select_related("source_section")
    serializer_class = QuestionSerializer
    permission_classes = [IsAdminRole]
    filterset_fields = ["monument", "status"]

    def perform_create(self, serializer):
        serializer.save(origin=Question.Origin.MANUAL, status=Question.Status.DRAFT)

    @action(detail=True, methods=["post"])
    def approve(self, request, pk=None):
        q = self.get_object()
        if q.source_section.label != "verified":
            return Response({"detail": "Source section is no longer verified."}, status=409)
        q.status, q.approved_by = Question.Status.APPROVED, request.user
        q.save()
        return Response(QuestionSerializer(q).data)

    @action(detail=True, methods=["post"])
    def reject(self, request, pk=None):
        q = self.get_object()
        q.status = Question.Status.REJECTED
        q.save(update_fields=["status"])
        return Response(QuestionSerializer(q).data)


def approved_questions(monument):
    return Question.objects.filter(monument=monument, status="approved", source_section__label="verified",
                                   source_section__is_published=True)


@api_view(["GET"])
@permission_classes([IsStudentOrAbove])
def quiz_for_monument(request, slug):
    m = get_object_or_404(Monument, slug=slug, status="published")
    qs = approved_questions(m)
    return Response({"monument": m.slug, "questions": StudentQuestionSerializer(qs, many=True).data})


@api_view(["POST"])
@permission_classes([IsStudentOrAbove])
def submit_attempt(request, slug):
    m = get_object_or_404(Monument, slug=slug, status="published")
    answers = request.data.get("answers") or {}
    qs = {q.id: q for q in approved_questions(m)}
    if not qs:
        return Response({"detail": "No approved questions for this monument."}, status=400)
    results, score = [], 0
    clean = {}
    for qid, q in qs.items():
        chosen = answers.get(str(qid), answers.get(qid))
        ok = isinstance(chosen, int) and chosen == q.correct_index
        score += ok
        clean[str(qid)] = chosen
        results.append({"question": qid, "chosen": chosen, "correct_index": q.correct_index, "correct": ok,
                        "explanation": q.explanation, "source_section": q.source_section.get_kind_display()})
    att = QuizAttempt.objects.create(user=request.user, monument=m, answers=clean, score=score, total=len(qs))
    from apps.learning.services import evaluate_achievements

    evaluate_achievements(request.user)
    return Response({"attempt": att.id, "score": score, "total": len(qs), "results": results}, status=201)


@api_view(["GET"])
@permission_classes([IsTeacherOrAdmin])
def class_report(request, slug):
    """Teacher view: aggregate scores per monument (no personal data beyond usernames of attempts)."""
    m = get_object_or_404(Monument, slug=slug)
    rows = QuizAttempt.objects.filter(monument=m).select_related("user")
    data = [{"user": a.user.username, "score": a.score, "total": a.total, "at": a.created_at} for a in rows[:500]]
    avg = round(sum(a.score / a.total for a in rows if a.total) / len(rows) * 100, 1) if rows else None
    return Response({"monument": m.slug, "attempts": data, "average_percent": avg})
