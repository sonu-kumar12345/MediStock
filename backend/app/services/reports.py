"""Server-side PDF (ReportLab) & CSV report generator (Module M7)."""

from __future__ import annotations

import csv
import io
from datetime import datetime, timezone
from typing import Any

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

EMERALD = colors.HexColor("#059669")
DARK_EMERALD = colors.HexColor("#064E3B")
SOFT_MINT = colors.HexColor("#ECFDF5")
SLATE_TEXT = colors.HexColor("#0F172A")
MUTED_TEXT = colors.HexColor("#64748B")
GRID_COLOR = colors.HexColor("#D1FAE5")


def generate_csv_bytes(headers: list[str], rows: list[list[Any]]) -> bytes:
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(headers)
    for row in rows:
        writer.writerow(["" if v is None else v for v in row])
    return buf.getvalue().encode("utf-8-sig")


def generate_pdf_bytes(
    title: str,
    subtitle: str,
    headers: list[str],
    rows: list[list[Any]],
) -> bytes:
    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=landscape(A4),
        leftMargin=14 * mm,
        rightMargin=14 * mm,
        topMargin=14 * mm,
        bottomMargin=14 * mm,
        title=f"MediStock — {title}",
    )

    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "MediStockTitle",
        parent=styles["Heading1"],
        fontSize=18,
        leading=22,
        textColor=DARK_EMERALD,
        spaceAfter=4,
    )
    meta_style = ParagraphStyle(
        "MediStockMeta",
        parent=styles["Normal"],
        fontSize=9,
        leading=12,
        textColor=MUTED_TEXT,
        spaceAfter=12,
    )
    brand_style = ParagraphStyle(
        "MediStockBrand",
        parent=styles["Normal"],
        fontSize=8,
        textColor=EMERALD,
        spaceAfter=2,
    )

    generated_at = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    elements = [
        Paragraph("MEDISTOCK  ·  EXPIRY & STOCK MONITORING SYSTEM", brand_style),
        Paragraph(title, title_style),
        Paragraph(f"{subtitle}  ·  Generated {generated_at}  ·  {len(rows)} record(s)", meta_style),
        Spacer(1, 2 * mm),
    ]

    table_data = [headers] + [[str("" if v is None else v) for v in row] for row in rows]
    if len(table_data) == 1:
        table_data.append(["No records matched the selected filter."] + [""] * (len(headers) - 1))

    table = Table(table_data, repeatRows=1)
    table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), DARK_EMERALD),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, 0), 8.5),
                ("BOTTOMPADDING", (0, 0), (-1, 0), 7),
                ("TOPPADDING", (0, 0), (-1, 0), 7),
                ("FONTNAME", (0, 1), (-1, -1), "Helvetica"),
                ("FONTSIZE", (0, 1), (-1, -1), 8),
                ("TEXTCOLOR", (0, 1), (-1, -1), SLATE_TEXT),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, SOFT_MINT]),
                ("GRID", (0, 0), (-1, -1), 0.4, GRID_COLOR),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("TOPPADDING", (0, 1), (-1, -1), 5),
                ("BOTTOMPADDING", (0, 1), (-1, -1), 5),
            ]
        )
    )
    elements.append(table)
    doc.build(elements)
    return buf.getvalue()
