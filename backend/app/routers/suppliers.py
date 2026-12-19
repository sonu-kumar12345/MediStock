"""Suppliers directory & Admin CRUD endpoints (PDF Class Diagram)."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status

from app.core.auth import AuthenticatedUser, get_current_user, require_admin
from app.core.database import SupabaseClient, get_db
from app.schemas.models import SupplierCreate, SupplierUpdate

router = APIRouter(prefix="/suppliers", tags=["Suppliers"])


@router.get("")
async def list_suppliers(
    _user: AuthenticatedUser = Depends(get_current_user),
    db: SupabaseClient = Depends(get_db),
):
    suppliers = await db.select("suppliers", {"select": "*", "order": "company_name.asc"})
    batches = await db.select("medicine_batches", {"select": "id,supplier_id,quantity_remaining"})
    counts: dict[str, int] = {}
    units: dict[str, int] = {}
    for b in batches:
        sid = b.get("supplier_id")
        if sid:
            counts[sid] = counts.get(sid, 0) + 1
            units[sid] = units.get(sid, 0) + int(b["quantity_remaining"])
    return [
        {**s, "batch_count": counts.get(s["id"], 0), "total_units_remaining": units.get(s["id"], 0)}
        for s in suppliers
    ]


@router.post("", status_code=status.HTTP_201_CREATED)
async def create_supplier(
    payload: SupplierCreate,
    _admin: AuthenticatedUser = Depends(require_admin),
    db: SupabaseClient = Depends(get_db),
):
    rows = await db.insert("suppliers", payload.model_dump())
    return rows[0]


@router.patch("/{supplier_id}")
async def update_supplier(
    supplier_id: str,
    payload: SupplierUpdate,
    _admin: AuthenticatedUser = Depends(require_admin),
    db: SupabaseClient = Depends(get_db),
):
    updates = {k: v for k, v in payload.model_dump(exclude_unset=True).items()}
    if not updates:
        raise HTTPException(status_code=400, detail="No fields supplied to update.")
    rows = await db.update("suppliers", {"id": f"eq.{supplier_id}"}, updates)
    if not rows:
        raise HTTPException(status_code=404, detail="Supplier not found.")
    return rows[0]


@router.delete("/{supplier_id}")
async def delete_supplier(
    supplier_id: str,
    _admin: AuthenticatedUser = Depends(require_admin),
    db: SupabaseClient = Depends(get_db),
):
    rows = await db.delete("suppliers", {"id": f"eq.{supplier_id}"})
    if not rows:
        raise HTTPException(status_code=404, detail="Supplier not found.")
    return {"deleted": True, "id": supplier_id}
