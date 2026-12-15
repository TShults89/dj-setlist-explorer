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
function keyDescription(prev,t){if(!prev)return 'Opening track';let x=camel(prev.key),y=camel(t.key),d=t.bpm-prev.bpm,delta=(d>0?'+':'')+d.toFixed(1).replace('.0','')+' BPM';if(!x||!y)return 'Unknown key · '+delta;if(x===y)return 'Same key · '+delta;if(match(prev.key,t.key))return 'Compatible · '+delta;return 'Review key · '+delta;}

function keyTransition(previous,track){
 if(!previous)return {state:'opening',label:'Opening track'};
 const first=camel(previous.key),second=camel(track.key);
 if(!first||!second)return {state:'unknown',label:'Unknown key'};
 if(first===second)return {state:'compatible',label:'Same key'};
 return match(first,second)?{state:'compatible',label:'Compatible'}:{state:'incompatible',label:'Review key'};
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
