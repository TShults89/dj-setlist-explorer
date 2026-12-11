"""Use Apple's native Safari driver with an isolated, generated collection."""
import hashlib
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request

html = Path(sys.argv[1]).resolve()
with tempfile.TemporaryDirectory(prefix="dj-native-") as scratch:
    xml = Path(scratch, "synthetic-native.xml")
    tracks = "".join(
        f'<TRACK TrackID="{i}" Name="Synthetic Native {i}" Artist="Fictional Native" '
        f'Genre="Tech House" AverageBpm="{124+i%5}" Tonality="8A" TotalTime="300"/>'
        for i in range(1, 61)
    )
    xml.write_text(f'<DJ_PLAYLISTS><COLLECTION Entries="60">{tracks}</COLLECTION></DJ_PLAYLISTS>')
    with subprocess.Popen(["/usr/bin/safaridriver", "-p", "4444"]) as driver:
        session = None

        def command(method, endpoint, value=None):
            request = urllib.request.Request(
                "http://127.0.0.1:4444" + endpoint,
                data=json.dumps(value).encode() if value is not None else None,
                headers={"Content-Type": "application/json"}, method=method,
            )
            try:
                with urllib.request.urlopen(request, timeout=25) as response:
                    return json.load(response)["value"]
            except urllib.error.HTTPError as error:
                raise RuntimeError(error.read().decode()) from error

        def wait_for(check):
            for _ in range(100):
                if check():
                    return
                time.sleep(0.1)
            raise RuntimeError("Timed out waiting for native browser state")

        try:
            def listening():
                try:
                    return command("GET", "/status").get("ready", True)
                except urllib.error.URLError:
                    return False

            wait_for(listening)
            start = command("POST", "/session", {"capabilities": {"alwaysMatch": {"browserName": "safari"}}})
            session = "/session/" + start["sessionId"]

            def js(script, *args, asynchronous=False):
                endpoint = "/execute/async" if asynchronous else "/execute/sync"
                return command("POST", session + endpoint, {"script": script, "args": list(args)})

            def describe():
                return js("""return {url:document.URL,title:document.title,
                 ready:document.readyState,sessionReady:document.body?.dataset.sessionReady||null,
                 recoveryReady:document.body?.dataset.recoveryReady||null,boot:typeof startApplication,
                 secure:isSecureContext,cryptoSubtle:!!globalThis.crypto?.subtle,
                 error:document.querySelector('#libraryImportMessage')?.textContent||null,
                 detail:document.querySelector('#autoSaveDetail')?.textContent||null,
                 captured:globalThis.nativeProbeErrors||[]};""")
            def navigate(target):
                command("POST", session + "/url", {"url": target.as_uri()})

            def visit():
                navigate(html)
                try:
                    wait_for(lambda: js("return document.body.dataset.recoveryReady==='true'"))
                except RuntimeError:
                    exact_state=describe()
                    print(json.dumps({"exactFileStartup":exact_state,"htmlSha256":hashlib.sha256(html.read_bytes()).hexdigest()}),flush=True)
                    control=Path(scratch,"control.html")
                    control.write_text("<!doctype html><title>Local Safari probe</title><body>Local Safari probe<script>document.body.dataset.sessionReady='true'</script>")
                    navigate(control)
                    print(json.dumps({"controlFileStartup":describe()}),flush=True)
                    diagnostic=Path(scratch,"diagnostic.html")
                    instrument="<script>globalThis.nativeProbeErrors=[];addEventListener('error',e=>nativeProbeErrors.push(String(e.error?.stack||e.message)));addEventListener('unhandledrejection',e=>nativeProbeErrors.push(String(e.reason?.stack||e.reason)));</script>"
                    contents=html.read_text()
                    assert '<head>' in contents
                    diagnostic.write_text(contents.replace('<head>','<head>'+instrument,1))
                    navigate(diagnostic)
                    time.sleep(1)
                    print(json.dumps({"diagnosticCopyState":describe(),"diagnosticOnly":True}),flush=True)
                    raise

            visit()
            print(json.dumps({"browser": start["capabilities"], "htmlSha256": hashlib.sha256(html.read_bytes()).hexdigest(),
                              "origin": js("return location.protocol")}), flush=True)
            js("document.querySelector('[data-home-task=homeImportDialog]').click();")
            element = command("POST", session + "/element", {"using": "css selector", "value": "#newXmlFile"})
            element_id = element["element-6066-11e4-a52e-4f735466cecf"]
            command("POST", session + "/element/" + element_id + "/value", {"text": str(xml)})
            wait_for(lambda: js("return !importBusy && library.length===60"))
            original = js("return JSON.stringify(payloadFromSession());")
            insight = js("""const data=setInsightData();
             const a={...playlist[0],bpm:0,key:''},b=playlist[1];
             return {knownPairs:data.keys.known, count:playlist.length,
              missingTempo:tempoDelta(a,b)===null, missingKey:keyTransition(a,b).state,
              energyUnknown:observedEnergy(a)===null};""")
            assert insight["count"] > 1 and insight["knownPairs"] == insight["count"] - 1, insight
            assert insight["missingTempo"] and insight["missingKey"] == "unknown" and insight["energyUnknown"], insight
            saved = js("const done=arguments.at(-1);flushAutoSave(true).then(done,()=>done(false));", asynchronous=True)
            if not saved:
                print(json.dumps({"check": "native file-origin persistence", "result": "storage unavailable",
                                  "status": js("return autoStatusCurrent;"), "import": True, "insight": insight}), flush=True)
                raise RuntimeError("Native file-origin save unavailable")
            visit()
            assert js("return library.length") == 0
            js("document.querySelector('#resumeLastSession').click();")
            wait_for(lambda: js("return !autoRecovering && !autoSaving && library.length===60"))
            restored = js("return JSON.stringify(payloadFromSession());")
            assert restored == original, "Native Safari reopened payload differs"
            print(json.dumps({"check": "native Safari file-origin", "import": True, "recoveryExact": True,
                              "sessionSha256": hashlib.sha256(restored.encode()).hexdigest(), "insight": insight}))
        finally:
            if session:
                command("DELETE", session)
            driver.terminate()
