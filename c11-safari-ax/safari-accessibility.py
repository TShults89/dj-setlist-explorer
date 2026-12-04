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
report['exactTree'] = front([walk], 21)
with TemporaryDirectory(prefix='c11-native-safari-') as directory:
    folder = Path(directory, 'Generated')
    folder.mkdir()
    (folder/'first.wav').write_bytes(b'RIFF test fixture one')
    (folder/'second.wav').write_bytes(b'RIFF test fixture two')
    page = Path(directory, 'C11 native picker.html')
    page.write_text('''<!doctype html><meta charset="utf-8"><title>C11 picker waiting</title>
    <label>Generated folder <input id="c11Folder" type="file" webkitdirectory multiple></label>
    <script>const picker=document.getElementById('c11Folder');picker.focus();picker.addEventListener('change',()=>{
    document.title='C11 picked '+picker.files.length+' '+Array.from(picker.files).map(f=>f.webkitRelativePath).sort().join(',');});</script>''')
    report['probeOpen'] = run('open', '-a', 'Safari', str(page))
    time.sleep(2)
    report['probeTree'] = front([walk], 16)
    click = '''set elementList to entire contents of front window
    repeat with obj in elementList
      try
        if role of obj is "AXButton" then
          set raw to (name of obj as text) & "|" & (description of obj as text)
          if raw contains "Choose File" or raw contains "Generated folder" then
            click obj
            return raw
          end if
        end if
      end try
    end repeat
    return "No accessible directory input button"'''
    report['pickerClick'] = front([click], 16)
    report['pickerSheet'] = front(['return count sheets of front window'])
    if report['pickerSheet'].get('stdout') == '0':
        report['keyboardClick'] = front(['set frontmost to true', 'key code 49'])
        report['pickerSheet'] = front(['return count sheets of front window'])
    if report['pickerSheet'].get('stdout') == '1':
        report['enterFolder'] = front(['keystroke "g" using {command down, shift down}', 'delay 0.5',
            'keystroke ' + json.dumps(str(folder)), 'key code 36', 'delay 1', 'key code 36'])
        for _ in range(4):
            time.sleep(1)
            report['pickerTitle'] = front(title)
            if re.search(r'C11 picked 2 .*Generated/first.wav.*Generated/second.wav', report['pickerTitle'].get('stdout','')):
                break
        report['pickerVerified'] = bool(re.search(r'C11 picked 2 .*Generated/first.wav.*Generated/second.wav',
                                                    report.get('pickerTitle',{}).get('stdout','')))
    else:
        report['pickerVerified'] = False
print('C11_SAFARI_AX', json.dumps(report), flush=True)
