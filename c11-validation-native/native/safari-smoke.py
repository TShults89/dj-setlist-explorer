#!/usr/bin/env python3
"""Real Safari WebDriver with synthetic File objects for picker injection."""
from base64 import b64encode
from hashlib import sha256
from json import dumps, loads
from pathlib import Path
from subprocess import Popen
from time import monotonic, sleep
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

root = Path(__file__).resolve().parents[1]
html = root / "dist/C11_Local_Listening_Review.html"
fixture = root / "tests/pilot"
port = 49271
element_key = "element-6066-11e4-a52e-4f735466cecf"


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


with Popen(["/usr/bin/safaridriver", "--port", str(port)]) as driver:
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

        command(session + "/url", {"url": url})
        wait(lambda: js("return document.getElementById('status').textContent.includes('Ready')"))
        xml = (fixture / "Synthetic Collection.xml").read_text()
        js("""const make=(data,name)=>new File([data], name, {type:'text/xml'});
          const transfer=new DataTransfer(); transfer.items.add(make(arguments[0],'Synthetic Collection.xml'));
          document.querySelector('#xml').files=transfer.files;
          document.querySelector('#xml').dispatchEvent(new Event('change'));
          window.c11TestFiles=new DataTransfer();
          return true;""", [xml])
        audio = sorted((fixture / "SyntheticAudio").rglob("*.wav"))
        for index in range(0, len(audio), 6):
            batch = [[f.name, f.relative_to(fixture).as_posix(), b64encode(f.read_bytes()).decode()]
                     for f in audio[index:index+6]]
            js("""for (const [name,path,b64] of arguments[0]) {
              const bytes=Uint8Array.from(atob(b64), c=>c.charCodeAt(0));
              const file=new File([bytes],name,{type:'audio/wav'});
              Object.defineProperty(file,'webkitRelativePath',{value:path});
              window.c11TestFiles.items.add(file);
            } return true;""", [batch])
        js("""document.querySelector('#folder').files=window.c11TestFiles.files;
          document.querySelector('#folder').dispatchEvent(new Event('change'));return true;""")
        wait(lambda: js("return document.querySelector('#begin').disabled===false"))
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
                     "fileOrigin":True,"simulatedPicker":True,"realDecodedPlayback":True,"savedResponseRecovered":True}))
    finally:
        try:
            if session:
                command(session,method="DELETE")
        finally:
            driver.terminate()
