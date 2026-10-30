import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { makeCatalog } from './synthetic.mjs';
export const source = readFileSync(new URL('../../src/alpha.html', import.meta.url), 'utf8');
export const appScript = source.match(/<script id="appLogic">([\s\S]*)<\/script>/)[1];
function section(start, end) {
  const a = appScript.indexOf(start), b = appScript.indexOf(end, a);
  if (a < 0 || b <= a) throw new Error(`Missing alpha harness boundary: ${start}`);
  return appScript.slice(a, b);
}
// Execute existing function bodies without startup event wiring; not a DOM simulation.
const executable = section("'use strict';", "for(const id of ['dur','energy','start','peak','interval'])")
  + section('let refreshBusy=false;', "for(const id of ['refreshAll','refreshOrder'])document")
  + section('function csv(){', "document.querySelector('#copy').addEventListener")
  + section('let libraryInfo=', "document.getElementById('newXmlFile').addEventListener");
export function makeAlpha(tracks = makeCatalog()) {
  const storage = new Map(), elements = new Map(), timers = [];
  const element = id => {
    if (!elements.has(id)) elements.set(id, { hidden: true, value: '', textContent: '', innerHTML: '', disabled: false, style: {}, dataset: {}, classList: { add() {}, remove() {} }, scrollIntoView() {} });
    return elements.get(id);
  };
  const context = vm.createContext({
    console, setTimeout: fn => timers.push(fn),
    window: { setTimeout: fn => timers.push(fn) }, confirm: () => true,
    localStorage: { setItem: (k, v) => storage.set(k, v), getItem: k => storage.get(k) ?? null },
    document: { body: { style: {} }, getElementById: element, querySelector: element },
  });
  const run = code => vm.runInContext(code, context, { timeout: 30_000 });
  vm.runInContext(executable, context);
  context.testLibrary = structuredClone(tracks);
  run('library=testLibrary;rebuildArtistIndexes();');
  // Tests that call commands explicitly replace rendering with headless selection.
  function headlessRender() {
    run(`render=()=>{const edited=manualTracks();playlist=edited&&edited.length?edited:generate();};
      renderArtists=()=>{};renderSwapState=()=>{};renderManualState=()=>{};renderMoveAssist=()=>{};
      updateDiscoveryInfo=()=>{};`);
  }
  return { run, context, storage, elements, headlessRender, flushTimers() { while (timers.length) timers.shift()(); } };
}
