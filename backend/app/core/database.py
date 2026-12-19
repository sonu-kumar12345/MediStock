"""Async Supabase PostgREST client used strictly server-side in FastAPI."""

from __future__ import annotations

from typing import Any

import httpx
from fastapi import HTTPException, status

from app.core.config import get_settings


class SupabaseClient:
    def __init__(self) -> None:
        settings = get_settings()
        self.base_url = settings.supabase_url.rstrip("/")
        self.service_key = settings.supabase_service_role_key
        self.anon_key = settings.supabase_anon_key

    def _ensure_configured(self) -> None:
        if not self.base_url or not self.service_key:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Supabase is not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in backend/.env.",
            )

    def _headers(self, prefer: str | None = None) -> dict[str, str]:
        self._ensure_configured()
        headers = {
            "apikey": self.service_key,
            "Authorization": f"Bearer {self.service_key}",
            "Content-Type": "application/json",
        }
        if prefer:
            headers["Prefer"] = prefer
        return headers

    async def select(
        self,
        table: str,
        params: dict[str, str] | None = None,
    ) -> list[dict[str, Any]]:
        url = f"{self.base_url}/rest/v1/{table}"
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.get(url, headers=self._headers(), params=params or {})
        self._raise_for_supabase_error(resp)
        return resp.json()

    async def select_one(
        self,
        table: str,
        params: dict[str, str],
    ) -> dict[str, Any] | None:
        rows = await self.select(table, {**params, "limit": "1"})
        return rows[0] if rows else None

    async def insert(
        self,
        table: str,
        payload: dict[str, Any] | list[dict[str, Any]],
    ) -> list[dict[str, Any]]:
        url = f"{self.base_url}/rest/v1/{table}"
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.post(
                url,
                headers=self._headers(prefer="return=representation"),
                json=payload,
            )
        self._raise_for_supabase_error(resp)
        return resp.json()

    async def update(
        self,
        table: str,
        match: dict[str, str],
        payload: dict[str, Any],
    ) -> list[dict[str, Any]]:
        url = f"{self.base_url}/rest/v1/{table}"
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.patch(
                url,
                headers=self._headers(prefer="return=representation"),
                params=match,
                json=payload,
            )
        self._raise_for_supabase_error(resp)
        return resp.json()

    async def delete(self, table: str, match: dict[str, str]) -> list[dict[str, Any]]:
        url = f"{self.base_url}/rest/v1/{table}"
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.delete(
                url,
                headers=self._headers(prefer="return=representation"),
                params=match,
            )
        self._raise_for_supabase_error(resp)
        return resp.json()

    async def verify_access_token(self, token: str) -> dict[str, Any]:
        """Validate a Supabase access token directly with Supabase Auth /user endpoint."""
        self._ensure_configured()
        url = f"{self.base_url}/auth/v1/user"
        key = self.anon_key or self.service_key
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.get(
                url,
                headers={"apikey": key, "Authorization": f"Bearer {token}"},
            )
        if resp.status_code != 200:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid or expired Supabase session token.",
            )
        return resp.json()

    @staticmethod
    def _raise_for_supabase_error(resp: httpx.Response) -> None:
        if resp.status_code >= 400:
            try:
                body = resp.json()
                message = body.get("message") or body.get("error") or resp.text
            except Exception:
                message = resp.text
            http_status = (
                status.HTTP_409_CONFLICT
                if resp.status_code == 409 or "duplicate key" in message.lower()
                else status.HTTP_400_BAD_REQUEST
                if resp.status_code < 500
                else status.HTTP_502_BAD_GATEWAY
            )
            raise HTTPException(status_code=http_status, detail=message)


def get_db() -> SupabaseClient:
    return SupabaseClient()
