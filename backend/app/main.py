"""MediStock FastAPI entry point."""

from __future__ import annotations

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.auth import AuthenticatedUser, get_current_user
from app.core.config import get_settings
from app.routers import (
    admin,
    alerts,
    batches,
    dashboard,
    medicines,
    reports,
    scanner,
    suppliers,
    transactions,
)

settings = get_settings()

app = FastAPI(
    title="MediStock API",
    description="Medicine Expiry & Stock Monitoring System — FastAPI backend powered by Supabase.",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health", tags=["System"])
async def health_check():
    return {
        "status": "ok",
        "service": "medistock-api",
        "supabase_configured": settings.supabase_configured,
    }


@app.get("/api/me", tags=["Auth"])
async def get_me(user: AuthenticatedUser = Depends(get_current_user)):
    return {
        "id": user.id,
        "email": user.email,
        "full_name": user.full_name,
        "role": user.role,
    }


app.include_router(dashboard.router, prefix="/api")
app.include_router(medicines.router, prefix="/api")
app.include_router(batches.router, prefix="/api")
app.include_router(transactions.router, prefix="/api")
app.include_router(alerts.router, prefix="/api")
app.include_router(suppliers.router, prefix="/api")
app.include_router(reports.router, prefix="/api")
app.include_router(admin.router, prefix="/api")
app.include_router(scanner.router, prefix="/api")
