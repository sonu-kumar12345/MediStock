"""PDF & CSV reports export and audit log endpoints (Module M7)."""

from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import Response

from app.core.auth import AuthenticatedUser, get_current_user
from app.core.database import SupabaseClient, get_db
from app.services.inventory_loader import (
    build_stock_summary_by_medicine,
    enrich_batch,
    load_app_settings,
)
from app.services.reports import generate_csv_bytes, generate_pdf_bytes

router = APIRouter(prefix="/reports", tags=["Reports"])

ReportType = Literal["expiry", "stock", "low_stock", "fefo", "transactions"]


async def _build_report_dataset(
    report_type: ReportType,
    db: SupabaseClient,
) -> tuple[str, str, list[str], list[list[object]]]:
    settings = await load_app_settings(db)
    near_days = int(settings["near_expiry_days"])
    crit_days = int(settings["critical_expiry_days"])

    medicines = await db.select("medicines", {"select": "*"})
    batches = await db.select("medicine_batches", {"select": "*", "order": "expiry_date.asc"})
    suppliers = await db.select("suppliers", {"select": "id,company_name"})
    med_map = {m["id"]: m for m in medicines}
    sup_map = {s["id"]: s for s in suppliers}
    enriched = [enrich_batch(b, med_map, sup_map, near_days, crit_days) for b in batches]

    if report_type == "expiry":
        rows = [
            [
                b["medicine_name"],
                b["batch_number"],
                b["category"],
                b["expiry_date"],
                b["days_to_expiry"],
                b["quantity_remaining"],
                b["expiry_status"].replace("_", " ").title(),
                b["status"].title(),
            ]
            for b in enriched
            if b["expiry_status"] in ("expired", "near_expiry") and int(b["quantity_remaining"]) > 0
        ]
        return (
            "Expiry Monitoring Report",
            f"Expired and near-expiry batches (within {near_days} days)",
            ["Medicine", "Batch #", "Category", "Expiry Date", "Days Left", "Qty Left", "Expiry Status", "Batch Status"],
            rows,
        )

    if report_type == "low_stock":
        summaries = build_stock_summary_by_medicine(medicines, enriched)
        rows = [
            [
                m["generic_name"],
                m["brand_name"],
                m["category"],
                m["valid_quantity"],
                m["min_stock_threshold"],
                m["next_fefo_expiry"] or "—",
                f"{float(m['unit_price']):.2f}",
            ]
            for m in summaries
            if m["is_low_stock"]
        ]
        return (
            "Low Stock Reorder Report",
            "Medicines at or below their minimum stock threshold",
            ["Medicine", "Brand", "Category", "Valid Stock", "Min Threshold", "Next Expiry", "Unit Price"],
            rows,
        )

    if report_type == "fefo":
        rows = [
            [
                idx + 1,
                b["medicine_name"],
                b["batch_number"],
                b["expiry_date"],
                b["days_to_expiry"],
                b["quantity_remaining"],
                b["supplier_name"] or "—",
            ]
            for idx, b in enumerate(
                [b for b in enriched if b["status"] == "active" and b["expiry_status"] != "expired" and int(b["quantity_remaining"]) > 0]
            )
        ]
        return (
            "FEFO Dispatch Priority Plan",
            "Active non-expired batches sorted strictly by earliest expiry date",
            ["Priority", "Medicine", "Batch #", "Expiry Date", "Days Left", "Available Qty", "Supplier"],
            rows,
        )

    if report_type == "transactions":
        txs = await db.select("stock_transactions", {"select": "*", "order": "created_at.desc", "limit": "200"})
        batch_map = {b["id"]: b["batch_number"] for b in batches}
        rows = [
            [
                str(t["created_at"])[:19].replace("T", " "),
                t["transaction_type"].replace("_", " ").title(),
                med_map.get(t["medicine_id"], {}).get("generic_name", "Unknown"),
                batch_map.get(t["batch_id"], "—"),
                t["quantity"],
                t.get("recipient_or_department") or "—",
                t.get("reference_note") or "—",
            ]
            for t in txs
        ]
        return (
            "Stock Transaction Ledger",
            "Latest 200 stock-in, FEFO dispense, quarantine, and disposal records",
            ["Timestamp", "Type", "Medicine", "Batch #", "Qty", "Department / Recipient", "Notes"],
            rows,
        )

    # Default: full stock summary
    summaries = build_stock_summary_by_medicine(medicines, enriched)
    rows = [
        [
            m["generic_name"],
            m["brand_name"],
            m["category"],
            m["manufacturer"],
            m["batch_count"],
            m["valid_quantity"],
            m["total_quantity"],
            f"{float(m['unit_price']) * m['valid_quantity']:.2f}",
        ]
        for m in summaries
    ]
    return (
        "Inventory Stock & Valuation Report",
        "All medicines with active valid units and estimated stock value",
        ["Medicine", "Brand", "Category", "Manufacturer", "Batches", "Valid Qty", "Total Qty", "Valid Value"],
        rows,
    )


@router.get("/logs")
async def list_report_logs(
    _user: AuthenticatedUser = Depends(get_current_user),
    db: SupabaseClient = Depends(get_db),
):
    return await db.select("report_logs", {"select": "*", "order": "created_at.desc", "limit": "50"})


@router.get("/export")
async def export_report(
    report_type: ReportType = Query(...),
    file_format: Literal["pdf", "csv"] = Query(default="pdf"),
    user: AuthenticatedUser = Depends(get_current_user),
    db: SupabaseClient = Depends(get_db),
):
    title, subtitle, headers, rows = await _build_report_dataset(report_type, db)

    await db.insert(
        "report_logs",
        {
            "report_type": report_type,
            "file_format": file_format,
            "filters_json": {"row_count": len(rows)},
            "generated_by": user.id,
        },
    )

    filename = f"medistock_{report_type}.{file_format}"
    if file_format == "csv":
        data = generate_csv_bytes(headers, rows)
        return Response(
            content=data,
            media_type="text/csv; charset=utf-8",
            headers={"Content-Disposition": f'attachment; filename="{filename}"'},
        )

    data = generate_pdf_bytes(title, subtitle, headers, rows)
    return Response(
        content=data,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
