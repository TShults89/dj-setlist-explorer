// A queued configuration is data, not a second planner. Only Apply calls the
// existing production Must-Play command, once, with the complete batch.
function mustPlayChoices(){return cfg.mustPlayDraft===null||cfg.mustPlayDraft===undefined?cfg.mustPlay||[]:cfg.mustPlayDraft;}
function stageMustPlay(list){const changed=runEditorCommand(()=>{
 validateMustPlay(list);
 const byId=new Map(library.map(t=>[String(t.id),t])),families=new Set();
 for(const entry of list){const track=byId.get(entry.id),reason=mustPlayEligibility(track);if(reason)throw Error(reason);const family=recordingKey(track);if(families.has(family))throw Error('Choose only one edition of each recording family.');families.add(family);}
 cfg.mustPlayDraft=cloneSessionValue(list);
 if(typeof renderMustPlay==='function')renderMustPlay();
 if(typeof requestAutoSave==='function')requestAutoSave();
 });if(!changed&&typeof renderMustPlay==='function')renderMustPlay();return changed;}
function discardMustPlayDraft(){cfg.mustPlayDraft=null;if(typeof renderMustPlay==='function')renderMustPlay();if(typeof requestAutoSave==='function')requestAutoSave();}
function applyMustPlayDraft(){
 if(cfg.mustPlayDraft===null||cfg.mustPlayDraft===undefined)return false;
 const draft=cloneSessionValue(cfg.mustPlayDraft);cfg.mustPlayDraft=null;
 // The one undo frame represents the previously committed working set. Failed
 // application restores the still-editable batch, not half-applied requirements.
 const changed=changeMustPlay(draft);
 if(!changed)cfg.mustPlayDraft=draft;
 if(typeof renderMustPlay==='function')renderMustPlay();
 if(typeof requestAutoSave==='function')requestAutoSave();
 return changed;
}
