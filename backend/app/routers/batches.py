"""Batch management, intake validation (Activity Diagram 3.5) & quarantine/disposal (Modules M2, M3, M5)."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.core.auth import AuthenticatedUser, get_current_user, require_admin
from app.core.database import SupabaseClient, get_db
from app.schemas.models import BatchActionRequest, BatchIntakeCreate
from app.services.expiry import validate_batch_intake
from app.services.inventory_loader import enrich_batch, load_app_settings

router = APIRouter(prefix="/batches", tags=["Batches"])


@router.get("")
async def list_batches(
    status_filter: str = Query(default=""),
    expiry_filter: str = Query(default=""),
    medicine_id: str = Query(default=""),
    search: str = Query(default=""),
    _user: AuthenticatedUser = Depends(get_current_user),
    db: SupabaseClient = Depends(get_db),
):
    settings = await load_app_settings(db)
    params = {"select": "*", "order": "expiry_date.asc"}
    if medicine_id:
        params["medicine_id"] = f"eq.{medicine_id}"
    batches = await db.select("medicine_batches", params)
    medicines = await db.select("medicines", {"select": "id,generic_name,brand_name,category,strength"})
    suppliers = await db.select("suppliers", {"select": "id,company_name"})
    med_map = {m["id"]: m for m in medicines}
    sup_map = {s["id"]: s for s in suppliers}

    enriched = [
        enrich_batch(b, med_map, sup_map, int(settings["near_expiry_days"]), int(settings["critical_expiry_days"]))
        for b in batches
    ]
    if status_filter:
        enriched = [b for b in enriched if b["status"] == status_filter]
    if expiry_filter:
        enriched = [b for b in enriched if b["expiry_status"] == expiry_filter]
    if search:
        q = search.lower()
        enriched = [
            b
            for b in enriched
            if q in b["batch_number"].lower()
            or q in b["medicine_name"].lower()
            or q in (b.get("barcode_qr") or "").lower()
            or q in (b.get("supplier_name") or "").lower()
        ]
    return enriched


@router.post("/intake", status_code=status.HTTP_201_CREATED)
async def intake_batch(
    payload: BatchIntakeCreate,
    user: AuthenticatedUser = Depends(get_current_user),
    db: SupabaseClient = Depends(get_db),
):
    med = await db.select_one("medicines", {"id": f"eq.{payload.medicine_id}", "select": "id,generic_name"})
    if not med:
        raise HTTPException(status_code=404, detail="Medicine not found.")

    action, message = validate_batch_intake(
        manufacturing_date=payload.manufacturing_date,
        expiry_date=payload.expiry_date,
        quantity_received=payload.quantity_received,
        expired_policy=payload.expired_policy,
    )
    if action == "reject":
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=message)

    batch_status = "quarantined" if action == "quarantine" else "active"
    inserted = await db.insert(
        "medicine_batches",
        {
            "medicine_id": payload.medicine_id,
            "supplier_id": payload.supplier_id or None,
            "batch_number": payload.batch_number.strip(),
            "barcode_qr": payload.barcode_qr or None,
            "quantity_received": payload.quantity_received,
            "quantity_remaining": payload.quantity_received,
            "manufacturing_date": payload.manufacturing_date.isoformat(),
            "expiry_date": payload.expiry_date.isoformat(),
            "status": batch_status,
            "purchase_price": payload.purchase_price,
            "notes": payload.notes,
        },
    )
    batch = inserted[0]

    await db.insert(
        "stock_transactions",
        {
            "transaction_type": "quarantine" if batch_status == "quarantined" else "stock_in",
            "medicine_id": payload.medicine_id,
            "batch_id": batch["id"],
            "quantity": payload.quantity_received,
            "recipient_or_department": "Receiving Bay",
            "reference_note": message,
            "performed_by": user.id,
        },
    )

    if batch_status == "quarantined":
        await db.insert(
            "alert_notifications",
            {
                "alert_type": "quarantine",
                "medicine_id": payload.medicine_id,
                "batch_id": batch["id"],
                "severity": "critical",
                "channel": "in_app",
                "recipient": "Pharmacy QA",
                "message": f"{med['generic_name']} batch {batch['batch_number']}: {message}",
                "delivery_status": "logged",
            },
        )

    return {"batch": batch, "intake_action": action, "message": message}


@router.post("/{batch_id}/action")
async def batch_action(
    batch_id: str,
    payload: BatchActionRequest,
    user: AuthenticatedUser = Depends(get_current_user),
    db: SupabaseClient = Depends(get_db),
):
    batch = await db.select_one("medicine_batches", {"id": f"eq.{batch_id}", "select": "*"})
    if not batch:
        raise HTTPException(status_code=404, detail="Batch not found.")

    qty = int(batch["quantity_remaining"])
    if payload.action == "quarantine":
        new_status = "quarantined"
        new_qty = qty
        tx_type = "quarantine"
    elif payload.action == "dispose":
        new_status = "depleted"
        new_qty = 0
        tx_type = "disposal"
    else:
        new_status = "active" if qty > 0 else "depleted"
        new_qty = qty
        tx_type = "adjustment"

    updated = await db.update(
        "medicine_batches",
        {"id": f"eq.{batch_id}"},
        {"status": new_status, "quantity_remaining": new_qty},
    )

    if qty > 0:
        await db.insert(
            "stock_transactions",
            {
                "transaction_type": tx_type,
                "medicine_id": batch["medicine_id"],
                "batch_id": batch_id,
                "quantity": qty,
                "recipient_or_department": "Compliance / QA",
                "reference_note": payload.reason or f"Batch action: {payload.action}",
                "performed_by": user.id,
            },
        )

    return updated[0]


@router.delete("/{batch_id}")
async def delete_batch(
    batch_id: str,
    _admin: AuthenticatedUser = Depends(require_admin),
    db: SupabaseClient = Depends(get_db),
):
    rows = await db.delete("medicine_batches", {"id": f"eq.{batch_id}"})
    if not rows:
        raise HTTPException(status_code=404, detail="Batch not found.")
    return {"deleted": True, "id": batch_id}
