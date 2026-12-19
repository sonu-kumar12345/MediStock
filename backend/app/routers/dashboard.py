"""Dashboard analytics endpoint (Module M7)."""

from __future__ import annotations

from fastapi import APIRouter, Depends

from app.core.auth import AuthenticatedUser, get_current_user
from app.core.database import SupabaseClient, get_db
from app.services.inventory_loader import (
    build_stock_summary_by_medicine,
    enrich_batch,
    load_app_settings,
)

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])


@router.get("")
async def get_dashboard(
    _user: AuthenticatedUser = Depends(get_current_user),
    db: SupabaseClient = Depends(get_db),
):
    settings = await load_app_settings(db)
    near_days = int(settings["near_expiry_days"])
    crit_days = int(settings["critical_expiry_days"])

    medicines = await db.select("medicines", {"select": "*"})
    batches = await db.select("medicine_batches", {"select": "*"})
    suppliers = await db.select("suppliers", {"select": "id,company_name"})
    open_alerts = await db.select(
        "alert_notifications",
        {"select": "id", "is_resolved": "eq.false"},
    )

    med_map = {m["id"]: m for m in medicines}
    sup_map = {s["id"]: s for s in suppliers}
    enriched = [enrich_batch(b, med_map, sup_map, near_days, crit_days) for b in batches]
    active_batches = [b for b in enriched if int(b["quantity_remaining"]) > 0 and b["status"] != "depleted"]

    safe_count = sum(1 for b in active_batches if b["expiry_status"] == "safe")
    near_count = sum(1 for b in active_batches if b["expiry_status"] == "near_expiry")
    expired_count = sum(1 for b in active_batches if b["expiry_status"] == "expired")

    med_summaries = build_stock_summary_by_medicine(medicines, enriched)
    low_stock_count = sum(1 for m in med_summaries if m["is_low_stock"])
    total_units = sum(int(b["quantity_remaining"]) for b in active_batches if b["expiry_status"] != "expired" and b["status"] == "active")

    # Stock by category
    category_totals: dict[str, int] = {}
    for b in active_batches:
        cat = b.get("category") or "Other"
        category_totals[cat] = category_totals.get(cat, 0) + int(b["quantity_remaining"])

    stock_by_category = [
        {"category": k, "quantity": v}
        for k, v in sorted(category_totals.items(), key=lambda x: x[1], reverse=True)
    ]

    # FEFO watchlist: earliest expiring active valid batches first
    fefo_watchlist = sorted(
        [b for b in active_batches if b["status"] == "active" and b["expiry_status"] != "expired"],
        key=lambda x: x["expiry_date"],
    )[:8]

    next_fefo = fefo_watchlist[0] if fefo_watchlist else None

    return {
        "thresholds": {
            "near_expiry_days": near_days,
            "critical_expiry_days": crit_days,
        },
        "kpis": {
            "total_medicines": len(medicines),
            "total_batches": len(active_batches),
            "total_valid_units": total_units,
            "expired_batches": expired_count,
            "near_expiry_batches": near_count,
            "safe_batches": safe_count,
            "low_stock_medicines": low_stock_count,
            "open_alerts": len(open_alerts),
            "safe_percentage": round((safe_count / len(active_batches)) * 100, 1) if active_batches else 100.0,
        },
        "stock_by_category": stock_by_category,
        "expiry_status": [
            {"name": "Safe", "value": safe_count, "color": "#10B981"},
            {"name": "Near expiry", "value": near_count, "color": "#F59E0B"},
            {"name": "Expired", "value": expired_count, "color": "#F43F5E"},
        ],
        "next_fefo": next_fefo,
        "fefo_watchlist": fefo_watchlist,
    }
