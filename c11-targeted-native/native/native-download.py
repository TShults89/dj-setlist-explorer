"""Exercise the exact package browser-download and existing trusted runtime on macOS."""
from hashlib import sha256
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from json import dumps, loads
from pathlib import Path
from subprocess import Popen, run
from sys import argv
from tempfile import TemporaryDirectory
from threading import Thread
from time import monotonic, sleep
from zipfile import ZipFile

package, node = map(lambda arg: Path(arg).resolve(),argv[1:])
chrome = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
expected = sha256(package.read_bytes()).hexdigest()

class Download(SimpleHTTPRequestHandler):
    def __init__(self,*args,**kwargs):
        super().__init__(*args,directory=str(package.parent),**kwargs)
    def end_headers(self):
        if self.path == "/"+package.name:
            self.send_header("Content-Disposition",f'attachment; filename="{package.name}"')
        super().end_headers()

def command(*args,timeout=30):
    p=run(args,capture_output=True,text=True,timeout=timeout)
    return {"code":p.returncode,"stdout":p.stdout.strip(),"stderr":p.stderr.strip()}

def wait(condition,seconds=45):
    end=monotonic()+seconds
    while monotonic()<end:
        if condition():
            return
        sleep(.4)
    raise TimeoutError("Native download or expansion did not complete")

with TemporaryDirectory(prefix="c11-native-chrome-download-") as temp, ThreadingHTTPServer(("127.0.0.1",0),Download) as server:
    root=Path(temp)
    destination=root/"Downloads"
    destination.mkdir()
    profile=root/"Chrome"
    default=profile/"Default"
    default.mkdir(parents=True)
    (default/"Preferences").write_text(dumps({"download":{"default_directory":str(destination),"prompt_for_download":False}}))
    worker=Thread(target=server.serve_forever,daemon=True)
    worker.start()
    browser=Popen([chrome,"--user-data-dir="+str(profile),"--no-first-run","--no-default-browser-check",
                   f"http://127.0.0.1:{server.server_port}/{package.name}"])
    try:
        downloaded=destination/package.name
        wait(lambda:downloaded.exists() and sha256(downloaded.read_bytes()).hexdigest()==expected)
    finally:
        browser.terminate()
        browser.wait(timeout=10)
        server.shutdown()
    quarantine=command("/usr/bin/xattr","-p","com.apple.quarantine",str(downloaded))
    gatekeeper=command("/usr/sbin/spctl","--status")
    assert quarantine["code"]==0 and "Chrome" in quarantine["stdout"],quarantine
    assert gatekeeper["code"]==0 and "enabled" in (gatekeeper["stdout"]+gatekeeper["stderr"]),gatekeeper
    assert command("/usr/bin/open","-a","Archive Utility",str(downloaded))["code"]==0
    package_dir=destination/"C11 Browser Reviewer"
    script=package_dir/"src/launch-browser-review.cjs"
    wait(lambda:script.is_file() and (package_dir/"MANIFEST-SHA256.txt").is_file())
    with ZipFile(downloaded) as archive:
        manifest=archive.read("C11 Browser Reviewer/MANIFEST-SHA256.txt").decode().splitlines()
        for line in manifest:
            expected_file,name=line.split("  ",1)
            assert sha256((package_dir/name).read_bytes()).hexdigest()==expected_file,name
    extracted=command("/usr/bin/xattr","-p","com.apple.quarantine",str(script))
    assert extracted["code"]==0,extracted
    probe=command(str(node),str(script),"--self-test",timeout=100)
    assert probe["code"]==0,probe
    result=loads(probe["stdout"].splitlines()[-1])
    assert result["preparedGeneratedDevelopment"] and result["realDecodedPlayback"] and result["responseRecovered"],result
    print("C11_BROWSER_ROUTE",dumps({"downloadSha256":expected,"verifiedMembers":len(manifest),"archiveQuarantined":True,
        "extractedSourceQuarantined":True,"gatekeeperEnabled":True,"result":result}),flush=True)
