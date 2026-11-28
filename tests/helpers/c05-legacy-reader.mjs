import {execFileSync} from 'node:child_process';
import {assembleHtml} from '../../scripts/assemble-source.mjs';
export const C05_BASELINE='4517854407bdb8058fafe06c09e8616978f364c2';
// Build the whole accepted application, not a mocked validator or a mutable
// network fixture. CI fetches history; missing history is a failure, never skip.
export function c05LegacyHtml(){
 const read=path=>execFileSync('git',['show',C05_BASELINE+':src/'+path],{encoding:'utf8',maxBuffer:5000000});
 const manifest=JSON.parse(read('source-manifest.json'));
 return assembleHtml({template:read(manifest.template),styles:manifest.styles.map(read),scripts:manifest.scripts.map(read)});
}
