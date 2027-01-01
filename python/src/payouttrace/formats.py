"""Safe CSV/JSON import profiles and spreadsheet-safe exports."""

from __future__ import annotations

import json
import re
from collections.abc import Mapping
from decimal import Decimal, InvalidOperation

from .engine import COMPONENTS, EVENT_FIELDS, ORDER_FIELDS, _JS_WHITESPACE, KINDS, amount, trim, valid_date

_COMMON_ID = {"market": "Kanal", "shop": "Toko", "order_id": "No Pesanan", "date": "Tanggal",
              "admin": "Admin", "service": "Layanan", "shipping": "Ongkir", "other": "Lainnya"}
PROFILES = {
    "standard": {},
    "indonesia": {
        "delimiter": ";", "money": "id", "date": "dmy",
        "orders": {"map": {**_COMMON_ID, "gross": "Bruto"}},
        "events": {"map": {**_COMMON_ID, "event_id": "No Mutasi", "kind": "Jenis", "amount": "Nominal"},
                   "kinds": {"Cair": "payout", "Refund": "refund", "Debit": "debit"}},
    },
    "odoo": {
        "orders": {"date": "datetime", "money": "fixed", "map": {"order_id": "client_order_ref",
                    "date": "date_order", "gross": "amount_total", "currency": "currency_id"}}
    },
    # Stable illustrative interchange mappings, NOT official marketplace export schemas.
    "shopee-example-v1": {
        "defaults": {"market": "Shopee"},
        "orders": {"map": {"shop": "seller_code", "order_id": "order_number", "date": "order_day",
                            "gross": "seller_gross_idr", "admin": "est_admin_idr",
                            "service": "est_service_idr", "shipping": "est_shipping_idr", "other": "est_other_idr"}},
        "events": {"map": {"shop": "seller_code", "order_id": "order_number", "date": "statement_day",
                            "event_id": "statement_line", "kind": "transaction_type", "amount": "net_idr",
                            "admin": "admin_idr", "service": "service_idr", "shipping": "shipping_idr", "other": "other_idr"},
                   "kinds": {"Settlement": "payout", "Refund": "refund", "Clawback": "debit"}},
    },
    "tiktok-shop-example-v1": {
        "delimiter": ";", "date": "dmy", "money": "id", "defaults": {"market": "TikTok Shop"},
        "orders": {"map": {"shop": "Toko", "order_id": "ID Pesanan", "date": "Tanggal Pesanan",
                           "gross": "Hak Bruto", "admin": "Est Admin", "service": "Est Layanan",
                           "shipping": "Est Kirim", "other": "Est Lain"}},
        "events": {"map": {"shop": "Toko", "order_id": "ID Pesanan", "date": "Tanggal Mutasi",
                           "event_id": "ID Baris", "kind": "Tipe", "amount": "Dana Neto",
                           "admin": "Admin", "service": "Layanan", "shipping": "Kirim", "other": "Lain"},
                   "kinds": {"Pencairan": "payout", "Refund": "refund", "Tarik": "debit"}},
    },
    "tokopedia-example-v1": {
        "defaults": {"market": "Tokopedia"}, "money": "fixed", "date": "datetime",
        "orders": {"map": {"shop": "shop_code", "order_id": "invoice_ref", "date": "ordered_at",
                           "gross": "gross_idr", "admin": "fee_admin_est", "service": "fee_service_est",
                           "shipping": "fee_shipping_est", "other": "fee_other_est"}},
        "events": {"map": {"shop": "shop_code", "order_id": "invoice_ref", "date": "posted_at",
                           "event_id": "ledger_ref", "kind": "entry_type", "amount": "amount_idr",
                           "admin": "fee_admin", "service": "fee_service", "shipping": "fee_shipping", "other": "fee_other"},
                   "kinds": {"CREDIT": "payout", "REFUND": "refund", "DEBIT": "debit"}},
    },
}
_INDO_MONEY = re.compile(r"-?(?:[0-9]+|[0-9]{1,3}(?:\.[0-9]{3})+)(?:,0{1,2})?")
_FORMULA = re.compile("^[" + re.escape(_JS_WHITESPACE) + "]*[=+@＝＋＠－-]")


def parse_csv(text: str, delimiter: str = ",") -> dict:
    """Strict delimited CSV with quoted newlines, BOM and doubled quotes."""
    if delimiter not in (",", ";", "\t", "|"):
        raise ValueError("Invalid delimiter")
    if not isinstance(text, str):
        raise ValueError("CSV must be text")
    if text.startswith("\ufeff"):
        text = text[1:]
    rows, cells, cell = [], [], []
    quoted = closed = False
    i = 0
    while i <= len(text):
        ch = text[i] if i < len(text) else None
        if quoted:
            if ch is None:
                raise ValueError("Unclosed quote / tanda kutip belum ditutup")
            if ch != '"':
                cell.append(ch)
            elif i + 1 < len(text) and text[i + 1] == '"':
                cell.append('"')
                i += 1
            else:
                quoted, closed = False, True
        elif ch in (delimiter, "\r", "\n", None):
            cells.append(trim("".join(cell)))
            cell, closed = [], False
            if ch != delimiter:
                if len(cells) > 1 or cells[0]:
                    rows.append(cells)
                cells = []
                if ch == "\r" and i + 1 < len(text) and text[i + 1] == "\n":
                    i += 1
        elif ch == '"' and not cell and not closed:
            quoted = True
        elif ch == '"' or closed:
            raise ValueError("Invalid quote / tanda kutip tidak valid")
        else:
            cell.append(ch)
        i += 1
    headers = rows.pop(0) if rows else []
    if not headers or "" in headers or len(set(headers)) != len(headers):
        raise ValueError("Missing or duplicate header / periksa judul kolom")
    records = []
    for i, row in enumerate(rows, 2):
        if len(row) != len(headers):
            raise ValueError(f"#{i}: jumlah kolom / column count")
        records.append(dict(zip(headers, row)))
    return {"headers": headers, "records": records}


def _string(value):
    if value is None:
        return ""
    if isinstance(value, bool):
        return "true" if value else "false"
    if isinstance(value, float) and value.is_integer():
        return str(int(value))
    return str(value)


def csv_text(records: list[Mapping], fields) -> str:
    """Export explicit column order, retaining numeric negatives; prefix formulas."""
    def encode(value):
        result = _string(value)
        if isinstance(value, str) and (_FORMULA.search(result) or result.startswith(("\t", "\r", "\n"))):
            result = "'" + result
        return '"' + result.replace('"', '""') + '"'

    rows = [fields, *([row.get(field) for field in fields] for row in records)]
    return "\r\n".join(",".join(map(encode, row)) for row in rows) + "\r\n"


def _parse_money(value, mode, signed):
    if isinstance(value, str):
        value = trim(value)
        if mode == "id":
            value = re.sub(r"^Rp[" + re.escape(_JS_WHITESPACE) + "]*", "", value, flags=re.I)
            if not _INDO_MONEY.fullmatch(value):
                raise ValueError("Format IDR")
            value = value.replace(".", "").split(",")[0]
        elif mode == "fixed":
            value = re.sub(r"\.0{1,2}$", "", value)
    return amount(value, signed)


def _parse_date(value, mode):
    if isinstance(value, str) and mode == "dmy":
        value = re.sub(r"^([0-9]{2})/([0-9]{2})/([0-9]{4})$", r"\3-\2-\1", value)
    if isinstance(value, str) and mode == "datetime":
        value = re.sub(r" (?:[01][0-9]|2[0-3]):[0-5][0-9]:[0-5][0-9]$", "", value)
    if not valid_date(value):
        raise ValueError("date: invalid / tanggal tidak valid")
    return value


def _reject_constant(value):
    raise ValueError("Invalid JSON constant " + value)


def _unique_object(pairs):
    result = {}
    for name, value in pairs:
        if name in result:
            raise ValueError("Duplicate JSON object key")
        result[name] = value
    return result


def _decimal_token(text):
    try:
        return Decimal(text)
    except InvalidOperation as error:
        raise ValueError("Invalid JSON number") from error


def _js_json_value(value):
    # Only monetary fields use strict exact-decimal parsing. Other JSON numbers
    # retain the JS JSON.parse value; reconcile still rejects numeric IDs.
    if isinstance(value, Decimal):
        return float(value)
    if isinstance(value, list):
        return [_js_json_value(v) for v in value]
    if isinstance(value, dict):
        return {k: _js_json_value(v) for k,v in value.items()}
    return value


def read_report(text: str, role: str, profile: str | Mapping = "standard", filename: str | None = None) -> list[dict]:
    """Read UTF-8 CSV or JSON-array text; declarative profiles never run code."""
    if role not in ("orders", "events"):
        raise ValueError("orders | events")
    filename = role if filename is None else filename
    if isinstance(profile, str):
        profile = PROFILES.get(profile)
    try:
        if not isinstance(profile, Mapping):
            raise ValueError("Invalid profile")
        role_profile = profile.get(role, {})
        if not isinstance(role_profile, Mapping):
            raise ValueError("Invalid profile")
        opts = {**profile, **role_profile}
        fields = ORDER_FIELDS if role == "orders" else EVENT_FIELDS
        mapping = opts.get("map", {})
        defaults = opts.get("defaults", {})
        kinds = opts.get("kinds", {})
        money = opts.get("money", "integer")
        date = opts.get("date", "iso")
        if money not in ("integer", "id", "fixed") or date not in ("iso", "dmy", "datetime"):
            raise ValueError("Invalid date/money profile")
        if "delimiter" in opts and opts["delimiter"] not in (",", ";", "\t", "|"):
            raise ValueError("Invalid delimiter")
        if not all(isinstance(value, Mapping) for value in (mapping, defaults, kinds)):
            raise ValueError("Invalid profile mapping")
        for field in (*mapping, *defaults):
            if field not in (*fields, "currency"):
                raise ValueError("Unknown mapping: " + str(field))
        mapped_columns = set()
        for field in (*fields, "currency"):
            column = mapping.get(field, field)
            if not isinstance(column, str) or not trim(column):
                raise ValueError("Invalid mapping column: " + field)
            if column in mapped_columns:
                raise ValueError("Duplicate mapping column: " + column)
            mapped_columns.add(column)
        for field, value in defaults.items():
            if (field in ("order_id", "event_id", "gross", "amount") or
                    (field in COMPONENTS and (isinstance(value, bool) or value not in (0, "0")))):
                raise ValueError("Unsafe default: " + field)
            if not isinstance(value, (int, float, str)) or isinstance(value, bool):
                raise ValueError("Invalid default: " + field)
        if any(kind not in KINDS for kind in kinds.values()):
            raise ValueError("Invalid kind mapping")
        if not isinstance(text, str):
            raise ValueError("Expected UTF-8 report text")
        if text.startswith("\ufeff"):
            text = text[1:]
        if text.lstrip(_JS_WHITESPACE).startswith("["):
            records = json.loads(text.lstrip(_JS_WHITESPACE), parse_constant=_reject_constant,
                                 object_pairs_hook=_unique_object, parse_float=_decimal_token, parse_int=_decimal_token)
            headers = None
        else:
            parsed = parse_csv(text, opts.get("delimiter", ","))
            records, headers = parsed["records"], parsed["headers"]
        def column(field):
            return mapping.get(field, field)
        def check(names):
            for field in (*fields, "currency"):
                optional = field in COMPONENTS or field == "currency"
                if (not optional or field in mapping) and column(field) not in names and field not in defaults:
                    raise ValueError("Missing column / kolom wajib: " + _string(column(field)))
        if headers:
            check(headers)
        result = []
        for i, record in enumerate(records, 2 if headers else 1):
            try:
                if not isinstance(record, Mapping):
                    raise ValueError("Invalid record")
                if not headers:
                    check(record)
                row = {}
                for field in (*fields, "currency"):
                    name = column(field)
                    if name in record:
                        value = record[name]
                    elif field in defaults:
                        value = defaults[field]
                    else:
                        continue
                    if field in COMPONENTS or field in ("amount", "gross"):
                        try:
                            value = _parse_money(value, money, role == "events" and field in COMPONENTS)
                        except ValueError as error:
                            raise ValueError(_string(name) + ": invalid IDR / nominal tidak valid") from error
                    elif isinstance(value, (Decimal, list, dict)):
                        value = _js_json_value(value)
                    if field == "date":
                        value = _parse_date(value, date)
                    if field == "kind" and isinstance(value, str) and value in kinds:
                        value = kinds[value]
                    row[field] = value
                result.append({**row, "source": filename + "#" + str(i)})
            except (ValueError, TypeError) as error:
                raise ValueError(f"#{i}: {error}") from error
        return result
    except (ValueError, TypeError) as error:
        raise ValueError(filename + ": " + str(error)) from error


class Registry:
    """Isolated registry for explicitly trusted Python adapters."""
    def __init__(self):
        self._parsers = {name: (lambda text, role, file, p=profile: read_report(text, role, p, file))
                         for name, profile in PROFILES.items()}

    def register(self, name, parser):
        if not isinstance(name, str) or not name or name in self._parsers or not callable(parser):
            raise ValueError("Invalid or duplicate plugin")
        self._parsers[name] = parser
        return self

    def read(self, name, text, role, file=None):
        if name not in self._parsers:
            raise ValueError("Unknown plugin / plugin tidak dikenal")
        records = self._parsers[name](text, role, role if file is None else file)
        if not isinstance(records, list):
            raise ValueError("Plugin must return an array")
        return records


def create_registry() -> Registry:
    return Registry()


def results_csv(rows: list[Mapping]) -> str:
    """Reconciliation report rows as safe spreadsheet CSV."""
    records = []
    for row in rows:
        record = {**row, "flags": "|".join(row["flags"])}
        for fee in row["fees"]:
            record["charged_" + fee["name"]] = fee["charged"]
        records.append(record)
    fields = (*ORDER_FIELDS, *("charged_" + c for c in COMPONENTS), "refunded", "credits", "debits",
              "expected", "actual", "delta", "residual", "status", "flags", "crossPeriod", "source")
    return csv_text(records, fields)
