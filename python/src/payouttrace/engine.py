"""Deterministic, offline reconciliation; amounts are whole IDR safe integers."""

from __future__ import annotations

import json
import re
from collections.abc import Mapping
from decimal import Decimal
from typing import Any

COMPONENTS = ("admin", "service", "shipping", "other")
KINDS = ("payout", "refund", "debit")
ORDER_FIELDS = ("market", "shop", "order_id", "date", "gross", *COMPONENTS)
EVENT_FIELDS = ("market", "shop", "order_id", "date", "event_id", "kind", "amount", *COMPONENTS)
MAX_SAFE_INTEGER = (1 << 53) - 1
_JS_WHITESPACE = " \t\n\r\v\f\xa0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff"
_CONTROL = re.compile(r"[\x00-\x1f\x7f]")
_INTEGER = re.compile(r"-?[0-9]+")
_DATE = re.compile(r"[0-9]{4}-[0-9]{2}-[0-9]{2}")


def trim(value: str) -> str:
    """Match the JavaScript SDK's ECMAScript trim semantics."""
    return value.strip(_JS_WHITESPACE)


def _utf16(value: str) -> bytes:
    return value.encode("utf-16-be", "surrogatepass")


def valid_date(value: Any) -> bool:
    """ISO Gregorian date (years 0001 through 9999)."""
    if not isinstance(value, str) or not _DATE.fullmatch(value):
        return False
    year, month, day = map(int, value.split("-"))
    if year == 0 or not 1 <= month <= 12:
        return False
    leap = year % 4 == 0 and (year % 100 != 0 or year % 400 == 0)
    return 1 <= day <= (31, 29 if leap else 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31)[month - 1]


def _safe(value: int) -> int:
    if not -MAX_SAFE_INTEGER <= value <= MAX_SAFE_INTEGER:
        raise ValueError("IDR overflow / jumlah di luar batas")
    return value


def _sum(values) -> int:
    # Python integers are exact; check the final result, not temporary totals.
    return _safe(sum(values))


def amount(value: Any, signed: bool = False) -> int:
    """Convert a whole IDR integer or numeric string within JS safe range."""
    if isinstance(value, str) and _INTEGER.fullmatch(trim(value)):
        # Leading zeroes are permitted. Bound digit count before Python conversion.
        digits = trim(value)
        significant = digits.lstrip("-").lstrip("0") or "0"
        if len(significant) <= 16:
            value = int(("-" if digits.startswith("-") else "") + significant)
    if isinstance(value, Decimal):
        if value.is_finite() and value.copy_abs() <= MAX_SAFE_INTEGER and value == value.to_integral_value():
            value = int(value)
    if isinstance(value, float) and value.is_integer() and abs(value) <= MAX_SAFE_INTEGER:
        value = int(value)
    if type(value) is not int or abs(value) > MAX_SAFE_INTEGER or (not signed and value < 0):
        raise ValueError("Expected whole IDR / harus rupiah bulat" + ("" if signed else " ≥ 0"))
    return value


def _normalize(raw: Any, is_order: bool, i: int) -> dict:
    source = raw.get("source") if isinstance(raw, Mapping) else None
    source = (_utf16(trim(source))[:500].decode("utf-16-be", "surrogatepass")
              if isinstance(source, str) and trim(source)
              else ("orders" if is_order else "events") + "#" + str(i + 1))
    row: dict[str, Any] = {}
    try:
        if not isinstance(raw, Mapping):
            raise ValueError("invalid row")
        if "currency" in raw and raw["currency"] != "IDR":
            raise ValueError("IDR only")
        for field in ORDER_FIELDS if is_order else EVENT_FIELDS:
            value = raw.get(field)
            if field in COMPONENTS:
                row[field] = amount(0 if value is None else value, not is_order)
            elif field in ("gross", "amount"):
                row[field] = amount(value)
            else:
                if (not isinstance(value, str) or not trim(value) or len(_utf16(value)) > 320
                        or _CONTROL.search(value)):
                    raise ValueError("invalid / tidak valid: " + field)
                row[field] = trim(value)
        if not valid_date(row["date"]):
            raise ValueError("date: YYYY-MM-DD")
        if not is_order:
            if row["kind"] not in KINDS:
                raise ValueError("kind: payout, refund, debit")
            if row["kind"] != "payout" and any(row[c] != 0 for c in COMPONENTS):
                raise ValueError("Only payout may carry fees / potongan hanya pada payout")
            if row["amount"] == 0 and (row["kind"] != "payout" or not any(row[c] for c in COMPONENTS)):
                raise ValueError("amount: > 0")
        return {**row, "source": source}
    except (ValueError, TypeError) as error:
        raise ValueError(source + ": " + str(error)) from error


def _key(row: dict, id_field: str = "order_id") -> tuple[str, str, str]:
    return row["market"], row["shop"], row[id_field]


def _unique(rows: list, is_order: bool, as_of: str, audit: dict) -> list[dict]:
    seen = {}
    fields = ORDER_FIELDS if is_order else EVENT_FIELDS
    for i, raw in enumerate(rows):
        row = _normalize(raw, is_order, i)
        if row["date"] > as_of:
            audit["futureOrders" if is_order else "futureEvents"] += 1
            continue
        key = _key(row, "order_id" if is_order else "event_id")
        previous = seen.get(key)
        if previous is None:
            seen[key] = row
        elif any(previous[name] != row[name] for name in fields):
            formatted = json.dumps(key, ensure_ascii=False, separators=(",", ":"))
            raise ValueError("Conflicting ID / ID bertentangan " + formatted + ": "
                             + previous["source"] + " ↔ " + row["source"])
        else:
            audit["replays"].append({
                "type": "order" if is_order else "event",
                "market": row["market"], "shop": row["shop"], "order_id": row["order_id"],
                "event_id": row.get("event_id"), "original": previous["source"], "repeated": row["source"],
            })
    return list(seen.values())


def _inspect(order: dict, events: list[dict], tolerance: int, fee_tolerance: int) -> dict:
    flags: list[str] = []
    payouts = [e for e in events if e["kind"] == "payout"]
    refunds = [e for e in events if e["kind"] == "refund"]
    credits = _sum(e["amount"] for e in payouts)
    debits = _sum(e["amount"] for e in events if e["kind"] == "debit")
    refunded = _sum(e["amount"] for e in refunds)
    actual = _safe(credits - debits)
    fees = []
    for name in COMPONENTS:
        charged = _sum(e[name] for e in payouts)
        fees.append({"name": name, "expected": order[name], "charged": charged, "delta": _safe(charged - order[name])})
    planned_fees = _sum(f["expected"] for f in fees)
    charged_fees = _sum(f["charged"] for f in fees)
    expected = _safe(order["gross"] - planned_fees - refunded)
    delta = _safe(actual - expected)
    pending = not payouts and debits == 0 and expected > 0
    residual = 0 if pending else _safe(delta + (charged_fees - planned_fees if payouts else 0))
    cross_period = any(e["date"][:7] != order["date"][:7] for e in refunds)
    fee_review = bool(payouts) and any(abs(f["delta"]) > fee_tolerance for f in fees)
    duplicate = (sum(p["amount"] > 0 for p in payouts) > 1
                 and credits - order["gross"] + planned_fees > tolerance
                 and credits - order["gross"] + charged_fees > tolerance)
    if duplicate:
        flags.append("double_payout")
    if refunded > order["gross"]:
        flags.append("excess_refund")
    if any(e["date"] < order["date"] for e in events):
        flags.append("early_event")
    if planned_fees > order["gross"]:
        flags.append("excess_fee")
    if pending:
        flags.append("unpaid")
    if fee_review:
        flags.append("fee_review")
    if abs(residual) > tolerance:
        flags.append("short" if residual < 0 else "over")
    if not pending and not fee_review and abs(delta) > tolerance and abs(residual) <= tolerance:
        flags.append("net_review")
    return {
        **order, "events": events, "flags": flags, "fees": fees, "crossPeriod": cross_period,
        "credits": credits, "debits": debits, "refunded": refunded, "plannedFees": planned_fees,
        "chargedFees": charged_fees, "expected": expected, "actual": actual, "delta": delta,
        "residual": residual, "status": flags[0] if flags else "matched",
    }


def reconcile(orders: list, events: list, *, as_of: str = "9999-12-31",
              tolerance: int | str = 0, fee_tolerance: int | str = 0) -> dict:
    """Reconcile normalized order/event lists; return JS-compatible report v1.

    Inputs are never modified. Optional fees default to zero. ID collisions,
    unsupported currencies, malformed rows and unsafe IDR amounts fail closed.
    """
    if not isinstance(orders, list) or not isinstance(events, list):
        raise ValueError("orders & events must be arrays")
    if not valid_date(as_of):
        raise ValueError("asOf: YYYY-MM-DD")
    tolerance = amount(tolerance)
    fee_tolerance = amount(fee_tolerance)
    audit: dict[str, Any] = {"futureOrders": 0, "futureEvents": 0, "replays": []}
    sales = _unique(orders, True, as_of, audit)
    ledger = _unique(events, False, as_of, audit)
    groups: dict[tuple[str, str, str], list[dict]] = {}
    for event in ledger:
        groups.setdefault(_key(event), []).append(event)

    def by_date(event: dict):
        return event["date"], _utf16(event["event_id"])

    rows = [_inspect(order, sorted(groups.pop(_key(order), []), key=by_date), tolerance, fee_tolerance)
            for order in sales]
    orphans = sorted((e for group in groups.values() for e in group), key=by_date)

    def count(flag: str) -> int:
        return sum(flag in r["flags"] for r in rows)

    def total(field: str) -> int:
        return _sum(r[field] for r in rows)

    summary = {
        "orders": len(rows), "matched": sum(r["status"] == "matched" for r in rows),
        "unpaid": count("unpaid"), "feeReview": count("fee_review"), "doublePayout": count("double_payout"),
        "refunds": sum(r["refunded"] > 0 for r in rows), "crossPeriod": sum(r["crossPeriod"] for r in rows),
        "replayedRows": len(audit["replays"]), "orphanEvents": len(orphans),
        "gross": total("gross"), "expected": total("expected"), "actual": total("actual"),
        "delta": total("delta"), "refunded": total("refunded"),
        "outstanding": _sum(r["expected"] for r in rows if "unpaid" in r["flags"]),
        "unexplained": _sum(abs(r["residual"]) if abs(r["residual"]) > tolerance else 0 for r in rows),
    }
    return {"version": 1, "currency": "IDR", "asOf": as_of, "tolerance": tolerance,
            "feeTolerance": fee_tolerance, "summary": summary, "rows": rows, "orphans": orphans, "audit": audit}
