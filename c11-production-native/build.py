#!/usr/bin/env python3
from base64 import b64encode
from hashlib import sha256
from pathlib import Path

root = Path(__file__).resolve().parent
src = root / "src"
js = "\n".join((src / file).read_text() for file in ("evidence-inputs.js", "logic.js", "app.js"))
css = (src / "style.css").read_text()
assert "</script" not in js.lower() and "</style" not in css.lower()
def hash_source(text):
    return b64encode(sha256(text.encode()).digest()).decode()

csp = ("default-src 'none'; connect-src 'none'; base-uri 'none'; form-action 'none'; "
       f"script-src 'sha256-{hash_source(js)}'; style-src 'sha256-{hash_source(css)}'; media-src blob:")
template = (src / "index.html").read_text()
artifact = root / "dist" / "C11_Local_Listening_Review.html"
artifact.parent.mkdir(exist_ok=True)
artifact.write_text(template.replace("__CSP__", csp).replace("__STYLES__", css).replace("__SCRIPT__", js))
print(f"{sha256(artifact.read_bytes()).hexdigest()}  {artifact.name}")
