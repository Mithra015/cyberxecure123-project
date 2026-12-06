"""Security report summary and CSV/PDF export endpoints."""

from typing import Literal

from fastapi import APIRouter, Query, Response

from app.api.deps import CurrentUser, DbSession
from app.core.time import utcnow
from app.services.reports import generate_csv, generate_pdf, report_summary

router = APIRouter(prefix="/reports", tags=["Reports"])
Source = Literal["all", "live", "simulation"]


@router.get("/summary")
def summary(
    db: DbSession,
    _user: CurrentUser,
    minutes: int = Query(default=1440, ge=5, le=43200),
    source: Source = "all",
) -> dict:
    return report_summary(db, minutes, source)


@router.get("/export")
def export(
    db: DbSession,
    user: CurrentUser,
    format: Literal["csv", "pdf"] = "csv",
    minutes: int = Query(default=1440, ge=5, le=43200),
    source: Source = "all",
) -> Response:
    report = report_summary(db, minutes, source)
    report["generated_by"] = user.full_name
    stamp = utcnow().strftime("%Y%m%d_%H%M%S")
    if format == "pdf":
        content = generate_pdf(report)
        return Response(
            content=content,
            media_type="application/pdf",
            headers={
                "Content-Disposition": f'attachment; filename="cyberxecure_report_{stamp}.pdf"',
                "X-Content-Type-Options": "nosniff",
            },
        )
    content = generate_csv(report)
    return Response(
        content=content,
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": f'attachment; filename="cyberxecure_report_{stamp}.csv"',
            "X-Content-Type-Options": "nosniff",
        },
    )
