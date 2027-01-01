"""Add offline HTML and deterministic, source-only Odoo add-on ZIP, then hash artifacts."""
from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path
import shutil
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parent.parent


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", required=True, type=Path)
    args = parser.parse_args()
    out = args.out
    if not out.is_dir():
        raise ValueError("existing artifact directory required")
    version = json.loads((ROOT / "package.json").read_text())["version"]
    destination = out / "PayoutTrace.html"
    if destination.exists():
        raise FileExistsError(destination)
    shutil.copyfile(ROOT / "dist/PayoutTrace.html", destination)
    addon = ROOT / "addons/payouttrace_odoo"
    if not (addon / "__manifest__.py").is_file():
        raise ValueError("missing Odoo manifest")
    zip_path = out / f"payouttrace-odoo-{version}.zip"
    with ZipFile(zip_path, "x", compression=ZIP_DEFLATED, compresslevel=9) as archive:
        for path in sorted(addon.rglob("*")):
            if not path.is_file() or path.is_symlink() or "__pycache__" in path.parts or path.suffix in {".pyc", ".pyo"}:
                continue
            if any(part.startswith(".") for part in path.relative_to(addon).parts):
                continue
            info = ZipInfo(path.relative_to(addon.parent).as_posix(), date_time=(1980,1,1,0,0,0))
            info.compress_type = ZIP_DEFLATED
            info.external_attr = 0o100644 << 16
            archive.writestr(info, path.read_bytes(), compress_type=ZIP_DEFLATED, compresslevel=9)
    checksums = []
    for path in sorted(out.iterdir()):
        if not path.is_file() or path.is_symlink() or path.name == "SHA256SUMS.txt":
            raise ValueError(f"unexpected artifact: {path.name}")
        checksums.append(f"{hashlib.sha256(path.read_bytes()).hexdigest()}  {path.name}\n")
    with (out / "SHA256SUMS.txt").open("x", encoding="ascii", newline="\n") as f:
        f.writelines(checksums)


if __name__ == "__main__":
    main()
