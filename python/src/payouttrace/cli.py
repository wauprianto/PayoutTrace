"""Offline CLI matching the report artifacts and exit semantics of the JS CLI."""

from __future__ import annotations

import argparse
from collections import Counter
import json
import os
from pathlib import Path
import tempfile
import sys

from . import __version__, demo_data, read_report, reconcile, csv_text, results_csv, ORDER_FIELDS, EVENT_FIELDS
from .audit import build_manifest, fingerprint, verify_manifest
from .formats import _reject_constant, _unique_object


def _json(data, pretty=False):
    return json.dumps(data, ensure_ascii=True, indent=2 if pretty else None)


def _write_output(folder, files):
    target = Path(folder).absolute()
    target.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix=".payouttrace-", dir=target.parent) as staging:
        stage = Path(staging)
        for name, data in files.items():
            with os.fdopen(os.open(stage / name, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600),
                           "w", encoding="utf-8", newline="") as stream:
                stream.write(data)
        # Reserve a new directory. A pre-existing file, directory or symlink is rejected.
        target.mkdir(mode=0o700)
        for name in files:
            (stage / name).rename(target / name)


class _Parser(argparse.ArgumentParser):
    def error(self, message):
        # Reserve exit 2 for findings, as in the JavaScript CLI.
        self.print_usage(sys.stderr)
        self.exit(1, f"{self.prog}: error: {message}\n")


def main(argv=None) -> int:
    p = _Parser(prog="payouttrace-py", description="PayoutTrace native offline reconciliation")
    p.add_argument("--version", action="version", version=__version__)
    sub = p.add_subparsers(dest="command")
    verify = sub.add_parser("verify", help="Verify output manifest SHA-256 hashes")
    verify.add_argument("--dir", required=True)
    demo = sub.add_parser("demo", help="Run synthetic demo")
    demo.add_argument("--out")
    run = sub.add_parser("run", help="Reconcile CSV/JSON reports")
    run.add_argument("--orders", action="append", required=True)
    run.add_argument("--events", action="append", required=True)
    run.add_argument("--as-of", default="9999-12-31")
    run.add_argument("--tolerance", default=0)
    run.add_argument("--fee-tolerance", default=0)
    run.add_argument("--profile", default="standard")
    run.add_argument("--out")
    run.add_argument("--fail-on-findings", action="store_true")
    args = p.parse_args(argv)
    if args.command is None:
        p.print_help()
        return 0
    try:
        if args.command == "verify":
            print(_json(verify_manifest(args.dir)))
            return 0
        extra = {}
        inputs = []
        profile_info = "standard"
        if args.command == "demo":
            data = demo_data()
            report = reconcile(data["orders"], data["events"], as_of=data["asOf"])
            if args.out:
                extra["orders.csv"] = csv_text(data["orders"], ORDER_FIELDS)
                extra["events.csv"] = csv_text(data["events"], EVENT_FIELDS)
                for name, content in extra.items():
                    inputs.append({"role": "orders" if name.startswith("orders") else "events",
                                   "source": name, "synthetic": True, **fingerprint(content)})
        else:
            if args.profile.endswith(".json"):
                profile_bytes = Path(args.profile).read_bytes()
                profile = json.loads(profile_bytes.decode("utf-8-sig"), object_pairs_hook=_unique_object,
                                     parse_constant=_reject_constant)
                profile_info = {"source": Path(args.profile).name, **fingerprint(profile_bytes)}
            else:
                profile = profile_info = args.profile
            filenames = Counter(Path(path).name for path in args.orders + args.events)
            seen = Counter()

            def load(role):
                rows = []
                for filename in getattr(args, role):
                    path = Path(filename)
                    raw = path.read_bytes()
                    name = path.name
                    seen[name] += 1
                    source = f"{name}#{seen[name]}" if filenames[name] > 1 else name
                    inputs.append({"role": role, "source": source, **fingerprint(raw)})
                    rows.extend(read_report(raw.decode("utf-8"), role, profile, source))
                return rows

            report = reconcile(load("orders"), load("events"), as_of=args.as_of,
                               tolerance=args.tolerance, fee_tolerance=args.fee_tolerance)
        summary = report["summary"]
        if args.out:
            files = {**extra, "results.csv": results_csv(report["rows"]),
                     "orphans.csv": csv_text(report["orphans"], (*EVENT_FIELDS, "source")),
                     "report.json": _json(report), "summary.json": _json(summary, pretty=True)}
            config = {"currency": report["currency"], "asOf": report["asOf"],
                      "tolerance": report["tolerance"], "feeTolerance": report["feeTolerance"],
                      "profile": profile_info}
            manifest = build_manifest(args.command, __version__, inputs, config, files)
            _write_output(args.out, {**files, "manifest.json": _json(manifest, pretty=True)})
        print(_json(summary, pretty=True))
        if getattr(args, "fail_on_findings", False) and (summary["orders"] != summary["matched"]
                                                        or summary["orphanEvents"] or summary["replayedRows"]):
            return 2
        return 0
    except (OSError, ValueError, TypeError) as error:
        print("PayoutTrace: " + str(error), file=sys.stderr)
        return 1
