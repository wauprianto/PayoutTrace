"""Cross-build Windows x64 and arm64 standalone offline launchers with Go.
No runtime dependencies other than Windows and a browser; no installers."""
from __future__ import annotations

import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile


ROOT = Path(__file__).resolve().parent.parent
VERSION_RE = re.compile(r"\d+\.\d+\.\d+(?:-(?:alpha|beta|rc)\.\d+)?\Z")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--html", type=Path, default=ROOT / "dist/PayoutTrace.html")
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--go", default="go")
    args = parser.parse_args()
    version = json.loads((ROOT / "package.json").read_text())["version"]
    if not VERSION_RE.fullmatch(version):
        raise ValueError("unsupported release version")
    go_bin = shutil.which(args.go) or args.go
    goroot = Path(subprocess.check_output([go_bin, "env", "GOROOT"], text=True).strip())
    if not (goroot / "LICENSE").is_file():
        raise RuntimeError("Go license not found")
    args.out.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="payouttrace-launcher-") as tmp:
        working = Path(tmp)
        for source, name in ((ROOT / "packaging/launcher/main_windows.go", "main_windows.go"),
                             (args.html, "PayoutTrace.html"),
                             (ROOT / "LICENSE", "LICENSE"),
                             (goroot / "LICENSE", "GO-LICENSE.txt")):
            shutil.copyfile(source, working / name)
        for arch, label in (("amd64", "x64"), ("arm64", "arm64")):
            output = args.out.resolve() / f"PayoutTrace-{version}-windows-{label}.exe"
            if output.exists():
                raise FileExistsError(output)
            env = {**os.environ, "GOOS": "windows", "GOARCH": arch, "CGO_ENABLED": "0",
                   "GO111MODULE": "off", "GOTOOLCHAIN": "local", "GOPROXY": "off", "GOSUMDB": "off"}
            subprocess.run([go_bin, "build", "-trimpath", "-buildvcs=false",
                            "-ldflags", f"-s -w -buildid= -X main.version={version}",
                            "-o", str(output), "main_windows.go"], cwd=working, env=env, check=True)
            print(f"{hashlib.sha256(output.read_bytes()).hexdigest()}  {output.name}")


if __name__ == "__main__":
    main()
