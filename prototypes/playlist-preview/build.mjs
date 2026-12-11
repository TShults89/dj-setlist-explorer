import {createHash} from 'node:crypto';
import {readFile, writeFile} from 'node:fs/promises';
const name = new URL('./preview.template', import.meta.url);
const template = await readFile(name, 'utf8');
const script = await readFile(new URL('./preview.js', import.meta.url), 'utf8');
const sha = createHash('sha256').update(script).digest('base64');
const html = template.replace('{{SCRIPT_HASH}}', sha).replace('{{SCRIPT}}', () => script);
await writeFile(process.argv[2] || new URL('./Playlist_Preview.html', import.meta.url), html);
