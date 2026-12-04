"""Diagnose the exact-file native picker boundary without browser setting changes."""
from pathlib import Path
from tempfile import TemporaryDirectory
import json
import subprocess
import sys
from time import monotonic,sleep

utility,pilot=map(lambda s:Path(s).resolve(),sys.argv[1:])
def cmd(*args,timeout=12):
    try:
        p=subprocess.run(args,capture_output=True,text=True,timeout=timeout)
        return {'code':p.returncode,'out':p.stdout.strip(),'err':p.stderr.strip()}
    except subprocess.TimeoutExpired:
        return {'timeout':timeout}

def ax(*lines):
    return cmd('osascript','-e','\n'.join(['tell application "System Events" to tell process "Safari"',*lines,'end tell']))

def control(role,name):
    return ax('set elementList to entire contents of front window','repeat with node in elementList','try',
       f'if role of node is {json.dumps(role)} and ((name of node as text) is {json.dumps(name)} or (description of node as text) is {json.dumps(name)}) then',
       'click node','return "clicked"','end if','end try','end repeat','return "not found"')

def visible():
    return ax('set details to {}','set elementList to entire contents of front window','repeat with node in elementList',
        'try','set end of details to (role of node as text) & "|" & (name of node as text) & "|" & (description of node as text) & "|" & (value of node as text)',
        'end try','end repeat','return details')

def wait_text(phrase,limit=20):
    done=monotonic()+limit
    last={}
    while monotonic()<done:
        last=visible()
        if phrase in last.get('out',''):return {'seen':True,'ax':last}
        sleep(.5)
    return {'seen':False,'ax':last}

def sheet():
    return ax('if (count sheets of front window)=0 then return "no sheet"',
      'set details to {}','repeat with node in (buttons of first sheet of front window)','try',
      'set end of details to (name of node as text) & "|" & (enabled of node as text)',
      'end try','end repeat','return details')

def goto(target):
    return ax('keystroke "g" using {command down, shift down}','delay 0.5',
       'keystroke '+json.dumps(str(target)), 'key code 36','delay 1')

out={}
try:
    with TemporaryDirectory() as tmp:
        warm=Path(tmp,'warmup.html')
        warm.write_text('<title>C11 Safari warmup</title><p>C11 Safari warmup</p>')
        out['warmup']=cmd('open','-a','Safari',str(warm))
        out['front']=ax('set frontmost to true')
        wait_text('C11 Safari warmup',10)
        out['fileOpen']=cmd('open','-a','Safari',str(utility))
        out['fileReady']=wait_text('Ready for local preparation.')
    if not out['fileReady']['seen']:raise RuntimeError('Exact native file did not reach the setup readout.')
    out['xmlOpen']=control('AXButton','no file selected')
    out['xmlSheet']=sheet()
    out['xmlNavigate']=goto(pilot)
    # The go-to sheet only navigates. Select the actual XML file explicitly.
    out['xmlSelect']=ax('keystroke "Synthetic Collection.xml"','delay 0.7','key code 36','delay 0.7')
    out['xmlSheetAfter']=sheet()
    out['xmlValue']=wait_text('Synthetic Collection.xml')
    if not out['xmlValue']['seen']:raise RuntimeError('Native XML open panel did not return the fixture filename.')
    out['folderOpen']=control('AXButton','no files selected')
    out['folderSheet']=sheet()
    out['folderNavigate']=goto(pilot/'SyntheticAudio')
    out['folderSelect']=ax('key code 36','delay 0.8')
    out['folderSheetAfter']=sheet()
    if 'Upload|true' in out['folderSheetAfter'].get('out',''):
        out['folderConfirm']=ax('click button "Upload" of first sheet of front window')
    out['matched']=wait_text('local files matched. Listening context')
    if not out['matched']['seen']:raise RuntimeError('Native directory selection did not reach exact-utility fixture matching.')
    out['synthetic']=control('AXCheckBox','Synthetic reviewer pilot')
    out['confirm']=control('AXButton','Confirm context and check sample')
    out['prepared']=wait_text('Development listening',35)
    if not out['prepared']['seen']:raise RuntimeError('The exact Safari file did not prepare generated audio.')
    out['play']=control('AXButton','Play')
    out['played']=wait_text('Excerpt played. Responses are saved as you answer.')
    if not out['played']['seen']:raise RuntimeError('Native file-origin playback completion was not observed.')
    out['answer']=control('AXRadioButton','6')
    out['save']=wait_text('Response saved locally.')
    out['reload']=ax('keystroke "r" using command down')
    out['restored']=wait_text('Local session recovered.')
except RuntimeError as error:
    out['blocker']=str(error)
print('C11_SAFARI_CHOOSER',json.dumps(out),flush=True)
