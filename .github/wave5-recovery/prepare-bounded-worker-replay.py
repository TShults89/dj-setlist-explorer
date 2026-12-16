"""Instrument an exact checkout replay without editing the parser or worker code."""
import sys
from pathlib import Path

source, target = map(Path, sys.argv[1:])
text = source.read_text()

def replace_once(old, new):
    global text
    if text.count(old) != 1:
        raise ValueError(f"Replay source does not contain exactly one {old!r}")
    text = text.replace(old, new)

replace_once(
    "await page.waitForFunction(({id,kind})=>workerReplay.messages.some(m=>m.id===id&&(m.kind===kind||m.kind==='rejected')),{id,kind});",
    """try {
  await page.waitForFunction(({id,kind})=>workerReplay.messages.some(m=>m.id===id&&(m.kind===kind||m.kind==='rejected')),{id,kind},{timeout:15000});
 } catch (error) {
  const recent=await page.evaluate(()=>workerReplay.messages.slice(-8));
  throw Error(JSON.stringify({id,missing:kind,recent}),{cause:error});
 }""",
)
replace_once(
    "const phase=label=>page.evaluate(label=>workerReplay.phases.push({label,at:performance.now()}),label);",
    """const phase=label=>{
 console.error(label);
 return page.evaluate(label=>workerReplay.phases.push({label,at:performance.now()}),label);
};""",
)
replace_once(
    "copyTime=await page.evaluate(id=>new Promise(resolve=>{",
    "copyTime=await page.evaluate(id=>new Promise((resolve,reject)=>{",
)
replace_once(
    "workerReplay.transfers.set(id,done=>{workerReplay.transfers.delete(id);resolve(done-started);});",
    """const timer=setTimeout(()=>{
      workerReplay.transfers.delete(id);
      reject(Error(JSON.stringify({id,missing:'transferred',recent:workerReplay.messages.slice(-8)})));
     },15000);
     workerReplay.transfers.set(id,done=>{clearTimeout(timer);workerReplay.transfers.delete(id);resolve(done-started);});""",
)
target.write_text(text)
