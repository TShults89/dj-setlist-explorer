"""Probe a real Safari picker with existing UI access, without preference changes."""
from pathlib import Path
from tempfile import TemporaryDirectory
import json
import re
import subprocess
import time
import sys


def run(*args, timeout=12):
    try:
        p = subprocess.run(args, capture_output=True, text=True, timeout=timeout)
        return dict(code=p.returncode, stdout=p.stdout.strip(), stderr=p.stderr.strip())
    except subprocess.TimeoutExpired:
        return dict(timeoutSeconds=timeout)


def ax(script, timeout=12):
    return run('osascript', '-e', script, timeout=timeout)


def front(lines, timeout=12):
    return ax('\n'.join(['tell application "System Events" to tell process "Safari"', *lines, 'end tell']), timeout=timeout)


report = {'safari': run('defaults', 'read', '/Applications/Safari.app/Contents/Info', 'CFBundleShortVersionString')}
report['exactOpen'] = run('open', '-a', 'Safari', str(Path(sys.argv[1]).resolve()))
time.sleep(3)
title = ['return name of front window']
report['exactTitle'] = front(title)
walk = '''set elementList to entire contents of front window
set descriptions to {}
repeat with obj in elementList
  try
    set end of descriptions to (role of obj as text) & "|" & (description of obj as text) & "|" & (name of obj as text) & "|" & (value of obj as text)
  on error
    try
      set end of descriptions to (role of obj as text) & "|" & (description of obj as text)
    end try
  end try
end repeat
return descriptions'''
report['exactTrees'] = []
for _ in range(8):
    tree = front([walk], 12)
    report['exactTrees'].append(tree)
    if 'Local music folder' in tree.get('stdout',''):
        break
    time.sleep(1)
click = """set elementList to entire contents of front window
set matchingButtons to {}
repeat with obj in elementList
  try
    if role of obj is "AXButton" and name of obj is "no files selected" then set end of matchingButtons to obj
  end try
end repeat
if (count of matchingButtons) is not 1 then return "Expected one plural directory control; got " & (count matchingButtons)
click item 1 of matchingButtons
return "Activated directory control through Accessibility"
"""
with TemporaryDirectory(prefix='c11-exact-safari-') as directory:
    folder = Path(directory, 'Generated')
    folder.mkdir()
    for name in ('first.wav', 'second.wav'):
        (folder/name).write_bytes(b'RIFF generated file-picker placeholder')
    report['actualPickerClick'] = front([click], 14)
    report['actualPickerSheet'] = front(['return count sheets of front window'])
    if report['actualPickerSheet'].get('stdout') == '1':
        report['actualPickerSelection'] = front(['keystroke "g" using {command down, shift down}', 'delay 0.5',
            'keystroke ' + json.dumps(str(folder)), 'key code 36', 'delay 1', 'key code 36'])
        time.sleep(2)
        report['actualPickerAfter'] = front([walk], 14)
        report['actualPickerVerified'] = bool(re.search(r'2 files',report['actualPickerAfter'].get('stdout',''),re.I))
print('C11_SAFARI_AX', json.dumps(report), flush=True)
