"""Gate only reviewed full commit SHAs, including composite dependency review."""
import re
from pathlib import Path
APPROVED = {
    "checkout": "fbc6f3992d24b796d5a048ff273f7fcc4a7b6c09",  # v5
    "setup-python": "ece7cb06caefa5fff74198d8649806c4678c61a1",  # v6
    "setup-node": "a0853c24544627f65ddf259abe73b1d18a591444",  # v5
    "upload-artifact": "b7c566a772e6b6bfb58ed0dc250532a479d7789f",  # v6
    "configure-pages": "45bfe0192ca1faeb007ade9deae92b16b8254a0d",  # v6
    "upload-pages-artifact": "184611a949513b20f61dfa428290541c8711cfdf",  # v5
    "deploy-pages": "368f82528645a54fb793d4d04e342629a3f51346",  # v5
}
for p in Path(".github/workflows").glob("*.yml"):
    for ref in re.findall(r"^\s*(?:-\s*)?uses:\s*([^\s#]+)",p.read_text(),re.M):
        m=re.fullmatch(r"actions/([\w-]+)@([a-f0-9]{40})",ref)
        if not m or APPROVED.get(m[1])!=m[2]:raise SystemExit(f"{p}: unreviewed action {ref}")
print("PASS: all public workflow actions use reviewed full SHAs")
