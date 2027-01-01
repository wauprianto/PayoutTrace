"""Generate Homebrew and WinGet manifests only from an actual public GitHub release.

Verifies the immutable version/tag, exact expected asset set, release checksums
and SHA-256 of each downloaded asset. No GitHub mutations or credentials.
"""
from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path
import re
from urllib.parse import urlparse
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parent.parent
REPO = "wauprianto/PayoutTrace"
VERSION = re.compile(r"\d+\.\d+\.\d+(?:-(?:alpha|beta|rc)\.\d+)?\Z")
CHECKSUM = re.compile(r"([a-fA-F0-9]{64}) [ *]([A-Za-z0-9._-]+)\Z")
TRUSTED_HOSTS = {"api.github.com", "github.com", "release-assets.githubusercontent.com",
                 "objects.githubusercontent.com", "github-releases.githubusercontent.com"}
LIMIT = 50 * 1024 * 1024


def fetch(url: str, limit: int = LIMIT) -> bytes:
    parsed = urlparse(url)
    if parsed.scheme != "https" or parsed.hostname not in TRUSTED_HOSTS or parsed.username:
        raise ValueError("untrusted release URL")
    req = Request(url, headers={"User-Agent": "PayoutTrace-manifest-generator", "Accept": "application/vnd.github+json" if parsed.hostname == "api.github.com" else "application/octet-stream"})
    with urlopen(req, timeout=60) as response:
        final = urlparse(response.geturl())
        if final.scheme != "https" or final.hostname not in TRUSTED_HOSTS:
            raise ValueError("untrusted release redirect")
        data = response.read(limit + 1)
        if len(data) > limit:
            raise ValueError("release asset too large")
        return data


def asset_names(version: str) -> dict[str, str]:
    return {
        "TARBALL": f"payouttrace-{version}.tgz",
        "WINDOWS_X64": f"PayoutTrace-{version}-windows-x64.exe",
        "WINDOWS_ARM64": f"PayoutTrace-{version}-windows-arm64.exe",
    }


def digest_table(data: bytes) -> dict[str, str]:
    result = {}
    for line in data.decode("utf8").splitlines():
        m = CHECKSUM.fullmatch(line)
        if not m:
            raise ValueError("malformed checksum line")
        sha, name = m.groups()
        if name in result:
            raise ValueError("duplicate checksum")
        result[name] = sha.lower()
    if not result:
        raise ValueError("missing checksums")
    return result


def release_values(version: str, download=fetch) -> dict[str, str]:
    if not VERSION.fullmatch(version):
        raise ValueError("invalid version")
    tag = f"v{version}"
    base = f"https://github.com/{REPO}/releases/download/{tag}/"
    release_url = f"https://api.github.com/repos/{REPO}/releases/tags/{tag}"
    release = json.loads(download(release_url, 1024 * 1024))
    if release.get("draft") or release.get("tag_name") != tag or not release.get("published_at"):
        raise ValueError("no published release for that tag")
    assets = {}
    for asset in release.get("assets", []):
        name = asset.get("name")
        if name in assets:
            raise ValueError(f"duplicate release asset: {name}")
        assets[name] = asset

    def verified_url(name: str) -> str:
        expected = base + name
        asset = assets.get(name, {})
        if asset.get("browser_download_url") != expected or asset.get("state") != "uploaded":
            raise ValueError(f"missing verified release asset: {name}")
        return expected

    sums = digest_table(download(verified_url("SHA256SUMS.txt"), 1024 * 1024))
    values = {"VERSION": version}
    for placeholder, name in asset_names(version).items():
        url = verified_url(name)
        if name not in sums:
            raise ValueError(f"checksum absent: {name}")
        payload = download(url, LIMIT)
        digest = hashlib.sha256(payload).hexdigest()
        if digest != sums[name] or len(payload) != assets[name].get("size"):
            raise ValueError(f"release bytes do not match checksum/size: {name}")
        platform_digest = assets[name].get("digest")
        if platform_digest and platform_digest != f"sha256:{digest}":
            raise ValueError(f"GitHub asset digest mismatch: {name}")
        values[placeholder + "_URL"] = url
        values[placeholder + "_SHA256"] = digest if placeholder == "TARBALL" else digest.upper()
    return values


def render(text: str, values: dict[str, str]) -> str:
    text = re.sub(r"@([A-Z_0-9]+)@", lambda m: values[m.group(1)], text)
    if re.search(r"@[A-Z_0-9]+@", text):
        raise ValueError("unresolved placeholder")
    return text


def generate(values: dict[str, str], out: Path) -> list[Path]:
    # Stage every render before creating anything; a failed check produces no manifests.
    paths = {
        "homebrew/Formula/payouttrace.rb": "homebrew/payouttrace.rb.in",
        "winget/Wauprianto.PayoutTrace.yaml": "winget/version.yaml.in",
        "winget/Wauprianto.PayoutTrace.installer.yaml": "winget/installer.yaml.in",
        "winget/Wauprianto.PayoutTrace.locale.en-US.yaml": "winget/defaultLocale.yaml.in",
    }
    rendered = {out / dest: render((ROOT / "packaging" / source).read_text(), values)
                for dest, source in paths.items()}
    out.mkdir(parents=True, exist_ok=False)
    for path, content in rendered.items():
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(content, encoding="utf8")
    return list(rendered)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--version", required=True)
    parser.add_argument("--out", type=Path, required=True, help="new directory")
    args = parser.parse_args()
    if args.out.exists():
        parser.error("--out must be new")
    for path in generate(release_values(args.version), args.out):
        print(path)
    print("Verified downloaded release assets. Review and validate with brew/winget before submission.")


if __name__ == "__main__":
    main()
