class ConstraintError extends Error{constructor(message){super(message);this.name='ConstraintError';}}
class CreditAmbiguityError extends ConstraintError{constructor(message){super(message);this.name='CreditAmbiguityError';}}
function protectedRequests(){
 const req=[],seen=new Set();
 for(const raw of (cfg.locks||[])){
  if(!raw||raw.id==null||!['keep','position'].includes(raw.mode))throw new ConstraintError('Invalid song lock.');
  const id=String(raw.id);if(seen.has(id))throw new ConstraintError('Conflicting locks for track '+id+'.');
  seen.add(id);req.push({...raw,id});
 }
 const pinIds=new Set();for(const pin of pinSnapshot()){if(pinIds.has(pin.id))throw new ConstraintError('Duplicate pinned identity '+pin.id+'.');pinIds.add(pin.id);if(!seen.has(pin.id)){seen.add(pin.id);req.push({...pin,mode:'position',legacy:true});}}
 return mergeMustPlayRequests(req);
}
function fixedSlot(request,count){
 const slot=baseFixedSlot(request,count);
 if(request.mustFixed&&slot!==baseFixedSlot(request.mustFixed,count))throw new ConstraintError('Must-Play position conflicts with an existing lock or pin for '+request.id+'. Change one explicitly.');
 return slot;
}
function baseFixedSlot(request,count){
 if(request.endpoint==='opening')return 0;
 if(request.endpoint==='closing')return count-1;
 if(request.slot!=null){if(!Number.isInteger(request.slot)||request.slot<0)throw new ConstraintError('Invalid locked slot for '+request.id+'.');return request.slot;}
 if(!Number.isFinite(request.position)||request.position<0||request.position>1)throw new ConstraintError('Invalid protected position for '+request.id+'.');
 // Legacy pins are relative only on their first use; retain their actual slot
 // when duration or set length changes instead of silently moving them.
 const current=playlist.findIndex(t=>String(t.id)===request.id);
 return current>=0?current:Math.round(request.position*Math.max(0,count-1));
}
function generationTrackCounts(settings=cfg){
 const requested=Math.round(settings.duration/settings.interval);
 return {requested,effective:minMax(requested,7,70)};
}
function generationCountMessage({requested,effective}){
 return 'Requested '+requested+' tracks. Automatic generation allows 7–70, so the effective target is '+effective+' tracks.';
}
function generationPoolStages(basic=filterPool()){
 const excluded=exclusionMatcher();
 return {basic,excluded,pool:excluded?basic.filter(track=>!excluded(track)):basic};
}
function canSelectFreeCandidate(track){
 return cfg.featureArtists||!preferredDirectIds.has(track.id);
}
function generationPoolReadback({basic,pool},requests){
 const protectedIds=new Set(requests.map(request=>request.id));
 const protectedTracks=library.filter(track=>protectedIds.has(String(track.id)));
 const reservedFamilies=new Set(protectedTracks.map(recordingKey));
 const available=pool.filter(canSelectFreeCandidate);
 const free=available.filter(track=>!reservedFamilies.has(recordingKey(track)));
 const validIds=new Set(available.map(track=>String(track.id)));
 const families=new Set(free.map(recordingKey));
 return {basic:basic.length,candidates:free.length,families:families.size+reservedFamilies.size,
  protected:protectedTracks.length,reserved:available.length-free.length,
  exceptions:protectedTracks.filter(track=>!validIds.has(String(track.id))).length};
}
function generationCapacity(pool,requested){
 const byId=new Map(library.map(t=>[String(t.id),t])),req=protectedRequests(),protectedNames=new Set();
 for(const lock of req){
  const track=byId.get(lock.id);if(!track)throw new ConstraintError('Protected track '+lock.id+' is missing. Resolve it or unlock before generating.');
  const key=recordingKey(track);if(protectedNames.has(key))throw new ConstraintError('Two protected IDs refer to the same recording family. Resolve the duplicate requirements, locks or pins.');
  protectedNames.add(key);
 }
 const names=new Set(protectedNames);
 for(const t of pool)if(canSelectFreeCandidate(t))names.add(recordingKey(t));
 const count=Math.min(requested,names.size);
 if(req.length>requested)throw new ConstraintError('Requested set has '+requested+' slots but '+req.length+' songs are protected. Increase duration or shorten the configured interval to request more slots, remove a Must-Play requirement, or unlock songs.');
 for(const lock of req.filter(l=>l.mode==='position')){
  const slot=fixedSlot(lock,(lock.endpoint||lock.mustFixed?.endpoint)?count:requested);
  if(slot>=requested)throw new ConstraintError('Locked slot '+(slot+1)+' exceeds the requested '+requested+' tracks. Increase duration or unlock it.');
  if(slot>=count)throw new ConstraintError('Cannot preserve locked slot '+(slot+1)+': only '+count+' distinct eligible/protected tracks are available. Expand the pool or unlock it.');
 }
 const poolIds=new Set(pool.map(t=>String(t.id)));
 return {count,requested,requests:req,shortfall:requested-count,outside:req.filter(l=>!poolIds.has(l.id)).map(l=>l.id)};
}
function assertProtectedSet(tracks,requests=protectedRequests(),referenceCount=tracks.length){
 const ids=tracks.map(t=>String(t.id));
 if(new Set(ids).size!==ids.length)throw new ConstraintError('The set contains a duplicate TrackID.');
 // Credited versions can have identical legacy title/artist/time projections.
 // Retain the old exact guard for v1; evidence-bearing identities also include
 // their conservative family key. Same-version copies still collide.
 const exactIdentity=t=>{const key=normalize(t);if(!t.versionEvidence)return key;const v=recordingVersion(t);return v.status==='unspecified'||v.anonymousPackaging?key:JSON.stringify([key,recordingKey(t)]);};
 if(new Set(tracks.map(exactIdentity)).size!==tracks.length)throw new ConstraintError('The set contains duplicate exact track metadata.');
 for(const lock of requests){
  const index=ids.indexOf(lock.id);if(index<0)throw new ConstraintError('Protected song '+lock.id+' would disappear. '+(lock.mustPlay?'Remove its Must-Play requirement before replacing or removing it.':'Unlock it before replacing or removing it.'));
  if(lock.mode==='position'&&index!==fixedSlot(lock,(lock.endpoint||lock.mustFixed?.endpoint)?tracks.length:referenceCount))throw new ConstraintError('Track '+lock.id+' must stay at locked slot '+(fixedSlot(lock,(lock.endpoint||lock.mustFixed?.endpoint)?tracks.length:referenceCount)+1)+'. Unlock it before moving or shifting it.');
 }
 return tracks;
}

function recordingCounts(tracks){const counts=new Map();for(const t of tracks){const key=recordingKey(t);counts.set(key,(counts.get(key)||0)+1);}return counts;}
function assertRecordingSet(tracks,previous=[]){
 const before=recordingCounts(previous);
 for(const [key,count] of recordingCounts(tracks))if(count>Math.max(1,before.get(key)||0))throw new ConstraintError('Equivalent recordings cannot share a set. Remove or swap the existing version first.');
}
