"""Local SHA-256 audit manifest compatible with the JavaScript CLI schema."""

from __future__ import annotations

import hashlib
import json
import os
from pathlib import Path
import re
import stat

from .engine import MAX_SAFE_INTEGER

_REQUIRED = {"results.csv", "orphans.csv", "report.json", "summary.json"}
_EXPECTED = {
    "run": _REQUIRED,
    "demo": _REQUIRED | {"orders.csv", "events.csv"},
    "odoo": {"orders.json"},  # Verification of JavaScript adapter exports only.
}
_DIGEST = re.compile("[a-f0-9]{64}")


def fingerprint(data: bytes | str) -> dict:
    """Exact UTF-8 bytes and digest (binary file inputs aren't decoded first)."""
    if isinstance(data, str):
        data = data.encode("utf-8")
    return {"bytes": len(data), "sha256": hashlib.sha256(data).hexdigest()}


def build_manifest(command: str, version: str, inputs: list, config: dict, files: dict) -> dict:
    if command not in _EXPECTED or set(files) != _EXPECTED[command]:
        raise ValueError("Unexpected or missing audit output entries")
    return {
        "schemaVersion": 1, "tool": "PayoutTrace", "version": version, "command": command,
        "inputs": inputs, "config": config,
        "outputs": {name: fingerprint(data) for name, data in files.items()},
    }


def _check_file(folder: Path, name: str) -> bytes:
    # Only fixed filenames (checked against _EXPECTED) reach here. Refuse symlinks
    # before opening, and use O_NOFOLLOW as additional protection when available.
    path = folder / name
    before = path.lstat()
    if not stat.S_ISREG(before.st_mode):
        raise ValueError("Not a regular audit file: " + name)
    flags = os.O_RDONLY | getattr(os, "O_BINARY", 0) | getattr(os, "O_NOFOLLOW", 0)
    with os.fdopen(os.open(path, flags), "rb") as handle:
        opened = os.fstat(handle.fileno())
        if not stat.S_ISREG(opened.st_mode) or (opened.st_dev, opened.st_ino) != (before.st_dev, before.st_ino):
            raise ValueError("Not a regular audit file: " + name)
        return handle.read()


def _unique_object(pairs):
    data = {}
    for k, v in pairs:
        if k in data:
            raise ValueError("Duplicate JSON object key")
        data[k] = v
    return data


def verify_manifest(folder: str | Path) -> dict:
    """Check listed file bytes for accidental corruption/changes, not authenticity.

    The manifest itself is not digitally signed. Keep a trusted external copy
    or its hash if you need evidence against coordinated manifest tampering.
    """
    folder = Path(folder)
    manifest = json.loads(_check_file(folder, "manifest.json").decode("utf-8"), object_pairs_hook=_unique_object)
    if (not isinstance(manifest, dict) or type(manifest.get("schemaVersion")) is not int
            or manifest["schemaVersion"] != 1 or manifest.get("tool") != "PayoutTrace"
            or not isinstance(manifest.get("command"), str) or manifest["command"] not in _EXPECTED
            or not isinstance(manifest.get("outputs"), dict) or not isinstance(manifest.get("version"), str)):
        raise ValueError("Invalid audit manifest")
    expected = _EXPECTED[manifest["command"]]
    if set(manifest["outputs"]) != expected:
        raise ValueError("Unexpected or missing audit output entries")
    for name in sorted(expected):
        stored = manifest["outputs"][name]
        if (not isinstance(stored, dict) or type(stored.get("bytes")) is not int
                or not 0 <= stored["bytes"] <= MAX_SAFE_INTEGER
                or not isinstance(stored.get("sha256"), str) or not _DIGEST.fullmatch(stored["sha256"])):
            raise ValueError("Invalid checksum: " + name)
        if fingerprint(_check_file(folder, name)) != {"bytes": stored["bytes"], "sha256": stored["sha256"]}:
            raise ValueError("Audit output mismatch: " + name)
    return {"verified": len(expected), "version": manifest["version"], "command": manifest["command"]}
