"""Exercise actual Safari/Chrome OS entrypoints for a quarantined generated package."""
from hashlib import sha256
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
import json
from pathlib import Path
import re
from subprocess import Popen, TimeoutExpired, run
import sys
from tempfile import TemporaryDirectory
from threading import Thread
from time import monotonic,sleep
from urllib.request import urlopen
from zipfile import ZipFile

bundle,node=map(lambda p:Path(p).resolve(),sys.argv[1:])
chrome='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
expected=sha256(bundle.read_bytes()).hexdigest()
def cmd(*args,timeout=20):
    try:
        r=run(args,capture_output=True,text=True,timeout=timeout)
        return {'code':r.returncode,'out':r.stdout.strip(),'err':r.stderr.strip()}
    except TimeoutExpired:return {'timeout':timeout}

def wait(check,limit=45):
    deadline=monotonic()+limit
    while monotonic()<deadline:
        if check():return True
        sleep(.4)
    return False

class Handler(SimpleHTTPRequestHandler):
    def __init__(self,*args,**kwargs):super().__init__(*args,directory=str(bundle.parent),**kwargs)
    def end_headers(self):
        if self.path=='/'+bundle.name:self.send_header('Content-Disposition',f'attachment; filename="{bundle.name}"')
        super().end_headers()

proof={}
with TemporaryDirectory(prefix='c11-owner-native-') as temp,ThreadingHTTPServer(('127.0.0.1',0),Handler) as server:
    root=Path(temp)
    downloads=root/'Downloads'
    downloads.mkdir()
    profile=root/'Downloader'
    (profile/'Default').mkdir(parents=True)
    (profile/'Default'/'Preferences').write_text(json.dumps({'download':{'default_directory':str(downloads),'prompt_for_download':False}}))
    Thread(target=server.serve_forever,daemon=True).start()
    process=Popen([chrome,'--user-data-dir='+str(profile),'--no-first-run','--no-default-browser-check',f'http://127.0.0.1:{server.server_port}/{bundle.name}'])
    try:
        downloaded=downloads/bundle.name
        assert wait(lambda:downloaded.is_file() and sha256(downloaded.read_bytes()).hexdigest()==expected),'Exact native browser download did not complete.'
    finally:
        process.terminate()
        process.wait(timeout=10)
        server.shutdown()
    proof['browserDownloadSha256']=expected
    proof['zipQuarantine']=cmd('/usr/bin/xattr','-p','com.apple.quarantine',str(downloaded))
    proof['gatekeeper']=cmd('/usr/sbin/spctl','--status')
    assert 'enabled' in str(proof['gatekeeper']) and proof['zipQuarantine'].get('code')==0,proof
    proof['expand']=cmd('open','-a','Archive Utility',str(downloaded))
    package=downloads/'C11 Listening Rehearsal'
    install=package/'src/install-macos.cjs'
    assert wait(lambda:install.is_file() and (package/'MANIFEST-SHA256.txt').is_file()),proof
    with ZipFile(downloaded) as archive:
        lines=archive.read('C11 Listening Rehearsal/MANIFEST-SHA256.txt').decode().splitlines()
        for line in lines:
            digest,name=line.split('  ',1)
            assert sha256((package/name).read_bytes()).hexdigest()==digest,name
    proof['verifiedManifestEntries']=len(lines)
    proof['sourceQuarantine']=cmd('/usr/bin/xattr','-p','com.apple.quarantine',str(install))
    assert proof['sourceQuarantine'].get('code')==0,proof
    proof['install']=cmd(str(node),str(install),'--synthetic-rehearsal',timeout=45)
    try:
        assert proof['install'].get('code')==0,proof
        location=Path.home()/'Desktop/C11 Listening Rehearsal.webloc'
        proof['openLocation']=cmd('open','-a','Google Chrome',str(location))
        assert proof['openLocation'].get('code')==0,proof
        sleep(2)
        click='''tell application "System Events" to tell process "Google Chrome"
set elementList to entire contents of front window
repeat with itemRef in elementList
    try
        if role of itemRef is "AXButton" and name of itemRef is "Open evaluation" then
            click itemRef
            return "clicked"
        end if
    end try
end repeat
return "not found"
end tell'''
        proof['nativeButton']=cmd('osascript','-e',click)
        def ready():
            with urlopen('http://127.0.0.1:47631/',timeout=2) as response:
                return 'The local evaluation is open in Chrome.' in response.read().decode()
        proof['visibleEvaluationReady']=wait(ready,25) if proof['nativeButton'].get('out')=='clicked' else False
        if not proof['visibleEvaluationReady']:
            # Preserve the failed ordinary GUI action. Use a normal Chrome
            # browser with automated button input for separate device evidence.
            driver=Path(temp,'button.cjs')
            driver.write_text('''const {chromium}=require(process.argv[2]);(async()=>{
              const b=await chromium.launch({executablePath:process.argv[3]});
              try {const p=await b.newPage();await p.goto('http://127.0.0.1:47631/');
              const result=p.waitForResponse(r=>r.request().method()==='POST');await p.getByRole('button',{name:'Open evaluation'}).click();
              console.log((await result).status());}finally{await b.close();}
            })().catch(e=>{console.error(e.message);process.exitCode=1});''')
            proof['automatedButton']=cmd(str(node),str(driver),str(package/'node_modules/playwright'),chrome,timeout=45)
            proof['automaticInputEvaluationReady']=wait(ready,30)
    finally:
        if proof['install'].get('code')==0:proof['cleanup']=cmd(str(node),str(install),'--remove')
    print('C11_OWNER_NATIVE_ROUTE',json.dumps(proof),flush=True)
