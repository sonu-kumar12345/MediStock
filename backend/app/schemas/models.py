"""Pydantic v2 request/response schemas for MediStock API."""

from __future__ import annotations

from datetime import date
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class MedicineCreate(BaseModel):
    generic_name: str = Field(min_length=1, max_length=160)
    brand_name: str = Field(default="", max_length=160)
    category: str = Field(min_length=1, max_length=80)
    manufacturer: str = Field(default="", max_length=160)
    dosage_form: str = Field(default="Tablet", max_length=60)
    strength: str = Field(default="", max_length=60)
    unit_price: float = Field(default=0, ge=0)
    min_stock_threshold: int = Field(default=50, ge=0)
    barcode: str | None = Field(default=None, max_length=80)


class MedicineUpdate(BaseModel):
    generic_name: str | None = Field(default=None, min_length=1, max_length=160)
    brand_name: str | None = Field(default=None, max_length=160)
    category: str | None = Field(default=None, min_length=1, max_length=80)
    manufacturer: str | None = Field(default=None, max_length=160)
    dosage_form: str | None = Field(default=None, max_length=60)
    strength: str | None = Field(default=None, max_length=60)
    unit_price: float | None = Field(default=None, ge=0)
    min_stock_threshold: int | None = Field(default=None, ge=0)
    barcode: str | None = Field(default=None, max_length=80)


class SupplierCreate(BaseModel):
    company_name: str = Field(min_length=1, max_length=160)
    contact_person: str = Field(default="", max_length=120)
    phone_number: str = Field(default="", max_length=40)
    email_address: str = Field(default="", max_length=160)
    address: str = Field(default="", max_length=300)
    notes: str = Field(default="", max_length=400)


class SupplierUpdate(BaseModel):
    company_name: str | None = Field(default=None, min_length=1, max_length=160)
    contact_person: str | None = Field(default=None, max_length=120)
    phone_number: str | None = Field(default=None, max_length=40)
    email_address: str | None = Field(default=None, max_length=160)
    address: str | None = Field(default=None, max_length=300)
    notes: str | None = Field(default=None, max_length=400)


class BatchIntakeCreate(BaseModel):
    medicine_id: str
    supplier_id: str | None = None
    batch_number: str = Field(min_length=1, max_length=80)
    barcode_qr: str | None = Field(default=None, max_length=100)
    quantity_received: int = Field(gt=0)
    manufacturing_date: date
    expiry_date: date
    purchase_price: float = Field(default=0, ge=0)
    notes: str = Field(default="", max_length=400)
    expired_policy: Literal["quarantine", "reject"] = "quarantine"


class BatchActionRequest(BaseModel):
    action: Literal["quarantine", "dispose", "restore"]
    reason: str = Field(default="", max_length=300)


class FefoDispenseRequest(BaseModel):
    medicine_id: str
    quantity: int = Field(gt=0)
    recipient_or_department: str = Field(default="", max_length=160)
    reference_note: str = Field(default="", max_length=300)


class SettingsUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    near_expiry_days: int | None = Field(default=None, ge=1, le=365)
    critical_expiry_days: int | None = Field(default=None, ge=1, le=180)
    email_alerts_enabled: bool | None = None
    sms_alerts_enabled: bool | None = None
    alert_email_recipient: str | None = Field(default=None, max_length=160)
    alert_sms_recipient: str | None = Field(default=None, max_length=40)


class UserRoleUpdate(BaseModel):
    role: Literal["admin", "staff"]


class ProfileModeUpdate(BaseModel):
    color_mode: Literal["light", "dark", "system"]
