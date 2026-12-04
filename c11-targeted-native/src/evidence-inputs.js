'use strict';
// Generated from the exact production tagType declaration.
function tagType(t){const g=t.genre.toLowerCase();const s=(t.title+' '+t.artist).toLowerCase();if(/tech house|minimal \/ deep tech|deep tech/.test(g))return 'tech';if(/bass house|uk garage|bassline/.test(g))return 'bass';if(/afro house|deep house|funky house|jackin house|nu disco|disco|organic house|soulful house/.test(g))return 'groovy';if(g==='house'||/progressive house|melodic house|indie dance/.test(g))return 'house';if(/electro house|dance \/ pop|dance|electronic|electronica/.test(g))return 'dance';if(!g)return 'unknown';if(/dubstep|drum & bass|trap|techno|trance|hardcore|blues|rock|pop|metal|hip hop/.test(g))return 'other';return 'unknown'}
if(typeof module!=='undefined')module.exports=tagType;
