"""Supabase JWT verification & Role-Based Access Control (RBAC) dependencies."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Literal

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.core.config import get_settings
from app.core.database import SupabaseClient, get_db

bearer_scheme = HTTPBearer(auto_error=False)
UserRole = Literal["admin", "staff"]


@dataclass(frozen=True)
class AuthenticatedUser:
    id: str
    email: str
    full_name: str
    role: UserRole


async def _decode_supabase_user_id(token: str, db: SupabaseClient) -> tuple[str, str]:
    """Verify JWT using SUPABASE_JWT_SECRET when set, otherwise call Supabase Auth /user."""
    settings = get_settings()
    if settings.supabase_jwt_secret:
        try:
            payload = jwt.decode(
                token,
                settings.supabase_jwt_secret,
                algorithms=["HS256"],
                audience="authenticated",
            )
            user_id = str(payload.get("sub") or "")
            email = str(payload.get("email") or "")
            if not user_id:
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="Token missing subject claim.",
                )
            return user_id, email
        except jwt.PyJWTError as exc:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail=f"Invalid or expired token: {exc}",
            ) from exc

    user_data = await db.verify_access_token(token)
    return str(user_data["id"]), str(user_data.get("email") or "")


async def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: SupabaseClient = Depends(get_db),
) -> AuthenticatedUser:
    """Resolve authenticated user and load authoritative role from public.profiles."""
    if not credentials or credentials.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authorization bearer token required.",
        )

    user_id, email = await _decode_supabase_user_id(credentials.credentials, db)

    # IMPORTANT: Authorization role always comes from public.profiles, NEVER user_metadata.
    profile = await db.select_one(
        "profiles",
        {"id": f"eq.{user_id}", "select": "id,email,full_name,role"},
    )
    if not profile:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User profile not found. Contact an administrator.",
        )

    role: UserRole = "admin" if profile.get("role") == "admin" else "staff"
    return AuthenticatedUser(
        id=str(profile["id"]),
        email=str(profile.get("email") or email),
        full_name=str(profile.get("full_name") or email.split("@")[0]),
        role=role,
    )


def require_admin(user: AuthenticatedUser = Depends(get_current_user)) -> AuthenticatedUser:
    """Allow access only to users whose authoritative profile role is 'admin'."""
    if user.role != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Administrator role is required for this action.",
        )
    return user
