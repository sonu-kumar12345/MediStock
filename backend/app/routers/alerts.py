"""Alerts & simulated Email/SMS notification log endpoints (Modules M3 & M4)."""

from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query

from app.core.auth import AuthenticatedUser, get_current_user
from app.core.database import SupabaseClient, get_db
from app.services.alerts import build_alert_candidates
from app.services.inventory_loader import load_app_settings

router = APIRouter(prefix="/alerts", tags=["Alerts"])


@router.get("")
async def list_alerts(
    resolved: str = Query(default=""),
    channel: str = Query(default=""),
    alert_type: str = Query(default=""),
    _user: AuthenticatedUser = Depends(get_current_user),
    db: SupabaseClient = Depends(get_db),
):
    params = {"select": "*", "order": "created_at.desc", "limit": "250"}
    if resolved in ("true", "false"):
        params["is_resolved"] = f"eq.{resolved}"
    if channel:
        params["channel"] = f"eq.{channel}"
    if alert_type:
        params["alert_type"] = f"eq.{alert_type}"

    alerts = await db.select("alert_notifications", params)
    medicines = await db.select("medicines", {"select": "id,generic_name"})
    batches = await db.select("medicine_batches", {"select": "id,batch_number,expiry_date"})
    med_map = {m["id"]: m["generic_name"] for m in medicines}
    batch_map = {b["id"]: b for b in batches}

    return [
        {
            **a,
            "medicine_name": med_map.get(a["medicine_id"], "Unknown"),
            "batch_number": batch_map.get(a.get("batch_id") or "", {}).get("batch_number", "—"),
        }
        for a in alerts
    ]


@router.post("/scan")
async def run_alert_scan(
    _user: AuthenticatedUser = Depends(get_current_user),
    db: SupabaseClient = Depends(get_db),
):
    settings = await load_app_settings(db)
    medicines = await db.select("medicines", {"select": "*"})
    batches = await db.select("medicine_batches", {"select": "*"})
    existing = await db.select(
        "alert_notifications",
        {"select": "alert_type,medicine_id,batch_id,channel", "is_resolved": "eq.false"},
    )
    existing_keys = {
        (e["alert_type"], e["medicine_id"], e.get("batch_id"), e["channel"]) for e in existing
    }

    candidates = build_alert_candidates(
        medicines=medicines,
        batches=batches,
        near_expiry_days=int(settings["near_expiry_days"]),
        critical_expiry_days=int(settings["critical_expiry_days"]),
        email_enabled=bool(settings["email_alerts_enabled"]),
        sms_enabled=bool(settings["sms_alerts_enabled"]),
        email_recipient=str(settings["alert_email_recipient"]),
        sms_recipient=str(settings["alert_sms_recipient"]),
    )

    new_alerts = [
        c
        for c in candidates
        if (c["alert_type"], c["medicine_id"], c.get("batch_id"), c["channel"]) not in existing_keys
    ]
    if new_alerts:
        await db.insert("alert_notifications", new_alerts)

    return {"scanned_batches": len(batches), "new_alerts_created": len(new_alerts)}


@router.post("/{alert_id}/resolve")
async def resolve_alert(
    alert_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
    db: SupabaseClient = Depends(get_db),
):
    rows = await db.update(
        "alert_notifications",
        {"id": f"eq.{alert_id}"},
        {
            "is_resolved": True,
            "resolved_by": user.id,
            "resolved_at": datetime.now(timezone.utc).isoformat(),
        },
    )
    if not rows:
        raise HTTPException(status_code=404, detail="Alert not found.")
    return rows[0]
