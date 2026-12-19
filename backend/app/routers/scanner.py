"""Barcode / QR code instant lookup endpoint (PDF Use Case & Sequence Diagram)."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException

from app.core.auth import AuthenticatedUser, get_current_user
from app.core.database import SupabaseClient, get_db
from app.services.inventory_loader import enrich_batch, load_app_settings

router = APIRouter(prefix="/scanner", tags=["Barcode & QR Scanner"])


@router.get("/lookup/{code}")
async def lookup_code(
    code: str,
    _user: AuthenticatedUser = Depends(get_current_user),
    db: SupabaseClient = Depends(get_db),
):
    clean = code.strip()
    if not clean:
        raise HTTPException(status_code=400, detail="Barcode or QR value cannot be empty.")

    settings = await load_app_settings(db)
    batch = await db.select_one("medicine_batches", {"barcode_qr": f"eq.{clean}", "select": "*"})
    if not batch:
        batch = await db.select_one("medicine_batches", {"batch_number": f"eq.{clean}", "select": "*"})

    if batch:
        med = await db.select_one("medicines", {"id": f"eq.{batch['medicine_id']}", "select": "*"})
        suppliers = await db.select("suppliers", {"select": "id,company_name"})
        enriched = enrich_batch(
            batch,
            {med["id"]: med} if med else {},
            {s["id"]: s for s in suppliers},
            int(settings["near_expiry_days"]),
            int(settings["critical_expiry_days"]),
        )
        return {"match_type": "batch", "batch": enriched, "medicine": med}

    med = await db.select_one("medicines", {"barcode": f"eq.{clean}", "select": "*"})
    if med:
        batches = await db.select(
            "medicine_batches",
            {"medicine_id": f"eq.{med['id']}", "order": "expiry_date.asc"},
        )
        suppliers = await db.select("suppliers", {"select": "id,company_name"})
        sup_map = {s["id"]: s for s in suppliers}
        return {
            "match_type": "medicine",
            "medicine": med,
            "batches": [
                enrich_batch(b, {med["id"]: med}, sup_map, int(settings["near_expiry_days"]), int(settings["critical_expiry_days"]))
                for b in batches
            ],
        }

    raise HTTPException(status_code=404, detail=f"No medicine or batch matched code '{clean}'.")
