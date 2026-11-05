
'use strict';
// Everything below runs locally inside this HTML file, with no external assets or network requests.
/*__LIBRARY_START__*/
let library=[];
/*__LIBRARY_END__*/
/*__SNAPSHOT_STATE_START__*/
const EMBEDDED_LIBRARY_INFO={"name":"No library imported","importedAt":null,"filteredSnapshot":true};
const EMBEDDED_PREFS=null;
const EMBEDDED_CONTROLS=null;
/*__SNAPSHOT_STATE_END__*/
let cfg={duration:90,profile:'two',energy:9,start:122,peak:130,interval:3.6,style:'auto',variation:0,allGenres:true,allowStreams:false,allowSamples:false,preferredArtists:[],influence:75,featureArtists:true,manualStyles:{},energyRatings:{},pins:[],locks:[],manualOrder:null,refreshAvoid:[],discovery:'fresh',refreshHistory:[],mustPlay:[],mustPlayDraft:null};
const DEFAULT_SETTINGS=JSON.parse(JSON.stringify(cfg));
let lastFullRefresh=null;
let playlist=[],lastPool=[];
// Saved automatic sets reopen with their EXACT track order. A change to generation
// controls invalidates the snapshot and normal automatic selection resumes.
let autoSnapshot=null,autoSnapshotFingerprint=null;
function selectionFingerprint(){return JSON.stringify([cfg.duration,cfg.profile,cfg.energy,cfg.start,cfg.peak,cfg.interval,cfg.style,cfg.variation,cfg.allGenres,cfg.allowStreams,cfg.allowSamples,cfg.preferredArtists,cfg.influence,cfg.featureArtists,cfg.manualStyles,cfg.energyRatings,cfg.refreshAvoid,cfg.discovery,cfg.mustPlay||[]]);}
function clearAutoSnapshot(){autoSnapshot=null;autoSnapshotFingerprint=null;}
function adoptAutoSnapshot(ids){autoSnapshot=Array.isArray(ids)?ids.map(String):null;autoSnapshotFingerprint=selectionFingerprint();}
