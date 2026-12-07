from apps.jobs.services import register
from apps.models3d.models import ModelVersion

from . import analysis
from .models import CoverageReport, QualityReport


def generate_reports_for(mv):
    path = (mv.display_file or mv.source_file).path
    metrics, findings = analysis.mesh_report(path)
    QualityReport.objects.update_or_create(
        model_version=mv, defaults={"metrics": metrics, "findings": findings, "limitations": analysis.MESH_LIMITATIONS}
    )
    if mv.run_id:
        poses = [{"center": [p.cx, p.cy, p.cz], "direction": [p.dx, p.dy, p.dz]} for p in mv.run.poses.all()]
        cov = analysis.coverage(poses)
        CoverageReport.objects.update_or_create(
            model_version=mv,
            defaults={"camera_count": cov["camera_count"], "sectors": cov["sectors"], "elevation": cov["elevation"],
                      "suggestions": cov["suggestions"], "cameras": cov["cameras"],
                      "limitations": analysis.COVERAGE_LIMITATIONS},
        )
    return metrics


@register("quality.model_report")
def model_report(ctx, model_version_id):
    mv = ModelVersion.objects.get(pk=model_version_id)
    ctx.stage("trimesh analysis")
    return generate_reports_for(mv)
