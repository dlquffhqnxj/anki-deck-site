"""Approved public Pages staging; only tracked static paths and explicit generated samples."""
import argparse
import hashlib
import json
from pathlib import Path, PurePosixPath
import re
import shutil
import subprocess

ROOT_FILES={".nojekyll","THIRD_PARTY_LICENSES.txt","README.md","index.html","deck.html",
            "favicon.svg","guide.html","preview.html","qa.html","releases.html","study.html","trial.html"}
STATIC={".html",".css",".js",".mjs",".json",".jpg",".jpeg",".png",".webp",".svg",".woff2",".mp3",".md",".txt"}
ROOTS={"assets","daily","data","deck-maker","munkyeol","previews"}
SAMPLES={f"deck-maker/rule-06/{m}/{f}" for m in ("kanji-lab","kanji-revolution") for f in ("index.html","sample.apkg","candidate.zip")}
SAMPLES.add("deck-maker/contrast/index.html")
MARKER=re.compile(r'"(?:scope|visibility|distribution)"\s*:\s*"(?:PRIVATE_ONLY|PERSONAL_USE_ONLY)"',re.I)

def allowed(name):
    p=PurePosixPath(name)
    if p.is_absolute() or any(x in (".","..") or x.startswith(".") for x in p.parts) and name!=".nojekyll":
        return False
    if name in ROOT_FILES or name in SAMPLES:return True
    if len(p.parts)<2 or p.parts[0] not in ROOTS:return False
    return p.suffix.lower() in STATIC

def stage(root, dest, report):
    root=root.resolve(); dest=dest.resolve()
    if dest.exists() or root==dest or root in dest.parents:
        raise ValueError("staging destination must be new and outside checkout")
    tracked=subprocess.check_output(["git","ls-files","-z"],cwd=root).decode().split("\0")
    paths={x for x in tracked if x and allowed(x)}
    approved=json.loads((root/"scripts/pages-paths.json").read_text())["approved_paths"]
    if len(approved)!=len(set(approved)) or any(not allowed(x) for x in approved):
        raise ValueError("invalid exact public path allowlist")
    if paths!=set(approved):
        raise ValueError("review exact public path additions/removals: "+", ".join(sorted(paths^set(approved))))
    # Reject unexpected tracked files inside a public content root rather than silently dropping.
    excluded={x for x in tracked if x and not allowed(x)}
    unexpected={x for x in excluded if PurePosixPath(x).parts[0] in ROOTS and x!="munkyeol/stage-dictionaries.py"}
    if unexpected: raise ValueError("unapproved public paths: "+", ".join(sorted(unexpected)))
    if not ROOT_FILES <= paths:raise ValueError("missing public entry point")
    dictionaries=json.loads((root/"munkyeol/furigana/dictionaries.json").read_text())
    if len(dictionaries)!=12: raise ValueError("unexpected dictionary manifest")
    generated=set(SAMPLES)
    for name, expected in dictionaries.items():
        if not re.fullmatch(r"[a-z_]+\.dat\.gz",name):raise ValueError("invalid dictionary filename")
        rel="munkyeol/furigana/dict/"+name
        if hashlib.sha256((root/rel).read_bytes()).hexdigest()!=expected:raise ValueError("dictionary digest mismatch")
        generated.add(rel)
    paths |= generated
    entries=[]
    for name in sorted(paths):
        source=root/name
        if not source.is_file() or source.is_symlink() or not source.resolve().is_relative_to(root) or any(p.is_symlink() for p in source.parents if p!=root and p.is_relative_to(root)):
            raise ValueError("invalid public source path: "+name)
        data=source.read_bytes()
        # Check explicit classification in public data, not private tags in public code.
        if source.suffix.lower() in (".json",".js",".mjs") and name.startswith(("data/","daily/","assets/","previews/")):
            if MARKER.search(data.decode("utf-8")):raise ValueError("private classification in public data: "+name)
        entries.append({"path":name,"size":len(data),"sha256":hashlib.sha256(data).hexdigest(),
                        "scope":"APPROVED_GENERATED_SAMPLE" if name in SAMPLES else "PUBLIC_STATIC_PATH"})
    dest.mkdir(parents=True)
    for entry in entries:
        target=dest/entry["path"];target.parent.mkdir(parents=True,exist_ok=True)
        shutil.copyfile(root/entry["path"],target)
        if hashlib.sha256(target.read_bytes()).hexdigest()!=entry["sha256"]:raise ValueError("staging digest mismatch")
    report.write_text(json.dumps({"files":entries,"excluded":sorted(excluded)},indent=2),encoding="utf-8")
    print(f"PASS: {len(entries)} staged files, {len(excluded)} tracked paths excluded; exact generated sample/dictionary allowlist")

if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("dest",type=Path);p.add_argument("--report",type=Path,required=True)
    a=p.parse_args();stage(Path(__file__).resolve().parents[1],a.dest,a.report)
