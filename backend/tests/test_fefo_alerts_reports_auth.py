"""Module M9 — Unit tests for FEFO allocation, alerts, reports & RBAC guards."""

from datetime import date, timedelta

import pytest
from fastapi.testclient import TestClient

from app.core.auth import AuthenticatedUser, get_current_user
from app.main import app
from app.services.alerts import build_alert_candidates
from app.services.fefo import (
    BatchCandidate,
    InsufficientValidStockError,
    compute_fefo_allocation,
    filter_and_sort_fefo,
)
from app.services.reports import generate_csv_bytes, generate_pdf_bytes

REF = date(2026, 6, 1)


def _sample_batches():
    return [
        BatchCandidate("b-exp", "B-EXP", REF - timedelta(days=5), 100, "active"),
        BatchCandidate("b-quar", "B-QUAR", REF + timedelta(days=10), 80, "quarantined"),
        BatchCandidate("b-late", "B-LATE", REF + timedelta(days=200), 60, "active"),
        BatchCandidate("b-early", "B-EARLY", REF + timedelta(days=20), 40, "active"),
        BatchCandidate("b-mid", "B-MID", REF + timedelta(days=75), 50, "active"),
    ]


def test_fefo_excludes_expired_and_quarantined_and_sorts():
    ordered = filter_and_sort_fefo(_sample_batches(), reference_date=REF)
    assert [b.batch_number for b in ordered] == ["B-EARLY", "B-MID", "B-LATE"]


def test_fefo_multi_batch_split_allocation():
    plan = compute_fefo_allocation(_sample_batches(), requested_quantity=65, reference_date=REF)
    assert len(plan) == 2
    assert plan[0].batch_number == "B-EARLY"
    assert plan[0].quantity_deducted == 40
    assert plan[0].quantity_after == 0
    assert plan[0].new_status == "depleted"
    assert plan[1].batch_number == "B-MID"
    assert plan[1].quantity_deducted == 25
    assert plan[1].quantity_after == 25
    assert plan[1].new_status == "active"


def test_fefo_rejects_insufficient_valid_stock():
    # Total valid = 40 + 50 + 60 = 150 (expired 100 and quarantined 80 excluded!)
    with pytest.raises(InsufficientValidStockError):
        compute_fefo_allocation(_sample_batches(), requested_quantity=151, reference_date=REF)


def test_build_alert_candidates_simulates_email_and_sms():
    meds = [{"id": "m1", "generic_name": "Amoxicillin", "min_stock_threshold": 50}]
    batches = [
        {"id": "b1", "medicine_id": "m1", "batch_number": "B-01", "expiry_date": (REF - timedelta(days=2)).isoformat(), "quantity_remaining": 30, "status": "active"},
        {"id": "b2", "medicine_id": "m1", "batch_number": "B-02", "expiry_date": (REF + timedelta(days=40)).isoformat(), "quantity_remaining": 20, "status": "active"},
    ]
    alerts = build_alert_candidates(meds, batches, reference_date=REF)
    types = {a["alert_type"] for a in alerts}
    channels = {a["channel"] for a in alerts}
    assert {"expired", "near_expiry", "low_stock"} == types
    assert {"email_sim", "sms_sim"} == channels


def test_pdf_and_csv_report_generation():
    headers = ["Medicine", "Batch", "Qty"]
    rows = [["Amoxicillin", "B-01", 40], ["Paracetamol", "B-02", 120]]
    pdf = generate_pdf_bytes("Expiry Report", "Test subtitle", headers, rows)
    assert pdf.startswith(b"%PDF")
    assert len(pdf) > 500

    csv_bytes = generate_csv_bytes(headers, rows)
    decoded = csv_bytes.decode("utf-8-sig")
    assert "Medicine,Batch,Qty" in decoded
    assert "Amoxicillin,B-01,40" in decoded


def test_api_health_and_auth_rbac():
    client = TestClient(app)

    # Public health check
    r_health = client.get("/health")
    assert r_health.status_code == 200
    assert r_health.json()["status"] == "ok"

    # Missing bearer token -> 401
    r_unauth = client.get("/api/dashboard")
    assert r_unauth.status_code == 401

    # Staff cannot access admin-only user list -> 403
    staff_user = AuthenticatedUser(id="u-staff", email="staff@test.local", full_name="Staff", role="staff")
    app.dependency_overrides[get_current_user] = lambda: staff_user
    try:
        r_forbidden = client.get("/api/settings/users")
        assert r_forbidden.status_code == 403
    finally:
        app.dependency_overrides.clear()
