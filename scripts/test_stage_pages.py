import unittest
from stage_pages import allowed, MARKER
class StageTests(unittest.TestCase):
    def test_paths(self):
        for name in ["index.html","data/library.json","daily/jlpt/editions/2026.json","deck-maker/rule-06/kanji-lab/sample.apkg"]:
            self.assertTrue(allowed(name),name)
        for name in [".git/config",".github/workflows/pages.yml","scripts/check_catalog.py","assets/private.apkg","deck-maker/other.zip","munkyeol/stage-dictionaries.py","previews/../private.html","/tmp/x.html","assets/.secret.json"]:
            self.assertFalse(allowed(name),name)
    def test_markers(self):
        self.assertTrue(MARKER.search('{"scope":"PRIVATE_ONLY"}'))
        self.assertTrue(MARKER.search('{"distribution": "PERSONAL_USE_ONLY"}'))
        self.assertFalse(MARKER.search('{"scope":"PUBLIC_CATALOG_APPROVED"}'))
if __name__=="__main__":unittest.main()
