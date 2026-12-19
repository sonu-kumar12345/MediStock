"""Pure FEFO (First Expiry, First Out) sorting & allocation engine (Module M5)."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date
from typing import Any


class InsufficientValidStockError(ValueError):
    """Raised when active non-expired stock cannot satisfy a dispense request."""


@dataclass(frozen=True)
class BatchCandidate:
    id: str
    batch_number: str
    expiry_date: date
    quantity_remaining: int
    status: str = "active"


@dataclass(frozen=True)
class AllocationLine:
    batch_id: str
    batch_number: str
    expiry_date: date
    quantity_deducted: int
    quantity_after: int
    new_status: str


def filter_and_sort_fefo(
    batches: list[BatchCandidate],
    reference_date: date | None = None,
) -> list[BatchCandidate]:
    """Keep only active, positive-quantity, non-expired batches sorted earliest expiry first."""
    today = reference_date or date.today()
    eligible = [
        b
        for b in batches
        if b.status == "active" and b.quantity_remaining > 0 and b.expiry_date >= today
    ]
    return sorted(eligible, key=lambda b: (b.expiry_date, b.batch_number))


def compute_fefo_allocation(
    batches: list[BatchCandidate],
    requested_quantity: int,
    reference_date: date | None = None,
) -> list[AllocationLine]:
    """Compute exact multi-batch split plan using FEFO rules without mutating input."""
    if requested_quantity <= 0:
        raise ValueError("Requested quantity must be greater than zero.")

    ordered = filter_and_sort_fefo(batches, reference_date)
    total_available = sum(b.quantity_remaining for b in ordered)
    if total_available < requested_quantity:
        raise InsufficientValidStockError(
            f"Insufficient valid non-expired stock. Available: {total_available}, Requested: {requested_quantity}."
        )

    remaining = requested_quantity
    plan: list[AllocationLine] = []

    for batch in ordered:
        if remaining <= 0:
            break
        take = min(batch.quantity_remaining, remaining)
        after = batch.quantity_remaining - take
        plan.append(
            AllocationLine(
                batch_id=batch.id,
                batch_number=batch.batch_number,
                expiry_date=batch.expiry_date,
                quantity_deducted=take,
                quantity_after=after,
                new_status="depleted" if after == 0 else "active",
            )
        )
        remaining -= take

    return plan


def serialize_allocation(lines: list[AllocationLine]) -> list[dict[str, Any]]:
    return [
        {
            "batch_id": line.batch_id,
            "batch_number": line.batch_number,
            "expiry_date": line.expiry_date.isoformat(),
            "quantity_deducted": line.quantity_deducted,
            "quantity_after": line.quantity_after,
            "new_status": line.new_status,
        }
        for line in lines
    ]
