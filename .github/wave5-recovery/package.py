from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import hashlib
import io
import json
import re
import shutil
import subprocess
import tarfile
import tempfile
import zipfile

repository = 'TShults89/dj-setlist-explorer'
plan_path = Path('.github/wave5-recovery/checkpoints.json')
plan = json.loads(plan_path.read_text())
delivery = Path('recovery-delivery')
evidence = delivery / 'evidence'
evidence.mkdir(parents=True)
for directory in ('builds', 'ci', 'patches'):
    (evidence / directory).mkdir()
shutil.copyfile(plan_path, evidence / 'checkpoints.json')

def call(*args):
    return subprocess.check_output(args)

def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

checkouts = list(dict.fromkeys(row['checkout'] for row in plan.values()))
subprocess.run(['git', 'fetch', '--no-tags', 'origin', *checkouts], check=True)
commits = {}
for checkout in checkouts:
    head, tree, *parents = call('git', 'show', '-s', '--format=%H %T %P', checkout).decode().split()
    assert head == checkout
    commits[head] = {'tree': tree, 'parents': parents}
(evidence / 'git-trees-and-parents.json').write_text(json.dumps(commits, indent=2) + '\n')
main = plan['main']['checkout']

for slot, row in plan.items():
    head = row['checkout']
    info = commits[head]
    if 'tree' in row:
        assert info['tree'] == row['tree'], slot
    if row.get('pr'):
        assert info['parents'] == [row['base'], row['head']], slot
    if ('pr' in row and slot != 'mobile_original_red') or slot in ('p01', 'worker'):
        (evidence / 'patches' / f'{slot}.patch').write_bytes(call('git', 'diff', '--binary', main, head))
    if 'artifact' not in row:
        continue
    archive = call('git', 'archive', head)
    with tempfile.TemporaryDirectory(prefix='wave5-') as scratch:
        with tarfile.open(fileobj=io.BytesIO(archive), mode='r:') as tar:
            tar.extractall(scratch, filter='data')
        subprocess.run(['node', 'scripts/build-offline.mjs'], cwd=scratch, check=True)
        dest = evidence / 'builds' / f'DJ_Setlist_Explorer_Wave_5_{row["artifact"]}.html'
        shutil.copyfile(Path(scratch) / 'dist' / 'dj-setlist-explorer.html', dest)
        assert sha(dest) == row['sha256'], (slot, sha(dest))

def archive_job(args):
    slot, row, job = args
    info = json.loads(call('gh', 'api', f'repos/{repository}/actions/jobs/{job}'))
    log = call('gh', 'api', '--allow-escape-sequences', f'repos/{repository}/actions/jobs/{job}/logs')
    file = evidence / 'ci' / f'job-{job}.log'
    file.write_bytes(log)
    text = log.decode('utf-8', errors='replace')
    checkout = re.findall(r'git log -1 --format=%H\n[^\n]+ ([0-9a-f]{40})\n', text)
    assert checkout == [row['checkout']], (slot, job, checkout)
    counts = Counter()
    for key, count in re.findall(r'(?:#|ℹ) (tests|pass|fail|skipped|cancelled|todo) (\d+)', text):
        counts[key] += int(count)
    return slot, {'job': job, 'conclusion': info['conclusion'], 'counts': dict(counts), 'sha256': sha(file)}

tasks = [(slot, row, job) for slot, row in plan.items() for job in row.get('jobs', [])]
details = {}
with ThreadPoolExecutor(max_workers=4) as pool:
    for slot, item in pool.map(archive_job, tasks):
        details.setdefault(slot, []).append(item)
for slot, jobs in details.items():
    counts = Counter()
    for job in jobs:
        counts.update(job['counts'])
    expected = plan[slot]
    failed = expected.get('failures', 0)
    assert sum(job['conclusion'] == 'failure' for job in jobs) == failed, slot
    assert all(job['conclusion'] in ('success', 'failure') for job in jobs), slot
    assert counts['pass'] + failed == counts['tests'] == expected['tests'], (slot, counts)
    assert counts['fail'] == failed and not any(counts[k] for k in ('skipped', 'cancelled', 'todo')), slot
    print(slot, dict(counts), flush=True)
(evidence / 'ci-verification.json').write_text(json.dumps(details, indent=2) + '\n')

clean = 'DJ_Setlist_Explorer_Wave_5_Main_Clean.html'
shutil.copyfile(evidence / 'builds' / clean, delivery / clean)
handoff = 'DJ_Setlist_Explorer_Wave_5_Recovery_Handoff.md'
shutil.copyfile('.github/wave5-recovery/Handoff.md', delivery / handoff)
shutil.copyfile(delivery / handoff, evidence / handoff)
parts = sorted(path for path in evidence.rglob('*') if path.is_file())
manifest = evidence / 'MANIFEST_SHA256.txt'
manifest.write_text(''.join(f'{sha(file)}  {file.relative_to(evidence).as_posix()}\n' for file in parts))
archive = delivery / 'DJ_Setlist_Explorer_Wave_5_Recovered_Evidence.zip'
with zipfile.ZipFile(archive, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=6) as out:
    for file in parts + [manifest]:
        out.write(file, file.relative_to(evidence).as_posix())
with zipfile.ZipFile(archive) as out:
    assert not out.testzip()
    assert len(out.infolist()) == len(parts) + 1
    for line in out.read('MANIFEST_SHA256.txt').decode().splitlines():
        digest, member = line.split('  ', 1)
        assert hashlib.sha256(out.read(member)).hexdigest() == digest
checksum = delivery / 'DJ_Setlist_Explorer_Wave_5_SHA256SUMS.txt'
checksum.write_text(''.join(f'{sha(delivery / name)}  {name}\n' for name in (clean, archive.name, handoff)))
print(f'Manifest entries: {len(parts)}')
print(checksum.read_text(), end='')
