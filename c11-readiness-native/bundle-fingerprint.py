"""Compare the delivered ZIP and a reconstructed native bundle by name and content."""
from hashlib import sha256
from pathlib import Path
from sys import argv
from zipfile import ZipFile

app = Path(argv[1])
with ZipFile(app) as archive:
    names = sorted(n for n in archive.namelist() if not n.endswith("/"))
    if len(names) != len(set(names)):
        raise SystemExit("Duplicate package path")
    result = sha256()
    for name in names:
        content = archive.read(name)
        result.update(f"{sha256(content).hexdigest()}  {name}\n".encode())
    print(result.hexdigest(), len(names))
