"""Achievements are only awarded from real, recorded activity."""
from .models import Achievement, Favourite, SectionProgress

ACHIEVEMENT_RULES = [
    ("first_quiz", "First quiz completed", lambda u: u.quiz_attempts.exists()),
    ("perfect_score", "Perfect quiz score", lambda u: any(a.score == a.total and a.total > 0 for a in u.quiz_attempts.all())),
    ("five_sections", "Read 5 verified sections", lambda u: SectionProgress.objects.filter(user=u).count() >= 5),
    ("explorer", "Saved 3 monuments", lambda u: Favourite.objects.filter(user=u).count() >= 3),
]


def evaluate_achievements(user):
    earned = []
    have = set(Achievement.objects.filter(user=user).values_list("code", flat=True))
    for code, title, rule in ACHIEVEMENT_RULES:
        if code not in have and rule(user):
            Achievement.objects.create(user=user, code=code, title=title)
            earned.append(code)
    return earned
