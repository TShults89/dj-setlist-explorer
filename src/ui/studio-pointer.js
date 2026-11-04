// The pointer/touch reorder path now belongs to the one Studio running order.
// All mutations still pass through moveTrack and the existing constraint guard.
function initializeStudioPointer(){
 const body=document.getElementById('studioTracks');if(!body)return;
 const clear=()=>document.querySelectorAll('#studioTracks .drop-target').forEach(e=>e.classList.remove('drop-target'));
 body.addEventListener('pointerdown',event=>{
  const handle=event.target.closest('.studio-drag');if(!handle||(event.pointerType==='mouse'&&event.button!==0))return;
  const row=handle.closest('[data-studio-id]');if(!row)return;
  pointerReorder={from:Number(row.dataset.rowSlot),id:row.dataset.studioId,startX:event.clientX,startY:event.clientY,to:null,handle};
  handle.setPointerCapture?.(event.pointerId);event.preventDefault();
 });
 document.addEventListener('pointermove',event=>{
  if(!pointerReorder||Math.hypot(event.clientX-pointerReorder.startX,event.clientY-pointerReorder.startY)<5)return;
  clear();const row=document.elementFromPoint(event.clientX,event.clientY)?.closest('#studioTracks [data-studio-id]');
  pointerReorder.to=row?Number(row.dataset.rowSlot):null;row?.classList.add('drop-target');
 });
 document.addEventListener('pointerup',()=>{if(!pointerReorder)return;const {id,to}=pointerReorder;pointerReorder=null;clear();const from=playlist.findIndex(t=>String(t.id)===id);if(to!==null&&from>=0&&to!==from)moveTrack(from,to);});
 document.addEventListener('pointercancel',()=>{pointerReorder=null;clear();});
}
if(typeof document.addEventListener==='function')initializeStudioPointer();
