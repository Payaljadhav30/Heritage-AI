"""PDF exports: study report and Heritage Passport. Built only from real recorded data."""
import io

from django.http import FileResponse
from django.utils import timezone
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle
from rest_framework.decorators import api_view, permission_classes

from apps.accounts.permissions import IsStudentOrAbove
from apps.heritage.models import ContentSection
from apps.learning.models import Achievement, Favourite, SectionProgress


def _pdf(title, story_fn, filename):
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=A4, title=title)
    st = getSampleStyleSheet()
    story = [Paragraph(title, st["Title"]), Paragraph(f"Generated {timezone.now():%d %b %Y %H:%M}", st["Normal"]), Spacer(1, 12)]
    story += story_fn(st)
    doc.build(story)
    buf.seek(0)
    return FileResponse(buf, as_attachment=True, filename=filename, content_type="application/pdf")


def _table(rows):
    t = Table(rows, hAlign="LEFT")
    t.setStyle(TableStyle([("GRID", (0, 0), (-1, -1), 0.4, colors.grey),
                           ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#efe6d2"))]))
    return t


@api_view(["GET"])
@permission_classes([IsStudentOrAbove])
def study_report(request):
    u = request.user

    def story(st):
        out = [Paragraph(f"Learner: {u.get_full_name() or u.username}", st["Heading2"])]
        prog = SectionProgress.objects.filter(user=u).select_related("section__monument")
        rows = [["Monument", "Section", "Completed"]] + [
            [p.section.monument.name, p.section.get_kind_display(), f"{p.completed_at:%d %b %Y}"] for p in prog]
        out += [Paragraph("Sections read (verified content)", st["Heading3"]),
                _table(rows) if len(rows) > 1 else Paragraph("None yet.", st["Normal"]), Spacer(1, 10)]
        att = u.quiz_attempts.select_related("monument")
        rows = [["Monument", "Score", "Date"]] + [[a.monument.name, f"{a.score}/{a.total}", f"{a.created_at:%d %b %Y}"] for a in att]
        out += [Paragraph("Quiz history", st["Heading3"]),
                _table(rows) if len(rows) > 1 else Paragraph("No quizzes taken yet.", st["Normal"]), Spacer(1, 10)]
        ach = Achievement.objects.filter(user=u)
        out += [Paragraph("Achievements earned", st["Heading3"]),
                Paragraph(", ".join(a.title for a in ach) or "None yet.", st["Normal"])]
        return out

    return _pdf("Heritage AI — Study Report", story, "study-report.pdf")


@api_view(["GET"])
@permission_classes([IsStudentOrAbove])
def heritage_passport(request):
    u = request.user

    def story(st):
        out = [Paragraph(f"Passport holder: {u.get_full_name() or u.username}", st["Heading2"]),
               Paragraph("A stamp is shown for each monument where you read at least one verified section.", st["Italic"]),
               Spacer(1, 8)]
        stamped = {}
        for p in SectionProgress.objects.filter(user=u).select_related("section__monument"):
            stamped.setdefault(p.section.monument, []).append(p.completed_at)
        rows = [["Monument", "State", "First visit (read)", "Sections read"]]
        for m, dates in stamped.items():
            total = ContentSection.objects.filter(monument=m, label="verified", is_published=True, language="en").count()
            rows.append([m.name, m.state, f"{min(dates):%d %b %Y}", f"{len(dates)}/{total}"])
        out.append(_table(rows) if len(rows) > 1 else Paragraph("No stamps yet.", st["Normal"]))
        saved = Favourite.objects.filter(user=u).select_related("monument")
        out += [Spacer(1, 10), Paragraph("Saved for later: " + (", ".join(f.monument.name for f in saved) or "none"), st["Normal"])]
        return out

    return _pdf("Heritage Passport", story, "heritage-passport.pdf")
