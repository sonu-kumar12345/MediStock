"""Medicines CRUD endpoints (Module M1)."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.core.auth import AuthenticatedUser, get_current_user, require_admin
from app.core.database import SupabaseClient, get_db
from app.schemas.models import MedicineCreate, MedicineUpdate
from app.services.inventory_loader import (
    build_stock_summary_by_medicine,
    enrich_batch,
    load_app_settings,
)

router = APIRouter(prefix="/medicines", tags=["Medicines"])


@router.get("")
async def list_medicines(
    search: str = Query(default=""),
    category: str = Query(default=""),
    stock_filter: str = Query(default=""),
    _user: AuthenticatedUser = Depends(get_current_user),
    db: SupabaseClient = Depends(get_db),
):
    settings = await load_app_settings(db)
    medicines = await db.select("medicines", {"select": "*", "order": "generic_name.asc"})
    batches = await db.select("medicine_batches", {"select": "*"})
    suppliers = await db.select("suppliers", {"select": "id,company_name"})
    med_map = {m["id"]: m for m in medicines}
    sup_map = {s["id"]: s for s in suppliers}
    enriched = [
        enrich_batch(b, med_map, sup_map, int(settings["near_expiry_days"]), int(settings["critical_expiry_days"]))
        for b in batches
    ]
    rows = build_stock_summary_by_medicine(medicines, enriched)

    if search:
        q = search.lower()
        rows = [
            r
            for r in rows
            if q in r["generic_name"].lower()
            or q in (r.get("brand_name") or "").lower()
            or q in (r.get("barcode") or "").lower()
            or q in (r.get("manufacturer") or "").lower()
        ]
    if category:
        rows = [r for r in rows if r["category"].lower() == category.lower()]
    if stock_filter == "low":
        rows = [r for r in rows if r["is_low_stock"]]
    elif stock_filter == "expired":
        rows = [r for r in rows if r["expired_batch_count"] > 0]
    elif stock_filter == "near_expiry":
        rows = [r for r in rows if r["near_expiry_batch_count"] > 0]

    return rows


@router.get("/{medicine_id}")
async def get_medicine(
    medicine_id: str,
    _user: AuthenticatedUser = Depends(get_current_user),
    db: SupabaseClient = Depends(get_db),
):
    settings = await load_app_settings(db)
    med = await db.select_one("medicines", {"id": f"eq.{medicine_id}", "select": "*"})
    if not med:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Medicine not found.")
    batches = await db.select(
        "medicine_batches",
        {"medicine_id": f"eq.{medicine_id}", "order": "expiry_date.asc"},
    )
    suppliers = await db.select("suppliers", {"select": "id,company_name"})
    sup_map = {s["id"]: s for s in suppliers}
    enriched_batches = [
        enrich_batch(b, {med["id"]: med}, sup_map, int(settings["near_expiry_days"]), int(settings["critical_expiry_days"]))
        for b in batches
    ]
    return {**med, "batches": enriched_batches}


@router.post("", status_code=status.HTTP_201_CREATED)
async def create_medicine(
    payload: MedicineCreate,
    user: AuthenticatedUser = Depends(get_current_user),
    db: SupabaseClient = Depends(get_db),
):
    data = payload.model_dump()
    if not data.get("barcode"):
        data["barcode"] = None
    data["created_by"] = user.id
    rows = await db.insert("medicines", data)
    return rows[0]


@router.patch("/{medicine_id}")
async def update_medicine(
    medicine_id: str,
    payload: MedicineUpdate,
    _user: AuthenticatedUser = Depends(get_current_user),
    db: SupabaseClient = Depends(get_db),
):
    updates = {k: v for k, v in payload.model_dump(exclude_unset=True).items()}
    if not updates:
        raise HTTPException(status_code=400, detail="No fields supplied to update.")
    rows = await db.update("medicines", {"id": f"eq.{medicine_id}"}, updates)
    if not rows:
        raise HTTPException(status_code=404, detail="Medicine not found.")
    return rows[0]


@router.delete("/{medicine_id}")
async def delete_medicine(
    medicine_id: str,
    _admin: AuthenticatedUser = Depends(require_admin),
    db: SupabaseClient = Depends(get_db),
):
    rows = await db.delete("medicines", {"id": f"eq.{medicine_id}"})
    if not rows:
        raise HTTPException(status_code=404, detail="Medicine not found.")
    return {"deleted": True, "id": medicine_id}
