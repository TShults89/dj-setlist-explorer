"""Use standard macOS and Safari UI to play exact file-origin synthetic audio."""
import json
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
import time

utility, fixtures=map(lambda p:Path(p).resolve(),sys.argv[1:])


def command(*args,timeout=12):
    try:
        p=subprocess.run(args,capture_output=True,text=True,timeout=timeout)
        return {"code":p.returncode,"stdout":p.stdout.strip(),"stderr":p.stderr.strip()}
    except subprocess.TimeoutExpired:
        return {"timeoutSeconds":timeout}


def ax(*lines):
    script="\n".join(['tell application "System Events" to tell process "Safari"',*lines,'end tell'])
    return command("osascript","-e",script)

def tree():
    return ax('set elementList to entire contents of front window',
              'set details to {}',
              'repeat with itemRef in elementList',
              'try',
              'set end of details to (role of itemRef as text) & "|" & (name of itemRef as text) & "|" & (description of itemRef as text) & "|" & (value of itemRef as text)',
              'end try',
              'end repeat',
              'return details')

def press(role,name):
    return ax('set elementList to entire contents of front window',
              'repeat with itemRef in elementList',
              'try',
              f'if role of itemRef is {json.dumps(role)} and ((name of itemRef as text) is {json.dumps(name)} or (description of itemRef as text) is {json.dumps(name)}) then',
              'click itemRef','return "clicked"','end if','end try','end repeat','return "unavailable"')

def wait_text(text,seconds=16):
    deadline=time.monotonic()+seconds
    observed={}
    while time.monotonic()<deadline:
        observed=tree()
        if text in observed.get("stdout",""):
            return {"matched":True,"tree":observed}
        time.sleep(.5)
    return {"matched":False,"tree":observed}

def choose(label,target):
    click=press("AXButton",label)
    sheet=ax('return count sheets of front window')
    if sheet.get("stdout")!="1":
        return {"click":click,"sheet":sheet}
    entry=ax('keystroke "g" using {command down, shift down}','delay 0.5',
             'keystroke '+json.dumps(str(target)),'key code 36','delay 1','key code 36')
    return {"click":click,"sheet":sheet,"entry":entry}

proof={}
try:
    with TemporaryDirectory(prefix="c11-safari-startup-") as scratch:
        warmup=Path(scratch,"browser-warmup.html")
        warmup.write_text("<!doctype html><title>C11 Safari warmup</title><p>C11 Safari warmup</p>")
        proof["warmupOpen"]=command("open","-a","Safari",str(warmup))
        proof["frontmost"]=ax("set frontmost to true")
        proof["warmup"]=wait_text("C11 Safari warmup",8)
        proof["open"]=command("open","-a","Safari",str(utility))
        proof["ready"]=wait_text("Ready for local preparation.",12)
        if not proof["ready"]["matched"]:
            proof["initialReady"]=proof["ready"]
            proof["reloadUtility"]=ax('keystroke "r" using command down')
            proof["ready"]=wait_text("Ready for local preparation.",12)
    if not proof["ready"]["matched"]:
        raise RuntimeError("Exact utility never reached file-origin setup.")
    proof["xml"]=choose("no file selected",fixtures/"Synthetic Collection.xml")
    time.sleep(1)
    proof["folder"]=choose("no files selected",fixtures/"SyntheticAudio")
    proof["matchedCollection"]=wait_text("local files matched. Listening context")
    if not proof["matchedCollection"]["matched"]:
        raise RuntimeError("The exact utility did not match the native selected fixture.")
    proof["pilot"]=press("AXCheckBox","Synthetic reviewer pilot")
    proof["prepare"]=press("AXButton","Confirm context and prepare clips")
    proof["prepared"]=wait_text("Development listening",25)
    if not proof["prepared"]["matched"]:
        raise RuntimeError("Native Safari did not prepare synthetic excerpts.")
    proof["play"]=press("AXButton","Play")
    proof["played"]=wait_text("Excerpt played. Responses are saved as you answer.")
    if not proof["played"]["matched"]:
        raise RuntimeError("The Safari file-origin audio completion was not observed.")
    proof["answer"]=press("AXRadioButton","6")
    proof["saved"]=wait_text("Response saved locally.")
    if not proof["saved"]["matched"]:
        raise RuntimeError("The Safari response-save marker was not observed.")
    proof["reload"]=ax('keystroke "r" using command down')
    proof["restored"]=wait_text("Local session recovered.")
    proof["savedAnswerRecovered"]=any(line.startswith("AXRadioButton|6|") and line.endswith("|1") for
        line in proof["restored"]["tree"].get("stdout","").split(", "))
except (RuntimeError,OSError) as error:
    proof["limitation"]=str(error)
print("C11_SAFARI_NATIVE_FILE_AUDIO",json.dumps(proof),flush=True)
