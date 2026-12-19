"""Pure alert generation & simulated Email/SMS notification builders (Modules M3 & M4)."""

from __future__ import annotations

from datetime import date
from typing import Any

from app.services.expiry import evaluate_expiry


def build_alert_candidates(
    medicines: list[dict[str, Any]],
    batches: list[dict[str, Any]],
    near_expiry_days: int = 90,
    critical_expiry_days: int = 30,
    email_enabled: bool = True,
    sms_enabled: bool = True,
    email_recipient: str = "pharmacy-alerts@medistock.local",
    sms_recipient: str = "+91-90000-00000",
    reference_date: date | None = None,
) -> list[dict[str, Any]]:
    """Scan current medicines and batches and return structured alert + simulated dispatch payloads."""
    today = reference_date or date.today()
    med_map = {m["id"]: m for m in medicines}
    valid_stock_by_med: dict[str, int] = {m["id"]: 0 for m in medicines}
    candidates: list[dict[str, Any]] = []

    for b in batches:
        qty = int(b.get("quantity_remaining", 0))
        if qty <= 0 or b.get("status") == "depleted":
            continue

        med = med_map.get(b["medicine_id"])
        if not med:
            continue

        exp = date.fromisoformat(str(b["expiry_date"])[:10])
        ev = evaluate_expiry(exp, near_expiry_days, critical_expiry_days, today)

        if b.get("status") == "active" and ev.status != "expired":
            valid_stock_by_med[med["id"]] = valid_stock_by_med.get(med["id"], 0) + qty

        if ev.status == "expired":
            msg = (
                f"EXPIRED: {med['generic_name']} (Batch {b['batch_number']}) expired "
                f"{abs(ev.days_to_expiry)} day(s) ago. Remove from shelf immediately."
            )
            candidates.append(
                {
                    "alert_type": "expired",
                    "medicine_id": med["id"],
                    "batch_id": b["id"],
                    "severity": "critical",
                    "channel": "email_sim" if email_enabled else "in_app",
                    "recipient": email_recipient if email_enabled else "Inventory Team",
                    "message": msg,
                    "delivery_status": "sent_simulated" if email_enabled else "logged",
                }
            )
            if sms_enabled:
                candidates.append(
                    {
                        "alert_type": "expired",
                        "medicine_id": med["id"],
                        "batch_id": b["id"],
                        "severity": "critical",
                        "channel": "sms_sim",
                        "recipient": sms_recipient,
                        "message": f"[MediStock SMS] {msg}",
                        "delivery_status": "sent_simulated",
                    }
                )
        elif ev.status == "near_expiry":
            msg = (
                f"NEAR EXPIRY: {med['generic_name']} (Batch {b['batch_number']}) expires in "
                f"{ev.days_to_expiry} day(s). Prioritize via FEFO."
            )
            candidates.append(
                {
                    "alert_type": "near_expiry",
                    "medicine_id": med["id"],
                    "batch_id": b["id"],
                    "severity": "critical" if ev.is_critical else "warning",
                    "channel": "email_sim" if email_enabled else "in_app",
                    "recipient": email_recipient if email_enabled else "Inventory Team",
                    "message": msg,
                    "delivery_status": "sent_simulated" if email_enabled else "logged",
                }
            )

    for med in medicines:
        avail = valid_stock_by_med.get(med["id"], 0)
        threshold = int(med.get("min_stock_threshold", 0))
        if avail <= threshold:
            msg = (
                f"LOW STOCK: {med['generic_name']} has {avail} valid unit(s) remaining "
                f"(minimum threshold: {threshold}). Reorder soon."
            )
            candidates.append(
                {
                    "alert_type": "low_stock",
                    "medicine_id": med["id"],
                    "batch_id": None,
                    "severity": "critical" if avail == 0 else "warning",
                    "channel": "sms_sim" if sms_enabled else "in_app",
                    "recipient": sms_recipient if sms_enabled else "Inventory Team",
                    "message": msg,
                    "delivery_status": "sent_simulated" if sms_enabled else "logged",
                }
            )

    return candidates
