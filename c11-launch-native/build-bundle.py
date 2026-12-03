#!/usr/bin/env python3
"""Assemble the synthetic-only offline review .app with pinned Node and Playwright."""
from argparse import ArgumentParser
from hashlib import sha256
from pathlib import Path
import json
import shutil
import tarfile
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

node_release = "22.23.5"
node_hashes = {
    "arm64": "e7131995759b61a0170b646010d2ad35a5d37b4cb0d471f3e8317eac6f742f3d",
    "x64": "c53383238206b9ae4db23c5d8a63645e2e753bec8ab51a49cc81939aa64e9422",
}
source = Path(__file__).resolve().parents[1]
arg = ArgumentParser()
for value in ("candidate", "modules", "vendor", "output"):
    arg.add_argument(f"--{value}", required=True, type=Path)
arg.add_argument("--architecture", choices=("arm64", "x64", "both"), default="both")
arg.add_argument("--zip", type=Path)
arg.add_argument("--launcher", type=Path)
args = arg.parse_args()
digest = lambda p: sha256(p.read_bytes()).hexdigest()

app = args.output / "C11 Listening Review.app" / "Contents"
resources = app / "Resources"
resources.mkdir(parents=True, exist_ok=False)
(app / "MacOS").mkdir()
shutil.copy2(source / "mac/Info.plist", app)
launcher = app / "MacOS/C11ListeningReview"
runner = source / "mac/C11ListeningReview"
if args.launcher:
    shutil.copy2(args.launcher, launcher)
    shutil.copy2(runner, resources / "ReviewRunner")
else:
    shutil.copy2(runner, launcher)
launcher.chmod(0o755)
arches = node_hashes if args.architecture == "both" else (args.architecture,)
for architecture in arches:
    basename = f"node-v{node_release}-darwin-{architecture}"
    archive = args.vendor / (basename + ".tar.gz")
    if digest(archive) != node_hashes[architecture]:
        raise ValueError("Node archive digest does not match pinned official release")
    target = resources / "runtime" / ("x86_64" if architecture == "x64" else architecture)
    target.mkdir(parents=True)
    with tarfile.open(archive) as tar:
        for member, name in [("bin/node","node"),("LICENSE","LICENSE")]:
            with tar.extractfile(f"{basename}/{member}") as payload, (target / name).open("wb") as output:
                shutil.copyfileobj(payload, output)
    (target / "node").chmod(0o755)

for package in ("playwright", "playwright-core"):
    upstream = args.modules / package
    if json.loads((upstream / "package.json").read_text())["version"] != "1.62.1":
        raise ValueError("Unexpected Playwright version")
    shutil.copytree(upstream, resources / "node_modules" / package)
shutil.copytree(source / "tests/production-pilot",resources / "pilot")
(resources / "src").mkdir()
for name in ("adapter.cjs","logic.js","evidence-inputs.js","corroboration.cjs","launch-packaged.cjs"):
    shutil.copy2(source / "src" / name, resources / "src")
shutil.copy2(source / "package.json", resources)
utility = source / "dist/C11_Local_Listening_Review.html"
shutil.copy2(utility, resources)
shutil.copy2(args.candidate, resources / "C11_Candidate.html")
receipt = {"candidateSha256": digest(args.candidate), "utilitySha256": digest(utility),
           "evidenceVersion": "C11 metadata evidence v1", "fixtureMode": "synthetic-only",
           "node": node_release, "playwright": "1.62.1", "architectures": list(arches)}
(resources / "review-build.json").write_text(json.dumps(receipt, indent=2) + "\n")
print(json.dumps(receipt))
if args.zip:
    with ZipFile(args.zip, "w") as archive:
        for file in sorted(app.parent.rglob("*")):
            if file.is_file():
                info = ZipInfo(file.relative_to(args.output).as_posix(), (2026, 12, 3, 0, 0, 0))
                info.create_system = 3
                info.external_attr = file.stat().st_mode << 16
                info.compress_type = ZIP_DEFLATED
                with archive.open(info, "w", force_zip64=file.stat().st_size>2**31) as destination, file.open("rb") as content:
                    shutil.copyfileobj(content, destination)
