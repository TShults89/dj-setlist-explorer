#!/usr/bin/env python3
"""Probe the clean hosted Mac only. Uses generated files and normal security."""
import hashlib
import http.server
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import threading
import time
import urllib.request

zip_path, baseline_app = map(lambda p:Path(p).resolve(),sys.argv[1:])
chrome=Path("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome")
name="C11_Mac_Review_Launch.zip"
app_name="C11 Listening Review.app"
proof={}

def command(*args, timeout=15):
    try:
        result=subprocess.run(args,capture_output=True,text=True,timeout=timeout)
        return {"code":result.returncode,"stdout":result.stdout.strip(),"stderr":result.stderr.strip()}
    except subprocess.TimeoutExpired:
        return {"timeoutSeconds":timeout}
    except OSError as error:
        return {"error":str(error)}

def until(check, seconds):
    end=time.monotonic()+seconds
    while time.monotonic()<end:
        if check(): return True
        time.sleep(.5)
    return False

with tempfile.TemporaryDirectory(prefix="c11-native-readiness-") as tmp:
    temp=Path(tmp)
    executable=baseline_app/"Contents/MacOS/C11ListeningReview"
    direct=temp/"direct.json"; launch=temp/"launch.json"
    proof["intelDirect"]=command(str(executable),"--self-test",str(direct),timeout=100)
    proof["intelLaunchServices"]=command("/usr/bin/open","-n","-W",str(baseline_app),"--args","--self-test",str(launch),timeout=115)
    proof["intelReceiptsMatch"]=direct.is_file() and launch.is_file() and json.loads(direct.read_text())==json.loads(launch.read_text())
    if direct.is_file(): proof["intelReceipt"]=json.loads(direct.read_text())
    print("C11_INTEL_RESULT",json.dumps(proof),flush=True)
    resources=baseline_app/"Contents/Resources"
    file_page=resources/"C11_Local_Listening_Review.html"
    proof["safariOpenFile"]=command("/usr/bin/open","-a","Safari",str(file_page))
    time.sleep(3)
    proof["safariFileNavigation"]=command("/usr/bin/osascript","-e",
        'tell application "Safari" to get the URL of the current tab of the front window',timeout=8)
    proof["safariFileDom"]=command("/usr/bin/osascript","-e",
        'tell application "Safari" to do JavaScript "JSON.stringify({url:location.href,status:document.getElementById(\'status\')?.textContent,folder:!!document.getElementById(\'folder\')})" in current tab of front window',timeout=8)
    proof["safariAccessibility"]=command("/usr/bin/osascript","-e",
        'tell application "System Events" to get name of first window of application process "Safari"',timeout=8)
    print("C11_SAFARI_FILE_PROBE",json.dumps({k:v for k,v in proof.items() if k.startswith('safari')}),flush=True)
    downloads=temp/"Downloads"; downloads.mkdir()
    profile=temp/"Chrome"; default=profile/"Default"; default.mkdir(parents=True)
    (default/"Preferences").write_text(json.dumps({"download":{"default_directory":str(downloads),"prompt_for_download":False}}))
    requests=[]
    class Web(http.server.BaseHTTPRequestHandler):
        def do_GET(self):
            requests.append(self.path)
            if self.path=="/"+name:
                self.send_response(200)
                self.send_header("Content-Type","application/zip")
                self.send_header("Content-Disposition",f'attachment; filename="{name}"')
                self.send_header("Content-Length",str(zip_path.stat().st_size))
                self.end_headers()
                with zip_path.open("rb") as source:
                    self.wfile.write(source.read())
            elif self.path=="/pick":
                b=b'<!doctype html><title>C11 native chooser test</title><label>Generated audio folder <input id="folder" type="file" webkitdirectory multiple></label><output id="result"></output><script>folder.onchange=()=>result.textContent=JSON.stringify([...folder.files].map(f=>f.webkitRelativePath));</script>'
                self.send_response(200)
                self.send_header("Content-Type","text/html")
                self.send_header("Content-Length",str(len(b)))
                self.end_headers(); self.wfile.write(b)
            else: self.send_error(404)
        def log_message(self,*args): pass
    with http.server.ThreadingHTTPServer(("127.0.0.1",0),Web) as server:
        thread=threading.Thread(target=server.serve_forever,daemon=True); thread.start()
        url=f"http://127.0.0.1:{server.server_port}"
        # A real Chrome download via a fresh profile, with system Gatekeeper intact.
        browser=subprocess.Popen([str(chrome),"--user-data-dir="+str(profile),"--no-first-run",
            "--no-default-browser-check",url+"/"+name],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        try:
            downloaded=downloads/name
            data_ready=until(lambda:downloaded.is_file() and downloaded.stat().st_size==zip_path.stat().st_size,45)
            proof["downloadExact"]=bool(data_ready and hashlib.sha256(downloaded.read_bytes()).digest()==hashlib.sha256(zip_path.read_bytes()).digest())
            proof["downloadRequested"]=("/"+name) in requests
        finally:
            browser.terminate()
            try: browser.wait(timeout=5)
            except subprocess.TimeoutExpired: browser.kill(); browser.wait()
        if proof["downloadExact"]:
            proof["downloadQuarantine"]=command("/usr/bin/xattr","-p","com.apple.quarantine",str(downloaded))
            proof["archiveUtility"]=command("/usr/bin/open","-a","Archive Utility",str(downloaded))
            unpacked=downloads/app_name
            proof["archiveUtilityExtracted"]=until(lambda:(unpacked/"Contents/Info.plist").is_file() and
                (unpacked/"Contents/Resources/review-build.json").is_file(),25)
            if proof["archiveUtilityExtracted"]:
                proof["expandedQuarantine"]=command("/usr/bin/xattr","-p","com.apple.quarantine",str(unpacked))
                proof["downloadedSpctl"]=command("/usr/sbin/spctl","--assess","--type","execute","--verbose=4",str(unpacked),timeout=20)
        proof["gatekeeperEnabled"]=command("/usr/sbin/spctl","--status")
        proof["localUnzippedSpctl"]=command("/usr/sbin/spctl","--assess","--type","execute","--verbose=4",str(baseline_app),timeout=20)
        proof["distributionAssessment"]=command("/usr/bin/syspolicy_check","distribution",str(baseline_app),timeout=20)
        proof["codesign"]=command("/usr/bin/codesign","--verify","--deep","--strict","--verbose=2",str(baseline_app),timeout=20)
        # Only try normal UI scripting if macOS has already granted accessibility.
        if proof["safariAccessibility"].get("code")==0 and proof["safariFileDom"].get("code")==0:
            proof["safariChooserNavigation"]=command("/usr/bin/open","-a","Safari",url+"/pick")
            time.sleep(2)
            proof["safariChooserClick"]=command("/usr/bin/osascript","-e",
                'tell application "System Events" to tell process "Safari" to click first button of first group of first UI element of first scroll area of front window',timeout=8)
            proof["safariChooserSheet"]=command("/usr/bin/osascript","-e",
                'tell application "System Events" to tell process "Safari" to count sheets of front window',timeout=8)
            if proof["safariChooserSheet"].get("stdout") not in (None,"0"):
                target=str(resources/"pilot/SyntheticAudio")
                proof["safariChooseFolder"]=command("/usr/bin/osascript","-e",
                    'tell application "System Events" to tell process "Safari"',
                    '-e','keystroke "g" using {command down, shift down}','-e','delay 0.5',
                    '-e','keystroke '+json.dumps(target),'-e','key code 36','-e','delay 0.5','-e','key code 36','-e','end tell',timeout=8)
                proof["safariActualFolderFiles"]=command("/usr/bin/osascript","-e",
                    'tell application "Safari" to do JavaScript "document.getElementById(\'result\').textContent" in current tab of front window',timeout=8)
        else: proof["safariActualFolderFiles"]={"unavailable":"Ordinary Safari DOM or system UI automation permission unavailable; controls unchanged"}
        server.shutdown()
    print("C11_NATIVE_READINESS",json.dumps(proof),flush=True)
