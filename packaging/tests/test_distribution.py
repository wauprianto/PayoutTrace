"""Standard-library tests for release asset validation and platform generation."""
import hashlib
import importlib.util
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

spec = importlib.util.spec_from_file_location("generator", Path(__file__).resolve().parents[1] / "generate-platform-manifests.py")
generator = importlib.util.module_from_spec(spec)
spec.loader.exec_module(generator)
V = "0.2.0-alpha.1"


class GeneratorTests(unittest.TestCase):
    def fixture(self):
        names = generator.asset_names(V)
        base = f"https://github.com/{generator.REPO}/releases/download/v{V}/"
        bodies = {base+n: n.encode() for n in names.values()}
        sums = "".join(f"{hashlib.sha256(v).hexdigest()}  {k.rsplit('/', 1)[-1]}\n" for k,v in bodies.items()).encode()
        bodies[base+"SHA256SUMS.txt"] = sums
        release = {"draft": False, "tag_name": f"v{V}", "published_at": "2027-01-01T00:00:00Z",
                   "assets": [{"name": k.rsplit("/", 1)[-1], "size": len(v), "browser_download_url": k,
                               "state": "uploaded", "digest": f"sha256:{hashlib.sha256(v).hexdigest()}"} for k,v in bodies.items()]}
        url = f"https://api.github.com/repos/{generator.REPO}/releases/tags/v{V}"
        bodies[url] = json.dumps(release).encode()
        return bodies, url

    def test_verified_manifest_generation(self):
        bodies, _ = self.fixture()
        vals = generator.release_values(V, lambda url, limit: bodies[url])
        with TemporaryDirectory() as temp:
            paths = generator.generate(vals, Path(temp)/"result")
            self.assertEqual(len(paths), 4)
            for path in paths:
                self.assertNotIn("@VERSION@", path.read_text())
            self.assertIn(vals["TARBALL_SHA256"], paths[0].read_text())
            self.assertIn(vals["WINDOWS_ARM64_SHA256"], paths[2].read_text())

    def test_invalid_version(self):
        with self.assertRaises(ValueError):
            generator.release_values("../wrong", lambda *_: self.fail("should not download"))

    def test_draft_rejected(self):
        bodies, url = self.fixture()
        release = json.loads(bodies[url])
        release["draft"] = True
        bodies[url] = json.dumps(release).encode()
        with self.assertRaisesRegex(ValueError, "published"):
            generator.release_values(V, lambda url, limit: bodies[url])

    def test_tampered_asset_rejected(self):
        bodies, _ = self.fixture()
        target = next(k for k in bodies if k.endswith("-x64.exe"))
        bodies[target] += b"x"
        with self.assertRaisesRegex(ValueError, "checksum/size"):
            generator.release_values(V, lambda url, limit: bodies[url])

    def test_unexpected_release_url_rejected(self):
        bodies, url = self.fixture()
        release = json.loads(bodies[url])
        release["assets"][0]["browser_download_url"] = "https://example.com/evil"
        bodies[url] = json.dumps(release).encode()
        with self.assertRaisesRegex(ValueError, "verified release asset"):
            generator.release_values(V, lambda url, limit: bodies[url])

    def test_checksum_policies(self):
        line = b"a"*64 + b"  valid.tgz\n"
        with self.assertRaisesRegex(ValueError, "duplicate"):
            generator.digest_table(line+line)
        with self.assertRaisesRegex(ValueError, "malformed"):
            generator.digest_table(b"123 notvalid\n")
        with self.assertRaisesRegex(ValueError, "missing"):
            generator.digest_table(b"")


if __name__ == "__main__":
    unittest.main()
