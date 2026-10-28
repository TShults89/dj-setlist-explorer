import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fixtureFiles } from '../tests/helpers/synthetic.mjs';
const dir = new URL('../tests/fixtures/synthetic/', import.meta.url);
await mkdir(dir, { recursive: true });
for (const [name, content] of Object.entries(fixtureFiles())) {
  const file = new URL(name, dir);
  if (process.argv.includes('--check')) {
    if (await readFile(file, 'utf8') !== content) throw new Error(`Synthetic fixture drift: ${name}`);
  } else await writeFile(file, content);
}
console.log(process.argv.includes('--check') ? 'Synthetic fixtures match their generator.' : 'Synthetic fixtures generated.');
