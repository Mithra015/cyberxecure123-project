"""Security report generation in CSV and PDF formats."""

from __future__ import annotations

import csv
import io
from datetime import timedelta
from html import escape

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.time import iso_utc, utcnow
from app.models import Incident, NetworkEvent, SecurityAlert, Threat, TrafficRecord
from app.services.analytics import (
    apply_source,
    attack_distribution,
    protocol_distribution,
    threat_distribution,
    traffic_totals_between,
)
from app.services.settings_service import get_setting

SOURCE_LABELS = {
    "all": "All sources (live + simulation)",
    "live": "Live capture only",
    "simulation": "Simulation only (synthetic)",
}


def _csv_cell(value) -> str:
    text = "" if value is None else str(value)
    if text[:1] in {"=", "+", "-", "@"}:
        return "'" + text
    return text


def report_summary(db: Session, minutes: int, source: str) -> dict:
    end = utcnow()
    start = end - timedelta(minutes=minutes)
    packet_query = select(
        func.count(NetworkEvent.id),
        func.coalesce(func.sum(NetworkEvent.packet_size), 0),
    ).where(NetworkEvent.timestamp >= start, NetworkEvent.timestamp <= end)
    packets, bytes_count = db.execute(apply_source(packet_query, NetworkEvent, source)).one()
    threat_query = select(func.count(Threat.id)).where(
        Threat.timestamp >= start, Threat.timestamp <= end
    )
    threats = int(db.scalar(apply_source(threat_query, Threat, source)) or 0)
    alert_query = select(func.count(SecurityAlert.id)).where(
        SecurityAlert.created_at >= start, SecurityAlert.created_at <= end
    )
    alerts = int(db.scalar(apply_source(alert_query, SecurityAlert, source)) or 0)
    incident_query = select(func.count(Incident.id)).where(
        Incident.created_at >= start, Incident.created_at <= end
    )
    incidents = int(db.scalar(apply_source(incident_query, Incident, source)) or 0)
    traffic = traffic_totals_between(db, start, end, source)
    severity = threat_distribution(db, source, start)
    categories = attack_distribution(db, source, start)

    source_rows = db.execute(
        apply_source(
            select(Threat.source_ip, func.count(Threat.id))
            .where(Threat.timestamp >= start, Threat.timestamp <= end)
            .group_by(Threat.source_ip)
            .order_by(func.count(Threat.id).desc())
            .limit(10),
            Threat,
            source,
        )
    ).all()
    incident_status_rows = db.execute(
        apply_source(
            select(Incident.status, func.count(Incident.id))
            .where(Incident.created_at >= start, Incident.created_at <= end)
            .group_by(Incident.status),
            Incident,
            source,
        )
    ).all()
    alert_status_rows = db.execute(
        apply_source(
            select(SecurityAlert.status, func.count(SecurityAlert.id))
            .where(SecurityAlert.created_at >= start, SecurityAlert.created_at <= end)
            .group_by(SecurityAlert.status),
            SecurityAlert,
            source,
        )
    ).all()
    recent = db.scalars(
        apply_source(
            select(Threat)
            .where(Threat.timestamp >= start, Threat.timestamp <= end)
            .order_by(Threat.timestamp.desc())
            .limit(50),
            Threat,
            source,
        )
    ).all()

    return {
        "report_title": "CyberXecure Security Report",
        "organization": get_setting(db, "app.organization", "CyberXecure SOC"),
        "generated_at": iso_utc(end),
        "period": {
            "start": iso_utc(start),
            "end": iso_utc(end),
            "minutes": minutes,
            "label": f"Last {minutes} minutes",
        },
        "source_filter": source,
        "source_label": SOURCE_LABELS[source],
        "data_notice": (
            "Rows labelled 'simulation' are synthetic demonstration metadata and were not "
            "captured from a network. Indicators are rule-based and are not confirmed attacks."
        ),
        "statistics": {
            "packets": int(packets or 0),
            "bytes": int(bytes_count or 0),
            "traffic_records": traffic["total_packets"],
            "threats": threats,
            "alerts": alerts,
            "incidents": incidents,
        },
        "severity": severity,
        "categories": categories,
        "protocols": protocol_distribution(db, source, minutes),
        "top_source_ips": [{"ip": ip, "count": int(count)} for ip, count in source_rows],
        "alert_statuses": {status: int(count) for status, count in alert_status_rows},
        "incident_statuses": {status: int(count) for status, count in incident_status_rows},
        "recent_indicators": [
            {
                "timestamp": iso_utc(item.timestamp),
                "source_ip": item.source_ip,
                "destination_ip": item.destination_ip,
                "category": item.category,
                "severity": item.severity,
                "confidence": item.confidence,
                "source_mode": item.source_mode,
            }
            for item in recent
        ],
    }


def generate_csv(report: dict) -> bytes:
    buffer = io.StringIO(newline="")
    writer = csv.writer(buffer)
    writer.writerow(["CyberXecure Security Report"])
    writer.writerow(["Organization", _csv_cell(report["organization"])])
    writer.writerow(["Generated", _csv_cell(report["generated_at"])])
    writer.writerow(["Period", _csv_cell(report["period"]["label"])])
    writer.writerow(["Source filter", _csv_cell(report["source_label"])])
    writer.writerow(["Notice", _csv_cell(report["data_notice"])])
    writer.writerow([])
    writer.writerow(["Security Statistics"])
    writer.writerow(["Metric", "Value"])
    for key, value in report["statistics"].items():
        writer.writerow([_csv_cell(key), _csv_cell(value)])
    writer.writerow([])
    writer.writerow(["Threat Severity", "Count"])
    for key, value in report["severity"].items():
        writer.writerow([_csv_cell(key), _csv_cell(value)])
    writer.writerow([])
    writer.writerow(["Attack Category", "Count"])
    for item in report["categories"]:
        writer.writerow([_csv_cell(item["name"]), _csv_cell(item["value"])])
    writer.writerow([])
    writer.writerow(["Protocol", "Packets", "Bytes"])
    for item in report["protocols"]:
        writer.writerow([_csv_cell(item["name"]), _csv_cell(item["value"]), _csv_cell(item["bytes"])])
    writer.writerow([])
    writer.writerow(["Top Source IP", "Indicators"])
    for item in report["top_source_ips"]:
        writer.writerow([_csv_cell(item["ip"]), _csv_cell(item["count"])])
    writer.writerow([])
    writer.writerow(["Incident Status", "Count"])
    for key, value in report["incident_statuses"].items():
        writer.writerow([_csv_cell(key), _csv_cell(value)])
    writer.writerow([])
    writer.writerow(
        ["Timestamp", "Source IP", "Destination IP", "Category", "Severity", "Confidence", "Data source"]
    )
    for item in report["recent_indicators"]:
        writer.writerow(
            [
                _csv_cell(item["timestamp"]),
                _csv_cell(item["source_ip"]),
                _csv_cell(item["destination_ip"]),
                _csv_cell(item["category"]),
                _csv_cell(item["severity"]),
                _csv_cell(item["confidence"]),
                _csv_cell(item["source_mode"]),
            ]
        )
    return buffer.getvalue().encode("utf-8-sig")


def generate_pdf(report: dict) -> bytes:
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        leftMargin=16 * mm,
        rightMargin=16 * mm,
        topMargin=16 * mm,
        bottomMargin=16 * mm,
        title="CyberXecure Security Report",
        author="CyberXecure SOC",
    )
    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "CGTitle",
        parent=styles["Title"],
        textColor=colors.HexColor("#0B1B33"),
        fontSize=22,
        leading=26,
        spaceAfter=8,
    )
    h2 = ParagraphStyle(
        "CGH2",
        parent=styles["Heading2"],
        textColor=colors.HexColor("#0E7490"),
        fontSize=12,
        spaceBefore=10,
        spaceAfter=5,
    )
    body = ParagraphStyle("CGBody", parent=styles["BodyText"], fontSize=8.5, leading=12)
    small = ParagraphStyle("CGSmall", parent=styles["BodyText"], fontSize=7.5, leading=10)
    story = [
        Paragraph("CyberXecure", title_style),
        Paragraph("Real-Time Cyber Threat Detection and Monitoring Platform", body),
        Spacer(1, 6),
        Paragraph(
            f"<b>Generated:</b> {escape(report['generated_at'])}<br/>"
            f"<b>Period:</b> {escape(report['period']['label'])} "
            f"({escape(report['period']['start'])} to {escape(report['period']['end'])})<br/>"
            f"<b>Data:</b> {escape(report['source_label'])}",
            body,
        ),
        Spacer(1, 8),
    ]
    stats = report["statistics"]
    data = [
        ["Metric", "Value"],
        ["Packets monitored", str(stats["packets"])],
        ["Byte volume", str(stats["bytes"])],
        ["Threat indicators", str(stats["threats"])],
        ["Security alerts", str(stats["alerts"])],
        ["Incidents", str(stats["incidents"])],
    ]
    table = Table(data, colWidths=[90 * mm, 60 * mm])
    table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#0E7490")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#B8C4D6")),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 8),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#F1F5F9")]),
            ]
        )
    )
    story.extend([Paragraph("Security Statistics", h2), table])

    severity_data = [["Severity", "Count"]] + [
        [key.title(), str(value)] for key, value in report["severity"].items()
    ]
    severity_table = Table(severity_data, colWidths=[75 * mm, 45 * mm])
    severity_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1E293B")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#B8C4D6")),
                ("FONTSIZE", (0, 0), (-1, -1), 8),
            ]
        )
    )
    story.extend([Paragraph("Threat Distribution", h2), severity_table])

    if report["top_source_ips"]:
        source_data = [["Source IP", "Indicators"]] + [
            [item["ip"], str(item["count"])] for item in report["top_source_ips"]
        ]
        source_table = Table(source_data, colWidths=[90 * mm, 45 * mm])
        source_table.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1E293B")),
                    ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                    ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#B8C4D6")),
                    ("FONTSIZE", (0, 0), (-1, -1), 8),
                ]
            )
        )
        story.extend([Paragraph("Top Source IPs", h2), source_table])

    story.append(Paragraph("Recent Indicators", h2))
    if report["recent_indicators"]:
        rows = [["Time", "Source", "Category", "Severity", "Source"]]
        for item in report["recent_indicators"][:20]:
            rows.append(
                [
                    Paragraph(escape(item["timestamp"] or ""), small),
                    Paragraph(escape(item["source_ip"]), small),
                    Paragraph(escape(item["category"]), small),
                    Paragraph(escape(item["severity"]), small),
                    Paragraph(escape(item["source_mode"]), small),
                ]
            )
        recent_table = Table(rows, colWidths=[36 * mm, 30 * mm, 55 * mm, 21 * mm, 22 * mm], repeatRows=1)
        recent_table.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1E293B")),
                    ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                    ("GRID", (0, 0), (-1, -1), 0.3, colors.HexColor("#CBD5E1")),
                    ("VALIGN", (0, 0), (-1, -1), "TOP"),
                    ("FONTSIZE", (0, 0), (-1, -1), 7),
                ]
            )
        )
        story.append(recent_table)
    else:
        story.append(Paragraph("No indicators were recorded in this reporting period.", body))

    note = Paragraph(
        f"<b>Data provenance:</b> {escape(report['data_notice'])}", small
    )
    story.extend([Spacer(1, 8), note])
    doc.build(story)
    return buffer.getvalue()
