#!/usr/bin/env python3
"""Build a synthetic-only browser review package, without an app or runtime executable."""
import hashlib
import json
from pathlib import Path
import sys
import zipfile

base = Path(__file__).resolve().parents[1]
candidate, modules, destination = map(Path, sys.argv[1:])
utility = base / "dist/C11_Local_Listening_Review.html"

def sha(data):
    return hashlib.sha256(data).hexdigest()

files = {
    "review-build.json": (json.dumps({
        "candidateSha256": sha(candidate.read_bytes()), "utilitySha256": sha(utility.read_bytes()),
        "fixtureMode": "synthetic-only", "evidenceVersion":"C11 metadata evidence v1", "playwright": "1.62.1",
    }, sort_keys=True)+"\n").encode(),
    "C11_Candidate.html": candidate.read_bytes(),
    utility.name: utility.read_bytes(),
}
for name in ["launch-browser-review.cjs", "adapter.cjs", "logic.js", "evidence-inputs.js", "corroboration.cjs"]:
    files["src/"+name] = (base/"src"/name).read_bytes()
for name in ("playwright", "playwright-core"):
    for file in (modules/name).rglob("*"):
        if file.is_file() and not file.is_symlink():
            files["node_modules/"+file.relative_to(modules).as_posix()] = file.read_bytes()
pilot = base/"tests/production-pilot"
for file in pilot.rglob("*"):
    if file.is_file() and not file.is_symlink():
        files["pilot/"+file.relative_to(pilot).as_posix()] = file.read_bytes()
files["README.txt"] = (
    "C11 synthetic browser-route rehearsal for an authorized reviewer.\n"
    "Contains document and JavaScript source. Requires existing trusted Node 22+ and Google Chrome.\n"
    "Verify the published outer SHA-256 before either opening or running package contents.\n"
    "A reviewer may launch with trusted Node using src/launch-browser-review.cjs --self-test.\n"
    "No owner material, owner workflow approval, installer, or unsigned Mac application is included.\n"
).encode()
files["MANIFEST-SHA256.txt"] = "".join(f"{sha(data)}  {name}\n" for name,data in sorted(files.items())).encode()
with zipfile.ZipFile(destination,"w",zipfile.ZIP_STORED) as archive:
    for name,data in sorted(files.items()):
        assert not data.startswith((b"\xca\xfe\xba\xbe",b"\xcf\xfa\xed\xfe",b"\x7fELF")), name
        info=zipfile.ZipInfo("C11 Browser Reviewer/"+name,(2026,12,4,0,0,0))
        info.external_attr=0o100644<<16
        archive.writestr(info,data)
print(json.dumps({"archiveSha256":sha(destination.read_bytes()),"files":len(files),"size":destination.stat().st_size}))
