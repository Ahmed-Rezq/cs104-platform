import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const dist = new URL('dist/', root);
const assets = {};
for (const file of ['index.html', 'app.css', 'app.js', 'admin.html', 'admin.js', 'data.js']) {
  assets['/' + file] = await readFile(new URL('docs/' + file, root), 'utf8');
}

const logo = 'assets/logo/cs104-brand.png';
assets['/' + logo] = (await readFile(new URL('docs/' + logo, root))).toString('base64');

assets['/data.js'] = assets['/data.js'].replace('const hosted = false;', 'const hosted = true;');

const manifest = JSON.parse(await readFile(new URL('.openai/hosting.json', root), 'utf8'));
const server = await readFile(new URL('worker/index.js', root), 'utf8');
await mkdir(new URL('server/', dist), { recursive: true });
await mkdir(new URL('.openai/', dist), { recursive: true });
await writeFile(new URL('server/index.js', dist), server + '\nconst ASSETS = ' + JSON.stringify(assets) + ';\n');
await writeFile(new URL('.openai/hosting.json', dist), JSON.stringify(manifest));
await cp(new URL('drizzle/', root), new URL('drizzle/', dist), { recursive: true });
