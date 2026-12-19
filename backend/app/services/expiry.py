"""Pure expiry math & batch intake validation helpers (Module M3 & Activity Diagram 3.5)."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date
from typing import Literal

ExpiryStatus = Literal["expired", "near_expiry", "safe"]
IntakeAction = Literal["accept", "quarantine", "reject"]


@dataclass(frozen=True)
class ExpiryEvaluation:
    days_to_expiry: int
    status: ExpiryStatus
    is_critical: bool
    recommended_action: str


def calculate_days_to_expiry(expiry_date: date, reference_date: date | None = None) -> int:
    """Return signed day difference (expiry_date - today). Negative means expired."""
    today = reference_date or date.today()
    return (expiry_date - today).days


def evaluate_expiry(
    expiry_date: date,
    near_expiry_days: int = 90,
    critical_expiry_days: int = 30,
    reference_date: date | None = None,
) -> ExpiryEvaluation:
    """Classify a batch as expired, near_expiry, or safe relative to configurable thresholds."""
    if near_expiry_days < 1:
        raise ValueError("near_expiry_days must be >= 1")
    if critical_expiry_days < 1 or critical_expiry_days > near_expiry_days:
        raise ValueError("critical_expiry_days must be between 1 and near_expiry_days")

    days_left = calculate_days_to_expiry(expiry_date, reference_date)

    if days_left < 0:
        return ExpiryEvaluation(
            days_to_expiry=days_left,
            status="expired",
            is_critical=True,
            recommended_action="Remove from shelf / Quarantine",
        )
    if days_left <= near_expiry_days:
        is_crit = days_left <= critical_expiry_days
        return ExpiryEvaluation(
            days_to_expiry=days_left,
            status="near_expiry",
            is_critical=is_crit,
            recommended_action="Prioritize FEFO dispatch" if not is_crit else "Urgent FEFO dispatch",
        )
    return ExpiryEvaluation(
        days_to_expiry=days_left,
        status="safe",
        is_critical=False,
        recommended_action="Normal storage",
    )


def validate_batch_intake(
    manufacturing_date: date,
    expiry_date: date,
    quantity_received: int,
    expired_policy: Literal["quarantine", "reject"] = "quarantine",
    reference_date: date | None = None,
) -> tuple[IntakeAction, str]:
    """
    Validate a newly received medicine batch per PDF Activity Diagram 3.5.
    Returns (action, message) where action is 'accept', 'quarantine', or 'reject'.
    """
    if quantity_received <= 0:
        return ("reject", "Quantity received must be greater than zero.")
    if expiry_date <= manufacturing_date:
        return ("reject", "Expiry date must be after the manufacturing date.")

    days_left = calculate_days_to_expiry(expiry_date, reference_date)
    if days_left < 0:
        if expired_policy == "reject":
            return (
                "reject",
                f"Batch expired {abs(days_left)} day(s) ago and was rejected on intake.",
            )
        return (
            "quarantine",
            f"Batch expired {abs(days_left)} day(s) ago. Placed in quarantine and alert logged.",
        )

    return ("accept", "Batch validated and accepted into active stock.")
