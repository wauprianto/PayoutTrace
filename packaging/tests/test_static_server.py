"""Verify no upload route, host restrictions, and restrictive headers."""
import base64
import hashlib
import http.client
import os
from pathlib import Path
import shutil
import socket
import subprocess
import tempfile
import time
import unittest

ROOT = Path(__file__).resolve().parents[2]


@unittest.skipUnless(shutil.which("node"), "Node.js not installed")
class LocalServerTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.workspace = tempfile.TemporaryDirectory()
        path = Path(cls.workspace.name) / "test.html"
        script = "const fixture = 1;"
        cls.digest = base64.b64encode(hashlib.sha256(script.encode()).digest()).decode()
        cls.body = (f"<html><meta content=\"script-src 'sha256-{cls.digest}'\"><script type=\"module\">{script}</script>offline test</html>").encode()
        path.write_bytes(cls.body)
        with socket.socket() as s:
            s.bind(("127.0.0.1", 0))
            cls.port = s.getsockname()[1]
        cls.process = subprocess.Popen(["node", str(ROOT/"packaging/serve.mjs"), str(path)],
                                       env={**os.environ, "PORT": str(cls.port)},
                                       stdout=subprocess.PIPE, stderr=subprocess.PIPE)
        for _ in range(50):
            try:
                if cls.request("/health")[0] == 200:
                    return
            except OSError:
                time.sleep(0.05)
        cls.tearDownClass()
        raise RuntimeError("static server failed to start")

    @classmethod
    def tearDownClass(cls):
        cls.process.terminate()
        cls.process.communicate(timeout=5)
        cls.workspace.cleanup()

    @classmethod
    def request(cls, path, method="GET", body=None, headers=None):
        conn = http.client.HTTPConnection("127.0.0.1", cls.port, timeout=3)
        try:
            conn.request(method, path, body, headers or {})
            response = conn.getresponse()
            return response.status, dict(response.getheaders()), response.read()
        finally:
            conn.close()

    def test_local_get_and_csp(self):
        status, headers, body = self.request("/")
        self.assertEqual((status,body), (200,self.body))
        self.assertIn("connect-src 'none'",headers["Content-Security-Policy"])
        self.assertIn("frame-ancestors 'none'",headers["Content-Security-Policy"])
        self.assertIn(f"script-src 'sha256-{self.digest}'", headers["Content-Security-Policy"])
        self.assertEqual(headers["Cache-Control"], "no-store")

    def test_tampered_hash_fails_closed(self):
        bad = Path(self.workspace.name) / "bad.html"
        bad.write_bytes(self.body.replace(b"fixture = 1", b"fixture = 2"))
        result = subprocess.run(["node", str(ROOT/"packaging/serve.mjs"), str(bad)],
                                stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=3)
        self.assertNotEqual(result.returncode, 0)
        self.assertIn(b"HTML CSP hash mismatch", result.stderr)

    def test_head(self):
        status, headers, body = self.request("/PayoutTrace.html", "HEAD")
        self.assertEqual((status,body), (200,b""))
        self.assertEqual(int(headers["Content-Length"]),len(self.body))

    def test_reject_upload(self):
        self.assertEqual(self.request("/", "POST", b"sensitive")[0],405)
        self.assertEqual(self.request("/", "GET", b"sensitive")[0],400)

    def test_reject_remote_host_and_paths(self):
        self.assertEqual(self.request("/", headers={"Host":"remote.example"})[0],403)
        self.assertEqual(self.request("/../LICENSE")[0],404)
        self.assertEqual(self.request("/server")[0],404)


if __name__ == "__main__":
    unittest.main()
