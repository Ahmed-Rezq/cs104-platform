// Build: inline the static files into one Worker module (dist/worker.js).
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const root = new URL('./', import.meta.url);
const src = new URL('src/', root);
const dist = new URL('dist/', root);
const files = ['index.html', 'app.css', 'app.js', 'admin.html', 'admin.js', 'data.js'];

const assets = {};
for (const file of files) assets['/' + file] = await readFile(new URL(file, src), 'utf8');

const worker = await readFile(new URL('worker.js', src), 'utf8');
await mkdir(dist, { recursive: true });
await writeFile(new URL('worker.js', dist),
  worker + '\nconst ASSETS = ' + JSON.stringify(assets) + ';\n');

const size = (await readFile(new URL('worker.js', dist), 'utf8')).length;
console.log('dist/worker.js written:', (size / 1024).toFixed(1) + ' KB');
