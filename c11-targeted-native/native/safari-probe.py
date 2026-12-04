#!/usr/bin/env python3
"""Real Safari WebDriver with synthetic File objects for picker injection."""
from base64 import b64encode
from hashlib import sha256
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from json import dumps, loads
from pathlib import Path
from subprocess import Popen
from sys import argv
from threading import Thread
from time import monotonic, sleep
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

root = Path(argv[1]).resolve()
html = root / "dist/C11_Local_Listening_Review.html"
fixture = root / "tests/pilot"
port = 49271
element_key = "element-6066-11e4-a52e-4f735466cecf"
artifact = html.read_bytes()
requests = []


class ExactDocument(BaseHTTPRequestHandler):
    def do_GET(self):
        requests.append(self.path)
        if self.path != "/C11_Local_Listening_Review.html":
            self.send_error(404)
            return
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(artifact)))
        self.end_headers()
        self.wfile.write(artifact)

    def log_message(self, *_args):
        pass



def command(route, body=None, method=None):
    data = dumps(body).encode() if body is not None else None
    request = Request(f"http://127.0.0.1:{port}{route}", data=data, method=method,
                      headers={"Content-Type": "application/json"})
    try:
        with urlopen(request, timeout=20) as response:
            output = loads(response.read())["value"]
    except HTTPError as error:
        raise RuntimeError(f"Safari WebDriver {route}: {error.read().decode()}") from error
    return output


def wait(check, timeout=25):
    end = monotonic() + timeout
    while monotonic() < end:
        if check():
            return
        sleep(.2)
    raise TimeoutError("Safari smoke did not reach its prescribed state")


with ThreadingHTTPServer(("127.0.0.1", 0), ExactDocument) as server, \
        Popen(["/usr/bin/safaridriver", "--port", str(port)]) as driver:
    worker = Thread(target=server.serve_forever, daemon=True)
    worker.start()
    session = None
    try:
        for _ in range(30):
            try:
                command("/status")
                break
            except URLError:
                sleep(.2)
        result = command("/session", {"capabilities": {"alwaysMatch": {"browserName": "safari"}}})
        session = "/session/" + result["sessionId"]
        capabilities = result["capabilities"]
        url = html.as_uri()

        def js(script, args=None):
            return command(session + "/execute/sync", {"script": script, "args": args or []})

        def click(selector):
            element = command(session + "/element", {"using": "css selector", "value": selector})[element_key]
            command(session + "/element/" + element + "/click", {})

        native_file = True
        file_origin_diagnostic = None
        try:
            command(session + "/url", {"url": url})
            wait(lambda: js("return document.getElementById('status')?.textContent.includes('Ready')===true"), 8)
        except (TimeoutError, RuntimeError) as error:
            native_file = False
            file_origin_diagnostic = {"error": str(error),
                                      "browserLocation": js("return location.href"),
                                      "documentTitle": js("return document.title")}
            url = f"http://127.0.0.1:{server.server_port}/C11_Local_Listening_Review.html"
            command(session + "/url", {"url": url})
            wait(lambda: js("return document.getElementById('status')?.textContent.includes('Ready')===true"))

        csp = js("return document.querySelector('meta[http-equiv=Content-Security-Policy]').content")
        if "connect-src 'none'" not in csp or js("return location.href") != url:
            raise AssertionError("Native Safari is not running the isolated exact utility document")
        js("""window.c11NativePrivacy=false;
          document.addEventListener('securitypolicyviolation',event=>{
            if(event.effectiveDirective==='connect-src')window.c11NativePrivacy=true;
          });
          fetch('/forbidden-privacy-diagnostic').catch(()=>{});return true;""")
        wait(lambda: js("return window.c11NativePrivacy===true"))
        if "/forbidden-privacy-diagnostic" in requests:
            raise AssertionError("Blocked Safari probe reached the local server")
        print(dumps({"nativeLoad":"passed","version":capabilities.get("browserVersion"),
                     "fileOrigin":native_file,"fileOriginDiagnostic":file_origin_diagnostic,
                     "utilitySha256":sha256(artifact).hexdigest(),"cspBlockedProbe":True}),flush=True)
        chooser = {}
        for selector, source_path in [("#xml", fixture / "Synthetic Collection.xml"),
                                      ("#folder", fixture / "SyntheticAudio")]:
            item = command(session + "/element", {"using": "css selector", "value": selector})[element_key]
            try:
                command(session + "/element/" + item + "/value",
                        {"text": str(source_path), "value": [str(source_path)]})
                files = js("return Array.from(document.querySelector(arguments[0]).files,"
                           "file=>({name:file.name,relative:file.webkitRelativePath}));", [selector])
                chooser[selector] = {"count": len(files), "relativePathCount": sum(bool(x["relative"]) for x in files)}
            except RuntimeError as error:
                chooser[selector] = {"webdriverError": str(error)}
        print(dumps({"nativeAutomationInputProbe":chooser,"fileOrigin":native_file,
                     "systemPickerExercised":False}),flush=True)
        xml = (fixture / "Synthetic Collection.xml").read_text()
        js("""const input=document.querySelector('#xml');
          const file=new File([arguments[0]], 'Synthetic Collection.xml', {type:'text/xml'});
          Object.defineProperty(input,'files',{value:[file]});
          input.dispatchEvent(new Event('change'));
          window.c11ExactSyntheticFiles=[];
          return true;""", [xml])
        audio = sorted((fixture / "SyntheticAudio").rglob("*.wav"))
        for index in range(0, len(audio), 2):
            batch = [[f.name, f.relative_to(fixture).as_posix(), b64encode(f.read_bytes()).decode()]
                     for f in audio[index:index+2]]
            js("""for (const [name,path,b64] of arguments[0]) {
              const bytes=Uint8Array.from(atob(b64), c=>c.charCodeAt(0));
              const file=new File([bytes],name,{type:'audio/wav'});
              Object.defineProperty(file,'webkitRelativePath',{value:path});
              window.c11ExactSyntheticFiles.push(file);
            } return true;""", [batch])
        js("""const input=document.querySelector('#folder');
          Object.defineProperty(input,'files',{value:window.c11ExactSyntheticFiles});
          input.dispatchEvent(new Event('change'));return true;""")
        try:
            wait(lambda: js("return document.querySelector('#begin').disabled===false"))
        except TimeoutError as error:
            state = js("""return {status:document.getElementById('status')?.textContent,
              guidance:document.querySelector('#suggestion')?.textContent,
              xml:document.querySelector('#xml').files.length,
              audio:document.querySelector('#folder').files.length,
              first:document.querySelector('#folder').files[0]?.webkitRelativePath};""")
            raise RuntimeError(f"Native simulated collection setup was incomplete: {state}") from error
        click("#pilot")
        click("#begin")
        wait(lambda: js("return !!document.querySelector('#labelForm')"), 45)
        js("""const button=document.createElement('button');button.id='webdriver-play';button.textContent='Play pilot clip';
          button.onclick=()=>{document.querySelector('#excerpt').muted=true;document.querySelector('#excerpt').play();};
          document.querySelector('#play').prepend(button);return true;""")
        click("#webdriver-play")
        wait(lambda: js("return labelStore(session).heard[nextUnanswered()]===true"))
        click('input[name=energy][value="6"]')
        wait(lambda: js("return session.development.labels[nextUnanswered()]?.energy===6"))
        command(session + "/refresh", {})
        wait(lambda: js("return document.querySelector('input[name=energy][value=\"6\"]')?.checked===true"))
        print(dumps({"nativeBrowser":capabilities.get("browserName"),"browserVersion":capabilities.get("browserVersion"),
                     "platform":capabilities.get("platformName"),"utilitySha256":sha256(html.read_bytes()).hexdigest(),
                     "fileOrigin":native_file,"fileOriginDiagnostic":file_origin_diagnostic,
                     "loopbackExactDocumentFallback":not native_file,"simulatedPicker":True,
                     "realDecodedPlayback":True,"savedResponseRecovered":True,
                     "cspBlockedSameOriginProbe":True}))
    finally:
        try:
            if session:
                command(session,method="DELETE")
        finally:
            driver.terminate()
            server.shutdown()
