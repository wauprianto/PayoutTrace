"""Local-only metadata contract; this does not contact Zenodo or publish anything."""
import json
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[2]
VERSION = "0.3.0-alpha.2"
COMMIT = "b2c18431092bbc33703f14482aeb1aa3d640052f"
ZIP_SHA = "fd924d3f39aacb6a056b666836d4d75e5a82e6b9b5acf0431a990bf5aa1b3843"


class ZenodoCandidateTests(unittest.TestCase):
    def setUp(self):
        self.meta = json.loads((ROOT / "packaging/zenodo" / f"{VERSION}.json").read_text(encoding="utf-8"))
        self.root_meta = json.loads((ROOT / ".zenodo.json").read_text(encoding="utf-8"))
        self.doc = (ROOT / "docs/zenodo.md").read_text(encoding="utf-8")

    def test_version_and_software_metadata(self):
        m = self.meta
        self.assertEqual((m["version"], m["upload_type"], m["access_right"], m["license"]),
                         (VERSION, "software", "open", "MIT"))
        self.assertEqual(m["publication_date"], "2027-01-02")
        self.assertEqual(m["creators"], [{"name": "Wau, Prianto Sanema"}])
        self.assertEqual(m["creators"], self.root_meta["creators"])
        self.assertEqual(m["license"], self.root_meta["license"])
        self.assertNotIn("version", self.root_meta)

    def test_release_is_pinned_and_validation_scoped(self):
        m = self.meta
        self.assertIn(COMMIT, m["description"])
        self.assertIn(ZIP_SHA, m["description"])
        self.assertIn("synthetic", m["description"].lower())
        self.assertIn("not a production-certified", m["description"])
        self.assertIn("required before beta", m["description"])
        urls = {item["identifier"] for item in m["related_identifiers"]}
        self.assertIn(f"https://github.com/wauprianto/PayoutTrace/commit/{COMMIT}", urls)
        self.assertIn(f"https://github.com/wauprianto/PayoutTrace/releases/tag/v{VERSION}", urls)
        self.assertIn(ZIP_SHA, self.doc)
        self.assertIn("not the subsequently updated main branch", self.doc)

    def test_no_private_or_published_identifier_claim(self):
        m = self.meta
        for field in ("doi", "prereserve_doi", "grants", "communities", "contributors"):
            self.assertNotIn(field, m)
        self.assertNotRegex(json.dumps(m), r"[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}")
        self.assertNotRegex(json.dumps(m), r"10\.\d{4,9}/[^\s\"<>]+")
        self.assertIn("No deposit, DOI, or Software Heritage archival is confirmed", self.doc)
        self.assertIn("separate owner approval", self.doc)


if __name__ == "__main__":
    unittest.main()
