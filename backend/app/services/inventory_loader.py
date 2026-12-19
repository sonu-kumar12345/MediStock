"""Shared helpers to load settings and enrich medicine/batch records with live expiry math."""

from __future__ import annotations

from datetime import date
from typing import Any

from app.core.database import SupabaseClient
from app.services.expiry import evaluate_expiry


async def load_app_settings(db: SupabaseClient) -> dict[str, Any]:
    row = await db.select_one("app_settings", {"id": "eq.1"})
    return row or {
        "id": 1,
        "near_expiry_days": 90,
        "critical_expiry_days": 30,
        "email_alerts_enabled": True,
        "sms_alerts_enabled": True,
        "alert_email_recipient": "pharmacy-alerts@medistock.local",
        "alert_sms_recipient": "+91-90000-00000",
    }


def enrich_batch(
    batch: dict[str, Any],
    med_map: dict[str, dict[str, Any]],
    sup_map: dict[str, dict[str, Any]],
    near_expiry_days: int,
    critical_expiry_days: int,
    reference_date: date | None = None,
) -> dict[str, Any]:
    exp = date.fromisoformat(str(batch["expiry_date"])[:10])
    ev = evaluate_expiry(exp, near_expiry_days, critical_expiry_days, reference_date)
    med = med_map.get(batch["medicine_id"], {})
    sup = sup_map.get(batch.get("supplier_id") or "", {})
    return {
        **batch,
        "medicine_name": med.get("generic_name", "Unknown"),
        "brand_name": med.get("brand_name", ""),
        "category": med.get("category", "General"),
        "strength": med.get("strength", ""),
        "supplier_name": sup.get("company_name", ""),
        "days_to_expiry": ev.days_to_expiry,
        "expiry_status": ev.status,
        "is_critical": ev.is_critical,
        "recommended_action": ev.recommended_action,
    }


def build_stock_summary_by_medicine(
    medicines: list[dict[str, Any]],
    enriched_batches: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    by_med: dict[str, list[dict[str, Any]]] = {}
    for b in enriched_batches:
        by_med.setdefault(b["medicine_id"], []).append(b)

    result: list[dict[str, Any]] = []
    for med in medicines:
        med_batches = sorted(by_med.get(med["id"], []), key=lambda x: x["expiry_date"])
        valid_qty = sum(
            int(b["quantity_remaining"])
            for b in med_batches
            if b["status"] == "active" and b["expiry_status"] != "expired"
        )
        total_qty = sum(int(b["quantity_remaining"]) for b in med_batches)
        threshold = int(med.get("min_stock_threshold", 0))
        next_valid = next(
            (
                b
                for b in med_batches
                if b["status"] == "active"
                and int(b["quantity_remaining"]) > 0
                and b["expiry_status"] != "expired"
            ),
            None,
        )
        result.append(
            {
                **med,
                "total_quantity": total_qty,
                "valid_quantity": valid_qty,
                "batch_count": len(med_batches),
                "expired_batch_count": sum(1 for b in med_batches if b["expiry_status"] == "expired" and int(b["quantity_remaining"]) > 0),
                "near_expiry_batch_count": sum(1 for b in med_batches if b["expiry_status"] == "near_expiry" and int(b["quantity_remaining"]) > 0),
                "is_low_stock": valid_qty <= threshold,
                "next_fefo_expiry": next_valid["expiry_date"] if next_valid else None,
                "next_fefo_batch": next_valid["batch_number"] if next_valid else None,
            }
        )
    return result
