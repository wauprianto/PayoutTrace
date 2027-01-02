"""Optional pandas bridge. Keep whole-IDR arithmetic in the native engine."""
from __future__ import annotations

from decimal import Decimal
from numbers import Integral
from typing import TYPE_CHECKING

from .engine import COMPONENTS, EVENT_FIELDS, ORDER_FIELDS, amount, reconcile

if TYPE_CHECKING:
    import pandas as pd


def _pandas():
    try:
        import pandas
    except ImportError as exc:
        raise ImportError("Install the payouttrace[pandas] extra from this checkout") from exc
    return pandas


def _rows(frame, *, events):
    pd = _pandas()
    role = "events" if events else "orders"
    if not isinstance(frame, pd.DataFrame):
        raise TypeError(f"{role}: expected a pandas DataFrame")
    if frame.columns.nlevels != 1 or not frame.columns.is_unique:
        raise ValueError(f"{role}: use unique, flat column names")
    fields = EVENT_FIELDS if events else ORDER_FIELDS
    missing = [k for k in fields if k not in COMPONENTS and k not in frame.columns]
    if missing:
        raise ValueError(f"{role}: missing columns " + ", ".join(missing))
    # Never export the DataFrame index or unrelated columns (e.g. buyer details).
    columns = [k for k in (*fields, "currency", "source") if k in frame.columns]
    records = []
    for position, values in enumerate(frame[columns].itertuples(index=False, name=None), 1):
        row = {}
        for key, value in zip(columns, values):
            where = f"{role} row {position}, {key}"
            if key in (*COMPONENTS, "gross", "amount"):
                # Do not recover a decimal or integer from a potentially rounded float.
                if isinstance(value, Integral) and not isinstance(value, bool):
                    value = int(value)
                if not isinstance(value, (str, int, Decimal)) or isinstance(value, bool):
                    raise ValueError(f"{where}: use whole IDR text or an integer, no blanks or floats")
                try:
                    value = amount(value, signed=events and key in COMPONENTS)
                except ValueError:
                    raise ValueError(f"{where}: invalid whole IDR") from None
            elif not isinstance(value, str) or not value.strip():
                raise ValueError(f"{where}: expected nonempty text")
            row[key] = value
        records.append(row)
    return records


def reconcile_frames(orders: pd.DataFrame, events: pd.DataFrame, *,
                     as_of: str = "9999-12-31", tolerance: int | str = 0,
                     fee_tolerance: int | str = 0) -> dict:
    """Return the complete v1 report for canonical order and event frames.

    Pass identifiers and dates as strings. An absent fee column defaults to zero.
    Missing cells in present columns are rejected. Frame indices are ignored.
    """
    return reconcile(_rows(orders, events=False), _rows(events, events=True),
                     as_of=as_of, tolerance=tolerance, fee_tolerance=fee_tolerance)


def results_frame(report: dict) -> pd.DataFrame:
    """Return a flat order-level view. Keep the report for orphan events and audit."""
    pd = _pandas()
    if report.get("version") != 1 or report.get("currency") != "IDR":
        raise ValueError("Expected a PayoutTrace v1 IDR report")
    text = ("market", "shop", "order_id", "date", "status")
    money = ("gross", "plannedFees", "chargedFees", "credits", "debits",
             "refunded", "expected", "actual", "delta", "residual")
    rows = report["rows"]
    # Construct typed arrays before pandas can infer a floating-point dtype.
    data = {k: pd.array([row[k] for row in rows], dtype="string") for k in text}
    data.update({k: pd.array([amount(row[k], signed=True) for row in rows], dtype="Int64")
                 for k in money})
    data["crossPeriod"] = pd.array([row["crossPeriod"] for row in rows], dtype="boolean")
    data["flags"] = pd.array(["|".join(row["flags"]) for row in rows], dtype="string")
    return pd.DataFrame(data)
