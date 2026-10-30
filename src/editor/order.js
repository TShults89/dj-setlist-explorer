

// Manual running orders preserve the user's decisions and can be exported with the HTML snapshot.
const MANUAL_ORDER_STORAGE='offline_dj_set_manual_order_v1';
let manualUndo=[],lockUndo=[],addCandidate=null,addPreviousFocus=null,dragOrigin=null,pointerReorder=null;
let moveAssist=null,lastReflow=null;
const idsUnique=arr=>{let seen=new Set(),clean=[];for(let id of (arr||[])){id=String(id);if(!seen.has(id)){seen.add(id);clean.push(id)}}return clean.slice(0,120)};
function saveManualOrder(){try{localStorage.setItem(MANUAL_ORDER_STORAGE,JSON.stringify(cfg.manualOrder))}catch{}}
function loadManualOrder(){try{if(cfg.manualOrder===null&&!(EMBEDDED_CONTROLS&&Object.prototype.hasOwnProperty.call(EMBEDDED_CONTROLS,'manualOrder'))){let value=JSON.parse(localStorage.getItem(MANUAL_ORDER_STORAGE)||'null');if(Array.isArray(value)&&value.length)cfg.manualOrder=idsUnique(value);}}catch{}}
function manualTracks(){if(!Array.isArray(cfg.manualOrder))return null;const byId=new Map(library.map(t=>[String(t.id),t]));return idsUnique(cfg.manualOrder).map(id=>byId.get(id)).filter(Boolean)}
function lockManualOrder(){if(!Array.isArray(cfg.manualOrder))cfg.manualOrder=playlist.map(t=>String(t.id));}
function pushManualUndo(){manualUndo.push(Array.isArray(cfg.manualOrder)?[...cfg.manualOrder]:null);lockUndo.push({locks:lockSnapshot(),pins:pinSnapshot()});if(manualUndo.length>60){manualUndo.shift();lockUndo.shift();}}
function manualChange(ids,message){pushManualUndo();moveAssist=null;lastReflow=null;clearAutoSnapshot();cfg.manualOrder=idsUnique(ids);syncChosenPositions(cfg.manualOrder);saveManualOrder();render();document.getElementById('notify').textContent=message;}
function removeTrack(index){if(playlist.length<=2||!playlist[index])return;const removed=playlist[index];const remaining=playlist.filter((t,i)=>i!==index).map(t=>String(t.id));manualChange(remaining,'Removed '+removed.title+'. You can undo this edit.');cfg.locks=lockSnapshot().filter(l=>l.id!==String(removed.id));cfg.pins=pinSnapshot().filter(l=>l.id!==String(removed.id));saveSongLocks();keepSwaps();render();}
function moveTrack(from,to){const order=playlist.map(t=>String(t.id));if(!Number.isInteger(from)||!Number.isInteger(to)||from===to||from<0||to<0||from>=order.length||to>=order.length)return;
 const item=order.splice(from,1)[0];order.splice(to,0,item);manualChange(order,'Moved track '+(from+1)+' to position '+(to+1)+'. You can now optimize the surrounding tracks.');moveAssist={id:item,index:to,show:false};renderMoveAssist();document.getElementById('moveAssist').scrollIntoView({block:'nearest',behavior:'smooth'});}
function clearManualOrder(){if(!Array.isArray(cfg.manualOrder))return;pushManualUndo();moveAssist=null;lastReflow=null;clearAutoSnapshot();cfg.manualOrder=null;saveManualOrder();render();document.getElementById('notify').textContent='Returned to automatic set generation. Existing pinned swaps are still retained.';}

// Moving a track is an anchor, not permission to change it. All suggestions look at BOTH adjacent songs.
