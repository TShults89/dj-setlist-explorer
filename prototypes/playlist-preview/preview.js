/* P01 prototype, isolated from production collections, projects and browser storage. */
const LIMITS = Object.freeze({bytes: 24 * 1024 * 1024, tracks: 100000, nodes: 4096, depth: 24, occurrences: 100000});
const utf8 = new TextEncoder();
function immutable(value) {
 if (value && typeof value === 'object') { Object.values(value).forEach(immutable); Object.freeze(value); }
 return value;
}
async function digest(bytes) {
 if (!globalThis.crypto?.subtle) throw Error('This local browser context cannot verify SHA-256.');
 return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), byte => byte.toString(16).padStart(2, '0')).join('');
}
function expect(condition, reason) {
 if (!condition) throw Error(reason);
}
function attribute(node, name) {
 const value = node.getAttribute(name);
 expect(value !== null && value.length && value.length <= 8192, 'Missing or oversized ' + name);
 return value;
}
function exactCount(node, key, length) {
 expect(/^[0-9]+$/.test(attribute(node, key)) && Number(node.getAttribute(key)) === length, key + ' does not match the number of direct children.');
}
function localLocation(raw) {
 if (!raw || !/^file:\/\/(?:localhost)?\//i.test(raw) || /[?#\\]|%(?![\da-f]{2})|%(?:00|0a|0d|2f|5c)/i.test(raw)) return false;
 try {
  const path = decodeURIComponent(raw.replace(/^file:\/\/(?:localhost)?/i, ''));
  return !/[\x00-\x1f]/.test(path) && !path.split('/').some(part => part === '..' || part === '.');
 } catch { return false; }
}
async function parsePlaylistSnapshot(bytes) {
 expect(bytes.byteLength <= LIMITS.bytes, 'XML exceeds the 24 MiB prototype limit.');
 const text = new TextDecoder('utf-8', {fatal: true}).decode(bytes);
 expect(!/<!\s*(?:DOCTYPE|ENTITY)\b/i.test(text), 'XML declarations for DTDs or entities are not supported.');
 const document = new DOMParser().parseFromString(text, 'application/xml');
 const root = document.documentElement;
 expect(!document.querySelector('parsererror') && !document.doctype && root?.nodeName === 'DJ_PLAYLISTS' && root.getAttribute('Version') === '1.0.0', 'Expected well-formed DJ_PLAYLISTS XML version 1.0.0.');
 const groups = Array.from(root.children);
 expect(groups.every(node => ['PRODUCT', 'COLLECTION', 'PLAYLISTS'].includes(node.nodeName)) &&
  ['COLLECTION', 'PLAYLISTS'].every(name => groups.filter(node => node.nodeName === name).length === 1) &&
  groups.filter(node => node.nodeName === 'PRODUCT').length <= 1, 'Expected one collection and one playlist tree.');
 const collection = groups.find(node => node.nodeName === 'COLLECTION');
 const playlistTree = groups.find(node => node.nodeName === 'PLAYLISTS');
 expect(collection.children.length <= LIMITS.tracks, 'Too many collection tracks.');
 expect(playlistTree.children.length === 1, 'Expected one root playlist folder.');
 exactCount(collection, 'Entries', collection.children.length);
 const tracks = new Map(), locations = new Map();
 for (const track of collection.children) {
  expect(track.nodeName === 'TRACK', 'Expected a COLLECTION TRACK.');
  const id = attribute(track, 'TrackID');
  expect(!tracks.has(id), 'Duplicate collection TrackID.');
  const location = track.getAttribute('Location');
  const entry = {id, title: track.getAttribute('Name') || 'Untitled track', artist: track.getAttribute('Artist') || '', location: localLocation(location) ? location : null};
  tracks.set(id, entry);
  if (entry.location) {
   const peers = locations.get(entry.location) || [];
   peers.push(entry); locations.set(entry.location, peers);
  }
 }
 const sourceSha256 = await digest(bytes);
 const playlists = [];
 let nodeCount = 0, occurrenceCount = 0;
 function readNode(node, ordinals, ancestors) {
  expect(node.nodeName === 'NODE' && ordinals.length <= LIMITS.depth && ++nodeCount <= LIMITS.nodes, 'Invalid playlist node or prototype structure limit exceeded.');
  const path = [...ancestors, attribute(node, 'Name')], type = attribute(node, 'Type');
  if (type === '0') {
   exactCount(node, 'Count', node.children.length);
   Array.from(node.children).forEach((child, i) => readNode(child, [...ordinals, i], path));
   return;
  }
  expect(type === '1', 'Unsupported playlist node Type.');
  const mode = attribute(node, 'KeyType');
  expect(mode === '0' || mode === '1', 'Unsupported playlist KeyType.');
  exactCount(node, 'Entries', node.children.length);
  occurrenceCount += node.children.length;
  expect(occurrenceCount <= LIMITS.occurrences, 'Too many playlist occurrences.');
  const id = sourceSha256 + ':' + ordinals.join('.');
  const entries = Array.from(node.children, (entry, i) => {
   expect(entry.nodeName === 'TRACK' && !entry.children.length, 'Expected a leaf TRACK occurrence.');
   const rawKey = attribute(entry, 'Key');
   const peers = mode === '0' ? (tracks.has(rawKey) ? [tracks.get(rawKey)] : []) : (locations.get(rawKey) || []);
   return {occurrenceId: id + ':' + i, rawKey, state: peers.length === 1 ? 'resolved' : peers.length ? 'ambiguous' : 'missing',
    track: peers.length === 1 ? peers[0] : null};
  });
  playlists.push({id, path, mode, entries});
 }
 const folder = playlistTree.firstElementChild;
 expect(folder.getAttribute('Type') === '0', 'The root playlist node must be a folder.');
 readNode(folder, [0], []);
 return immutable({sourceSha256, playlists, trackCount: tracks.size});
}
function openRevision(original) {
 let current = Object.freeze([...original.entries]), history = [];
 return Object.freeze({
  entries: () => current,
  canUndo: () => history.length > 0,
  move(from, to) {
   expect(Number.isInteger(from) && Number.isInteger(to) && from >= 0 && to >= 0 && from < current.length && to < current.length, 'Invalid revision positions.');
   if (from === to) return;
   expect(history.length < 40, 'The prototype revision has reached its 40-step Undo limit.');
   const next = [...current];
   next.splice(to, 0, ...next.splice(from, 1)); history.push(current); current = Object.freeze(next);
  },
  remove(index) {
   expect(Number.isInteger(index) && index >= 0 && index < current.length, 'Invalid revision position.');
   expect(history.length < 40, 'The prototype revision has reached its 40-step Undo limit.');
   history.push(current); current = Object.freeze(current.filter((_, position) => position !== index));
  },
  undo() { if (history.length) current = history.pop(); },
  async checksum() {
   return digest(utf8.encode(JSON.stringify(['P01-revision-v1', original.id, current.map(row => [row.occurrenceId, row.rawKey, row.state])])));
  }
 });
}

const byId = id => document.getElementById(id);
const message = value => { byId('status').textContent = value; };
let snapshot = null, original = null, revision = null, request = 0, paintSequence = 0, pageIndex = 0;
const pageSize = 100;
async function paint() {
 const sequence = ++paintSequence;
 const edit = revision, rows = edit?.entries() || [];
 byId('sourceDigest').textContent = snapshot?.sourceSha256 || '—';
 byId('revisionDigest').textContent = '—';
 byId('playlist').disabled = !snapshot?.playlists.length;
 byId('undo').disabled = !edit?.canUndo();
 byId('reset').disabled = !edit;
 const local = byId('showBindings').checked;
 const visibleLength = Math.max(rows.length, original?.entries.length || 0);
 pageIndex = Math.min(pageIndex, Math.max(0, Math.ceil(visibleLength / pageSize) - 1));
 const offset = pageIndex * pageSize;
 byId('pageInfo').textContent = visibleLength ? `Page ${pageIndex + 1} of ${Math.ceil(visibleLength / pageSize)} · Original ${original.entries.length} · Revision ${rows.length}` : 'No occurrences';
 byId('previous').disabled = !pageIndex;
 byId('next').disabled = offset + pageSize >= visibleLength;
 const fill = (id, entries, editing) => {
  const fragment = document.createDocumentFragment();
  entries.slice(offset, offset + pageSize).forEach((row, index) => {
   const position = offset + index;
   const tr = document.createElement('tr');
   tr.dataset.occurrenceId = row.occurrenceId;
   const key = original.mode === '1' && !local ? 'Local reference hidden' : row.rawKey;
   for (const value of [position + 1, key, row.state, row.track ? [row.track.title, row.track.artist].filter(Boolean).join(' · ') : '—']) {
    const td = document.createElement('td'); td.textContent = value; tr.append(td);
   }
   if (editing) {
    const controls = document.createElement('td');
    for (const [action, label, disabled] of [['up', 'Move up', position === 0], ['down', 'Move down', position === rows.length - 1], ['remove', 'Remove', false]]) {
     const button = document.createElement('button'); button.type = 'button'; button.textContent = label; button.disabled = disabled;
     button.dataset.action = action; button.dataset.index = String(position);
     button.setAttribute('aria-label', label + ' revision row ' + (position + 1)); controls.append(button);
    }
    if (local && row.track?.location) {
     const location = document.createElement('small'); location.textContent = row.track.location; controls.append(location);
    }
    tr.append(controls);
   }
   fragment.append(tr);
  });
  byId(id).replaceChildren(fragment);
 };
 fill('originalRows', original?.entries || [], false);
 fill('revisionRows', rows, true);
 if (edit) {
  const hash = await edit.checksum();
  if (sequence === paintSequence) byId('revisionDigest').textContent = hash;
 }
}
function choose(index) {
 original = snapshot?.playlists[index] || null;
 revision = original && openRevision(original);
 pageIndex = 0;
 if (original) message(original.path.join(' / ') + ' loaded. Original remains immutable.');
 return paint();
}
byId('source').addEventListener('change', async event => {
 const [file] = event.target.files;
 event.target.value = '';
 if (!file) return;
 const selected = ++request;
 message('Checking XML before display…');
 try {
  expect(file.size <= LIMITS.bytes, 'XML exceeds the 24 MiB prototype limit.');
  const candidate = await parsePlaylistSnapshot(await file.arrayBuffer());
  if (selected !== request) return;
  const options = candidate.playlists.map((value, index) => new Option(value.path.join(' / '), String(index)));
  snapshot = candidate;
  byId('showBindings').checked = false;
  byId('playlist').replaceChildren(...options);
  await choose(0);
  if (!options.length) message('Valid snapshot. No leaf playlists found.');
 } catch (error) { if (selected === request) message('XML not opened. ' + error.message); }
});
byId('clear').addEventListener('click', () => {
 request++; snapshot = original = revision = null; byId('showBindings').checked = false;
 byId('playlist').replaceChildren(); pageIndex = 0; message('Local snapshots cleared.'); void paint();
});
byId('playlist').addEventListener('change', event => { void choose(Number(event.target.value)); });
byId('showBindings').addEventListener('change', () => { void paint(); });
byId('previous').addEventListener('click', () => { pageIndex--; void paint(); });
byId('next').addEventListener('click', () => { pageIndex++; void paint(); });
byId('reset').addEventListener('click', () => { revision = openRevision(original); message('Revision reset to the immutable Original.'); void paint(); });
byId('undo').addEventListener('click', () => { revision.undo(); message('Revision edit undone.'); void paint(); });
byId('revisionRows').addEventListener('click', event => {
 const button = event.target.closest('button[data-action]');
 if (!button || !revision) return;
 const index = Number(button.dataset.index), action = button.dataset.action;
 try {
  if (action === 'remove') revision.remove(index);
  else revision.move(index, index + (action === 'up' ? -1 : 1));
  message('Revision updated. The Original is unchanged.'); void paint();
 } catch (error) { message(error.message); }
});
