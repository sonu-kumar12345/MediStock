"""Stock transactions & FEFO preview/dispense endpoints (Modules M5 & M6)."""

from __future__ import annotations

from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query

from app.core.auth import AuthenticatedUser, get_current_user
from app.core.database import SupabaseClient, get_db
from app.schemas.models import FefoDispenseRequest
from app.services.fefo import (
    BatchCandidate,
    InsufficientValidStockError,
    compute_fefo_allocation,
    serialize_allocation,
)

router = APIRouter(prefix="/transactions", tags=["Stock Transactions"])


@router.get("")
async def list_transactions(
    transaction_type: str = Query(default=""),
    limit: int = Query(default=100, ge=1, le=500),
    _user: AuthenticatedUser = Depends(get_current_user),
    db: SupabaseClient = Depends(get_db),
):
    params = {"select": "*", "order": "created_at.desc", "limit": str(limit)}
    if transaction_type:
        params["transaction_type"] = f"eq.{transaction_type}"
    txs = await db.select("stock_transactions", params)
    medicines = await db.select("medicines", {"select": "id,generic_name"})
    batches = await db.select("medicine_batches", {"select": "id,batch_number"})
    profiles = await db.select("profiles", {"select": "id,full_name"})
    med_map = {m["id"]: m["generic_name"] for m in medicines}
    batch_map = {b["id"]: b["batch_number"] for b in batches}
    user_map = {p["id"]: p["full_name"] for p in profiles}

    return [
        {
            **t,
            "medicine_name": med_map.get(t["medicine_id"], "Unknown"),
            "batch_number": batch_map.get(t["batch_id"], "—"),
            "performed_by_name": user_map.get(t.get("performed_by") or "", "Staff"),
        }
        for t in txs
    ]


@router.post("/fefo-preview")
async def preview_fefo_dispense(
    payload: FefoDispenseRequest,
    _user: AuthenticatedUser = Depends(get_current_user),
    db: SupabaseClient = Depends(get_db),
):
    med = await db.select_one(
        "medicines",
        {"id": f"eq.{payload.medicine_id}", "select": "id,generic_name,min_stock_threshold"},
    )
    if not med:
        raise HTTPException(status_code=404, detail="Medicine not found.")

    batches = await db.select(
        "medicine_batches",
        {"medicine_id": f"eq.{payload.medicine_id}", "order": "expiry_date.asc"},
    )
    candidates = [
        BatchCandidate(
            id=b["id"],
            batch_number=b["batch_number"],
            expiry_date=date.fromisoformat(str(b["expiry_date"])[:10]),
            quantity_remaining=int(b["quantity_remaining"]),
            status=b["status"],
        )
        for b in batches
    ]
    try:
        plan = compute_fefo_allocation(candidates, payload.quantity)
    except InsufficientValidStockError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc

    total_valid = sum(
        c.quantity_remaining
        for c in candidates
        if c.status == "active" and c.expiry_date >= date.today()
    )
    after = total_valid - payload.quantity
    return {
        "medicine_id": med["id"],
        "medicine_name": med["generic_name"],
        "requested_quantity": payload.quantity,
        "available_valid_stock": total_valid,
        "remaining_after_dispense": after,
        "will_trigger_low_stock": after <= int(med["min_stock_threshold"]),
        "allocations": serialize_allocation(plan),
    }


@router.post("/dispense-fefo")
async def execute_fefo_dispense(
    payload: FefoDispenseRequest,
    user: AuthenticatedUser = Depends(get_current_user),
    db: SupabaseClient = Depends(get_db),
):
    """Apply FEFO multi-batch deduction and record audit transactions + low-stock alert."""
    med = await db.select_one(
        "medicines",
        {"id": f"eq.{payload.medicine_id}", "select": "id,generic_name,min_stock_threshold"},
    )
    if not med:
        raise HTTPException(status_code=404, detail="Medicine not found.")

    batches = await db.select(
        "medicine_batches",
        {"medicine_id": f"eq.{payload.medicine_id}", "order": "expiry_date.asc"},
    )
    candidates = [
        BatchCandidate(
            id=b["id"],
            batch_number=b["batch_number"],
            expiry_date=date.fromisoformat(str(b["expiry_date"])[:10]),
            quantity_remaining=int(b["quantity_remaining"]),
            status=b["status"],
        )
        for b in batches
    ]
    try:
        plan = compute_fefo_allocation(candidates, payload.quantity)
    except InsufficientValidStockError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc

    for line in plan:
        await db.update(
            "medicine_batches",
            {"id": f"eq.{line.batch_id}"},
            {"quantity_remaining": line.quantity_after, "status": line.new_status},
        )
        await db.insert(
            "stock_transactions",
            {
                "transaction_type": "stock_out",
                "medicine_id": payload.medicine_id,
                "batch_id": line.batch_id,
                "quantity": line.quantity_deducted,
                "recipient_or_department": payload.recipient_or_department,
                "reference_note": payload.reference_note or "FEFO auto-allocation",
                "performed_by": user.id,
            },
        )

    total_valid = sum(
        c.quantity_remaining
        for c in candidates
        if c.status == "active" and c.expiry_date >= date.today()
    )
    remaining_after = total_valid - payload.quantity
    low_stock_triggered = remaining_after <= int(med["min_stock_threshold"])

    if low_stock_triggered:
        await db.insert(
            "alert_notifications",
            {
                "alert_type": "low_stock",
                "medicine_id": payload.medicine_id,
                "severity": "critical" if remaining_after == 0 else "warning",
                "channel": "sms_sim",
                "recipient": "+91-90000-00000",
                "message": (
                    f"LOW STOCK: {med['generic_name']} has {remaining_after} unit(s) remaining "
                    f"(threshold {med['min_stock_threshold']})."
                ),
                "delivery_status": "sent_simulated",
            },
        )

    return {
        "medicine_id": med["id"],
        "medicine_name": med["generic_name"],
        "total_dispensed": payload.quantity,
        "remaining_valid_stock": remaining_after,
        "low_stock_alert_triggered": low_stock_triggered,
        "allocations": serialize_allocation(plan),
    }
