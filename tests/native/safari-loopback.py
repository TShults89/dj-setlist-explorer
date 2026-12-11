"""Exercise the byte-identical app in native Safari over loopback only."""
from hashlib import sha256
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import subprocess
import sys
from threading import Thread
from time import sleep
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

artifact = Path(sys.argv[1]).read_bytes()
assert sha256(artifact).hexdigest() == sys.argv[2]
xml = '<DJ_PLAYLISTS><COLLECTION Entries="40">' + ''.join(
    f'<TRACK TrackID="{i}" Name="Synthetic Safari {i}" Artist="Fictional Safari" '
    f'Genre="Tech House" AverageBpm="{[126,0,127][i-1] if i<4 else 126}" '
    f'Tonality="{["8A","","2B"][i-1] if i<4 else "8A"}" TotalTime="320"/>'
    for i in range(1, 41)
) + '</COLLECTION></DJ_PLAYLISTS>'


class ExactApp(BaseHTTPRequestHandler):
    def do_GET(self):
        if self.path != "/exact.html":
            self.send_error(404)
            return
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(artifact)))
        self.end_headers()
        self.wfile.write(artifact)


def action(method, path, value=None):
    request = Request("http://127.0.0.1:4444" + path, method=method,
                      data=json.dumps(value).encode() if value is not None else None,
                      headers={"Content-Type": "application/json"})
    try:
        with urlopen(request, timeout=25) as response:
            return json.load(response)["value"]
    except HTTPError as error:
        raise RuntimeError(error.read().decode()) from error


def wait(test, label):
    for _ in range(100):
        try:
            if test():
                return
        except URLError:
            pass
        sleep(.1)
    raise RuntimeError("Timed out: " + label)


with ThreadingHTTPServer(("127.0.0.1", 0), ExactApp) as host:
    thread = Thread(target=host.serve_forever, daemon=True)
    thread.start()
    with subprocess.Popen(["/usr/bin/safaridriver", "-p", "4444"]) as driver:
        session = None
        try:
            wait(lambda: action("GET", "/status").get("ready", True), "driver")
            start = action("POST", "/session", {"capabilities":{"alwaysMatch":{"browserName":"safari"}}})
            session = "/session/" + start["sessionId"]

            def js(script, *args):
                return action("POST", session + "/execute/sync", {"script":script,"args":list(args)})

            action("POST", session + "/url", {"url":f"http://127.0.0.1:{host.server_port}/exact.html"})
            wait(lambda: js("return document.body.dataset.recoveryReady==='true'"), "exact app startup")
            js("""document.querySelector('#xmlImportMode').value='new';
                const input=document.querySelector('#newXmlFile'), transfer=new DataTransfer();
                transfer.items.add(new File([arguments[0]],'synthetic-loopback.xml',{type:'text/xml'}));
                input.files=transfer.files; input.dispatchEvent(new Event('change',{bubbles:true}));""", xml)
            wait(lambda: js("return !importBusy && library.length===40"), "real XML-input handler")
            result=js("""cfg.manualOrder=['1','2','3']; updateAndRender();
                selectionDiagnostics=['Discovery: 1 new recording','Short set: synthetic shortage'];
                renderMusicalInsights();
                const data=setInsightData();
                return {protocol:location.protocol,keys:data.keys,information:data.information.length,
                 selectionWarnings:data.warnings.filter(x=>x.kind==='selection').length,
                 tempoWarnings:data.warnings.filter(x=>x.kind==='tempo').length,unknownEnergy:data.rows[1].energy,
                 order:playlist.map(t=>String(t.id)),summary:document.querySelector('#studioInsightSummary').textContent,
                 status:document.querySelector('#flowCheck').textContent};""")
            assert result["order"] == ["1","2","3"], result
            assert result["keys"]["known"] == 0 and result["keys"]["unknown"] == 2, result
            assert result["information"] == 1 and result["selectionWarnings"] == 1, result
            assert result["tempoWarnings"] == 0 and result["unknownEnergy"] is None, result
            assert "synthetic shortage" in result["status"], result
            print(json.dumps({"browserVersion":start["capabilities"].get("browserVersion"),
                              "htmlSha256":sys.argv[2],"syntheticFileInputEvent":True,"loopbackOnly":True,**result}))
        finally:
            if session:
                action("DELETE", session)
            driver.terminate()
            host.shutdown()
