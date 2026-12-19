"""Module M9 — Unit tests for expiry math & batch intake validation (Activity Diagram 3.5)."""

from datetime import date, timedelta

import pytest

from app.services.expiry import calculate_days_to_expiry, evaluate_expiry, validate_batch_intake

REF = date(2026, 6, 1)


def test_days_to_expiry_signed_values():
    assert calculate_days_to_expiry(REF - timedelta(days=5), REF) == -5
    assert calculate_days_to_expiry(REF, REF) == 0
    assert calculate_days_to_expiry(REF + timedelta(days=12), REF) == 12


@pytest.mark.parametrize(
    "offset,expected_status,expected_critical",
    [
        (-1, "expired", True),
        (-30, "expired", True),
        (0, "near_expiry", True),
        (30, "near_expiry", True),
        (31, "near_expiry", False),
        (90, "near_expiry", False),
        (91, "safe", False),
    ],
)
def test_evaluate_expiry_boundaries(offset, expected_status, expected_critical):
    ev = evaluate_expiry(REF + timedelta(days=offset), near_expiry_days=90, critical_expiry_days=30, reference_date=REF)
    assert ev.status == expected_status
    assert ev.is_critical is expected_critical


def test_evaluate_expiry_custom_threshold():
    ev = evaluate_expiry(REF + timedelta(days=45), near_expiry_days=60, critical_expiry_days=15, reference_date=REF)
    assert ev.status == "near_expiry"
    assert ev.is_critical is False

    ev_safe = evaluate_expiry(REF + timedelta(days=61), near_expiry_days=60, critical_expiry_days=15, reference_date=REF)
    assert ev_safe.status == "safe"


def test_intake_rejects_bad_dates_and_qty():
    action, _ = validate_batch_intake(REF, REF, 10, reference_date=REF)
    assert action == "reject"

    action2, _ = validate_batch_intake(REF, REF + timedelta(days=90), 0, reference_date=REF)
    assert action2 == "reject"


def test_intake_expired_quarantine_or_reject():
    action_q, msg_q = validate_batch_intake(
        REF - timedelta(days=400), REF - timedelta(days=10), 25, expired_policy="quarantine", reference_date=REF
    )
    assert action_q == "quarantine"
    assert "quarantine" in msg_q.lower()

    action_r, _ = validate_batch_intake(
        REF - timedelta(days=400), REF - timedelta(days=10), 25, expired_policy="reject", reference_date=REF
    )
    assert action_r == "reject"


def test_intake_accepts_valid_batch():
    action, _ = validate_batch_intake(REF - timedelta(days=100), REF + timedelta(days=200), 50, reference_date=REF)
    assert action == "accept"
