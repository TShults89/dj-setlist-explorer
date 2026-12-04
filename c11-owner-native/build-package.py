#!/usr/bin/env python3
from hashlib import sha256
import json
from pathlib import Path
import shutil
import sys
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

base=Path(__file__).resolve().parent
candidate,modules,fixture,root,output=map(Path,sys.argv[1:])
root.mkdir(exist_ok=True,parents=True)
def put(name,data):
    p=root/name
    p.parent.mkdir(exist_ok=True,parents=True)
    p.write_bytes(data)
def digest(x):
    return sha256(x).hexdigest()
utility=base/'evaluator/dist/C11_Local_Listening_Review.html'
put('C11_Candidate.html',candidate.read_bytes())
put(utility.name,utility.read_bytes())
for f in (base/'evaluator/src').iterdir():
    if f.suffix in {'.cjs','.js'} and not f.name.startswith(('launch-','reviewer-launch')):
        put('src/'+f.name,f.read_bytes())
for name in ('playwright','playwright-core'):
    for f in sorted((modules/name).rglob('*')):
        if f.is_file() and not f.is_symlink():
            put('node_modules/'+str(f.relative_to(modules)),f.read_bytes())
for f in sorted(fixture.rglob('*')):
    if f.is_file() and not f.is_symlink():
        put('pilot/'+str(f.relative_to(fixture)),f.read_bytes())
proof=b'Generated recording source and exact edition inventory. No real recording or owner information.\n'
put('pilot/authorized-proof.txt',proof)
inventory=[]
for f in sorted((root/'pilot/SyntheticAudio').rglob('*.wav')):
    n=int(f.stem.rsplit(' ',1)[-1])
    if n>=55:
        continue
    row=dict(reviewed=True, reviewer='Synthetic CI preparation',rights='Generated fixture only',
             source='publisher-release',asset=str(f.relative_to(root/'pilot')),assetSha256=digest(f.read_bytes()),
             proof='authorized-proof.txt',proofSha256=digest(proof),recordingId=f'Generated recording {n}',
             edition='Deterministic 108-second tonal fixture',
             origin='https://fixture.invalid/authorized-rehearsal',evidence='Generated original-file proof')
    if n!=16:
        inventory.append(row)
    if n==18:
        inventory.append(dict(row,edition='Deliberately conflicting synthetic edition'))
put('pilot/authorized-releases.json',(json.dumps({'schema':1,'records':inventory},sort_keys=True)+'\n').encode())
put('review-build.json',(json.dumps(dict(candidateSha256=digest(candidate.read_bytes()),utilitySha256=digest(utility.read_bytes()),
    evidenceVersion='C11 metadata evidence v1',mode='synthetic-rehearsal',playwright='1.62.1'),sort_keys=True)+'\n').encode())
put('README.txt',b'''C11 generated rehearsal only. This ZIP contains documents, original generated audio, and reviewed source.
The reviewer checks the delivery SHA-256 and runs the per-user provisioner with an already approved Node runtime and Chrome in an authorized Mac session.
The synthetic provisioner rejects private mode. This package contains no executable application, signed installer, credentials, or owner's recording data.
Once provisioned, the owner-facing workflow opens the C11 Listening Rehearsal internet location, clicks Open evaluation, selects only the supplied synthetic XML and audio folder, then confirms the context and uses the on-screen controls.
Native owner-machine provisioning and private mode require separate permission.
''')
files=sorted(p for p in root.rglob('*') if p.is_file() and p.name!='MANIFEST-SHA256.txt')
put('MANIFEST-SHA256.txt',''.join(f'{digest(f.read_bytes())}  {f.relative_to(root).as_posix()}\n' for f in files).encode())
with ZipFile(output,'w',ZIP_DEFLATED,compresslevel=6) as z:
    for f in sorted(root.rglob('*')):
        if not f.is_file(): continue
        info=ZipInfo('C11 Listening Rehearsal/'+f.relative_to(root).as_posix(),(2026,12,4,0,0,0))
        info.compress_type=ZIP_DEFLATED
        info.external_attr=0o100644<<16
        data=f.read_bytes()
        assert not data.startswith((b"\xca\xfe\xba\xbe",b"\xcf\xfa\xed\xfe",b"\x7fELF")), f
        z.writestr(info,data)
print(json.dumps({'sha256':digest(output.read_bytes()),'files':len(files),'size':output.stat().st_size,
 'contentManifestSha256':digest((root/'MANIFEST-SHA256.txt').read_bytes())}))
