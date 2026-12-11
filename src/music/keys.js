const camelotMajor=[8,3,10,5,12,7,2,9,4,11,6,1];
const camelotMinor=[5,12,7,2,9,4,11,6,1,8,3,10];
const naturalPitch={C:0,D:2,E:4,F:5,G:7,A:9,B:11};
const minMax=(v,min,max)=>Math.max(min,Math.min(max,v));
function camel(s){
 if(!s)return '';
 const value=String(s).trim();
 if(/^([1-9]|1[0-2])[AB]$/i.test(value))return value.toUpperCase();
 const parsed=/^([A-G])\s*([#♯b♭]?)\s*(minor|min|m|major|maj)?$/i.exec(value);
 if(!parsed)return '';
 const [,letter,accidental,mode='']=parsed;
 const shift=accidental==='#'||accidental==='♯'?1:accidental?-1:0;
 const pitch=(naturalPitch[letter.toUpperCase()]+shift+12)%12;
 const minor=/^m(?:in(?:or)?)?$/.test(mode.toLowerCase());
 return minor?camelotMinor[pitch]+'A':camelotMajor[pitch]+'B';
}
function match(a,b){a=camel(a);b=camel(b);if(!a||!b)return false;let n=parseInt(a),m=parseInt(b);return a===b||n===m&&a[ a.length-1]!==b[b.length-1]||a.slice(-1)===b.slice(-1)&&((n-m+12)%12===1||(m-n+12)%12===1)}
function trackTempo(track){
 const bpm=track?.bpm;
 return Number.isFinite(bpm)&&bpm>0?bpm:null;
}
function tempoDelta(previous,track){
 const prior=trackTempo(previous),next=trackTempo(track);
 return prior===null||next===null?null:next-prior;
}
function tempoLabel(track){
 const bpm=trackTempo(track);
 return bpm===null?'Unknown BPM':bpm+' BPM';
}
function keyTransition(previous,track){
 if(!previous)return {state:'opening',label:'Opening track'};
 const first=camel(previous.key),second=camel(track.key);
 if(!first||!second)return {state:'unknown',label:'Unknown key'};
 if(first===second)return {state:'compatible',label:'Same key'};
 return match(first,second)?{state:'compatible',label:'Compatible'}:{state:'incompatible',label:'Review key'};
}
function keyDescription(previous,track){
 const transition=keyTransition(previous,track);
 if(!previous)return transition.label;
 const delta=tempoDelta(previous,track);
 const tempo=delta===null?'BPM change unknown':(delta>0?'+':'')+Number(delta.toFixed(1))+' BPM';
 return transition.label+' · '+tempo;
}
function keyEvidence(states){
 const compatible=states.filter(state=>state==='compatible').length;
 const incompatible=states.filter(state=>state==='incompatible').length;
 const unknown=states.filter(state=>state==='unknown').length;
 return {compatible,incompatible,unknown,known:compatible+incompatible};
}
function keyEvidenceLabel({compatible,known,unknown},subject){
 if(!known)return unknown?'No known '+subject+' key pairs · '+unknown+' unknown':'No '+subject+' key transitions';
 return compatible+'/'+known+' compatible '+subject+' keys'+(unknown?' · '+unknown+' unknown':'');
}
