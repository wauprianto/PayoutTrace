"""Pure exporter used by the Odoo wizard. No ORM, filesystem or network access."""
import csv
import io
import json
import math
import re
from datetime import date, datetime, timezone
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

MAX_SAFE_IDR = (1 << 53) - 1
MAX_ROWS = 10_000
EXPORT_FIELDS = ("market", "shop", "order_id", "date", "gross", "currency", "source")
SALE_FIELDS = ("id", "client_order_ref", "date_order", "amount_total", "currency_id", "company_id", "state")

def _text(value):
    return (isinstance(value, str) and bool(value.strip()) and len(value.encode("utf-16-le")) <= 320
            and not any(ord(char) < 32 or ord(char) == 127 for char in value))

def _integer(value):
    return type(value) is int and 0 < value <= MAX_SAFE_IDR

def _date(value):
    if type(value) is date:
        return value
    if isinstance(value, str) and re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}", value):
        return date.fromisoformat(value)
    raise ValueError("Invalid UTC date window")

def validate_scope(company, market, shop, prefix, date_from, date_until, reporting_zone):
    if not _integer(company) or not all(_text(v) for v in (market, shop, prefix)):
        raise ValueError("Company, marketplace, shop and prefix are required")
    if prefix != prefix.strip() or any(c in prefix for c in "%_\\"):
        raise ValueError("Prefix cannot contain SQL wildcard characters or outer whitespace")
    start, end = _date(date_from), _date(date_until)
    if start > end:
        raise ValueError("Invalid UTC date window")
    if not isinstance(reporting_zone, str) or not reporting_zone.strip():
        raise ValueError("Invalid reporting time zone")
    try:
        zone = ZoneInfo(reporting_zone)
    except (ZoneInfoNotFoundError, ValueError, OSError) as exc:
        raise ValueError("Invalid reporting time zone") from exc
    return start, end, zone

def sale_domain(company, prefix, start, end):
    """Pass validated inputs only; ORM record rules remain authoritative."""
    return [
        ("state", "=", "sale"),
        ("company_id", "=", company),
        ("client_order_ref", "=like", prefix + "%"),
        ("date_order", ">=", start.isoformat() + " 00:00:00"),
        ("date_order", "<=", end.isoformat() + " 23:59:59"),
    ]

def _timestamp(value):
    # Odoo search_read may expose a naive UTC datetime or canonical text.
    if isinstance(value, datetime):
        if value.tzinfo is not None or value.microsecond:
            raise ValueError("Invalid Odoo UTC timestamp")
        return value.replace(tzinfo=timezone.utc)
    if not isinstance(value, str) or not re.fullmatch(
        r"[0-9]{4}-[0-9]{2}-[0-9]{2} [0-9]{2}:[0-9]{2}:[0-9]{2}", value
    ):
        raise ValueError("Invalid Odoo UTC timestamp")
    try:
        return datetime.fromisoformat(value).replace(tzinfo=timezone.utc)
    except ValueError as exc:
        raise ValueError("Invalid Odoo UTC timestamp") from exc

def _money(value):
    if type(value) is int:
        n = value
    elif type(value) is float and math.isfinite(value) and value.is_integer():
        n = int(value)
    elif isinstance(value, str) and re.fullmatch(r"[0-9]+", value.strip()):
        n = int(value)
    else:
        raise ValueError("Expected whole IDR")
    if not 0 <= n <= MAX_SAFE_IDR:
        raise ValueError("Expected nonnegative whole IDR within safe integer range")
    return n

def normalize_sales(records, *, company, market, shop, prefix, date_from, date_until, reporting_zone):
    start, end, zone = validate_scope(company, market, shop, prefix, date_from, date_until, reporting_zone)
    if len(records) > MAX_ROWS:
        raise ValueError("Export exceeds 10,000 rows; narrow the UTC date window")
    result, seen = [], set()
    previous = 0
    for row in records:
        if not isinstance(row, dict):
            raise ValueError("Unexpected Odoo row")
        order_ref = row.get("client_order_ref")
        company_ref, currency_ref = row.get("company_id"), row.get("currency_id")
        row_id = row.get("id")
        if (not _integer(row_id) or row_id <= previous or not _text(order_ref)
                or order_ref != order_ref.strip() or not order_ref.startswith(prefix)
                or row.get("state") != "sale"
                or not isinstance(company_ref, (list, tuple)) or len(company_ref) < 1
                or type(company_ref[0]) is not int or company_ref[0] != company
                or not isinstance(currency_ref, (list, tuple)) or len(currency_ref) < 2
                or not _integer(currency_ref[0]) or currency_ref[1] != "IDR"):
            raise ValueError("Unexpected Odoo row, scope, currency or cursor")
        stamp = _timestamp(row.get("date_order"))
        if not start <= stamp.date() <= end:
            raise ValueError("Unexpected Odoo row outside UTC date window")
        if order_ref in seen:
            raise ValueError("Duplicate marketplace reference; review source orders")
        previous = row_id
        seen.add(order_ref)
        result.append({
            "market": market.strip(), "shop": shop.strip(), "order_id": order_ref,
            "date": stamp.astimezone(zone).date().isoformat(), "gross": _money(row.get("amount_total")),
            "currency": "IDR", "source": "sale.order#" + str(row_id),
        })
    return result

def serialize_sales(rows, fmt):
    if fmt == "json":
        return (json.dumps(rows, ensure_ascii=False, indent=2, allow_nan=False) + "\n").encode("utf-8")
    if fmt != "csv":
        raise ValueError("Choose CSV or JSON")
    # Quoting alone does not prevent spreadsheet formula interpretation. Unlike
    # adding an apostrophe, rejecting this CSV preserves identifiers exactly.
    for row in rows:
        if any(isinstance(value, str) and re.match(r"^[\s\ufeff]*[=+@-]", value) for value in row.values()):
            raise ValueError("CSV contains a spreadsheet formula-like identifier; choose JSON instead")
    stream = io.StringIO(newline="")
    writer = csv.DictWriter(stream, fieldnames=EXPORT_FIELDS, lineterminator="\r\n")
    writer.writeheader()
    writer.writerows(rows)
    return stream.getvalue().encode("utf-8")
