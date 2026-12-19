"""Admin settings, user management & personal color_mode preference endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException

from app.core.auth import AuthenticatedUser, get_current_user, require_admin
from app.core.database import SupabaseClient, get_db
from app.schemas.models import ProfileModeUpdate, SettingsUpdate, UserRoleUpdate
from app.services.inventory_loader import load_app_settings

router = APIRouter(prefix="/settings", tags=["Settings & Admin"])


@router.get("")
async def get_settings_endpoint(
    _user: AuthenticatedUser = Depends(get_current_user),
    db: SupabaseClient = Depends(get_db),
):
    return await load_app_settings(db)


@router.patch("")
async def update_settings_endpoint(
    payload: SettingsUpdate,
    admin: AuthenticatedUser = Depends(require_admin),
    db: SupabaseClient = Depends(get_db),
):
    current = await load_app_settings(db)
    updates = {k: v for k, v in payload.model_dump(exclude_unset=True).items()}
    near = int(updates.get("near_expiry_days", current["near_expiry_days"]))
    crit = int(updates.get("critical_expiry_days", current["critical_expiry_days"]))
    if crit > near:
        raise HTTPException(
            status_code=400,
            detail="critical_expiry_days cannot exceed near_expiry_days.",
        )
    updates["updated_by"] = admin.id
    rows = await db.update("app_settings", {"id": "eq.1"}, updates)
    return rows[0]


@router.patch("/me/appearance")
async def update_my_color_mode(
    payload: ProfileModeUpdate,
    user: AuthenticatedUser = Depends(get_current_user),
    db: SupabaseClient = Depends(get_db),
):
    rows = await db.update("profiles", {"id": f"eq.{user.id}"}, {"color_mode": payload.color_mode})
    return rows[0]


@router.get("/users")
async def list_users(
    _admin: AuthenticatedUser = Depends(require_admin),
    db: SupabaseClient = Depends(get_db),
):
    return await db.select(
        "profiles",
        {"select": "id,full_name,email,role,color_mode,last_login_at,created_at", "order": "created_at.desc"},
    )


@router.patch("/users/{target_user_id}/role")
async def update_user_role(
    target_user_id: str,
    payload: UserRoleUpdate,
    _admin: AuthenticatedUser = Depends(require_admin),
    db: SupabaseClient = Depends(get_db),
):
    rows = await db.update("profiles", {"id": f"eq.{target_user_id}"}, {"role": payload.role})
    if not rows:
        raise HTTPException(status_code=404, detail="User not found.")
    return rows[0]
