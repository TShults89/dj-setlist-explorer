import vm from 'node:vm';
import { webcrypto } from 'node:crypto';
import { assembleSource, readSourceParts, sourceManifest } from '../../scripts/assemble-source.mjs';
import { makeCatalog } from './synthetic.mjs';
export const source = assembleSource();
export const appScript = source.match(/<script id="appLogic">([\s\S]*)<\/script>/)[1];
// Select responsibility files directly; no event wiring or startup in this VM.
// Real browser integration remains mandatory for DOM/storage/event behavior.
const parts = readSourceParts();
const executable = parts.scripts.filter((_, i) => ![
  'ui/generation-events.js', 'ui/refresh-events.js', 'ui/editor-events.js',
  'ui/startup.js', 'ui/library-events.js',
].includes(sourceManifest.scripts[i])).join('');
export function makeAlpha(tracks = makeCatalog()) {
  const storage = new Map(), elements = new Map(), timers = [];
  const element = id => {
    if (!elements.has(id)) elements.set(id, { hidden: true, value: '', textContent: '', innerHTML: '', disabled: false, style: {}, dataset: {}, classList: { add() {}, remove() {} }, scrollIntoView() {} });
    return elements.get(id);
  };
  const context = vm.createContext({
    console, TextEncoder, crypto:webcrypto, setTimeout: fn => timers.push(fn),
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
    run(`render=()=>{const edited=manualTracks();playlist=edited&&edited.length?edited:(autoSnapshot&&autoSnapshotFingerprint===selectionFingerprint()?autoSnapshot.map(id=>library.find(t=>String(t.id)===id)):generate());};
      renderArtists=()=>{};renderSwapState=()=>{};renderManualState=()=>{};renderMoveAssist=()=>{};
      updateDiscoveryInfo=()=>{};`);
  }
  return { run, context, storage, elements, headlessRender, flushTimers() { while (timers.length) timers.shift()(); } };
}
