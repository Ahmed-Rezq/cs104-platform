// Node HTTP adapter: static assets, media streaming with Range, uploads to disk.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { createNodeDb } = require('./db-node');
const { createApp } = require('./app');
const { parseMultipart } = require('./multipart');

const ROOT = path.resolve(__dirname, '..');
const DATA = process.env.DATA_DIR || path.join(ROOT, 'data');
const UPLOADS = path.join(DATA, 'uploads');
const PUBLIC = path.join(ROOT, 'public');
const PORT = Number(process.env.PORT || 3000);
const MAX_UPLOAD = 600 * 1024 * 1024;

fs.mkdirSync(UPLOADS, { recursive: true });

const MIME = {
  '.mp4': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime',
  '.pdf': 'application/pdf', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.css': 'text/css; charset=utf-8', '.js': 'application/javascript; charset=utf-8',
  '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
};

const storage = {
  async put(filename, buffer, mime) {
    const ext = path.extname(filename || '').toLowerCase() || (mime && mime.startsWith('video') ? '.mp4' : '.bin');
    const name = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}${ext}`;
    fs.writeFileSync(path.join(UPLOADS, name), buffer);
    return name;
  },
  describe() {
    let files = 0; let bytes = 0;
    for (const f of fs.readdirSync(UPLOADS)) {
      try { const st = fs.statSync(path.join(UPLOADS, f)); files++; bytes += st.size; } catch {}
    }
    return `الفيديوهات والمذكرات بتتخزن على السيرفر نفسه (${files} ملف، ${(bytes / 1048576).toFixed(1)} ميجا). النسخ الاحتياطي لازم يتعمل من مجلد data.`;
  },
};

function serveFile(req, res, filePath, { download, noStore } = {}) {
  let st;
  try { st = fs.statSync(filePath); } catch { res.writeHead(404, { 'content-type': 'text/plain' }); res.end('not found'); return; }
  const ext = path.extname(filePath).toLowerCase();
  const type = MIME[ext] || 'application/octet-stream';
  const range = req.headers.range;
  const headers = { 'content-type': type, 'accept-ranges': 'bytes', 'cache-control': noStore ? 'no-store' : 'private, max-age=300' };
  if (download) headers['content-disposition'] = `inline; filename="${encodeURIComponent(download)}"`;

  if (range && /^bytes=/.test(range)) {
    const [s, e] = range.replace('bytes=', '').split('-');
    const start = Number(s) || 0;
    const end = e ? Math.min(Number(e), st.size - 1) : st.size - 1;
    if (start >= st.size) { res.writeHead(416, { 'content-range': `bytes */${st.size}` }); res.end(); return; }
    res.writeHead(206, { ...headers, 'content-range': `bytes ${start}-${end}/${st.size}`, 'content-length': end - start + 1 });
    fs.createReadStream(filePath, { start, end }).pipe(res);
    return;
  }
  res.writeHead(200, { ...headers, 'content-length': st.size });
  fs.createReadStream(filePath).pipe(res);
}

async function main() {
  const db = createNodeDb(path.join(DATA, 'cs104.db'));
  const app = await createApp({ db, storage });

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const p = decodeURIComponent(url.pathname);

    // static assets
    if (p.startsWith('/assets/')) {
      const f = path.join(PUBLIC, p.replace('/assets/', ''));
      if (f.startsWith(PUBLIC)) return serveFile(req, res, f, { noStore: true });
      res.writeHead(403); res.end(); return;
    }
    // media
    if (p.startsWith('/media/')) {
      const f = path.join(UPLOADS, path.basename(p));
      if (f.startsWith(UPLOADS)) return serveFile(req, res, f);
      res.writeHead(403); res.end(); return;
    }

    // body
    const chunks = [];
    let size = 0;
    await new Promise((resolve, reject) => {
      req.on('data', (c) => {
        size += c.length;
        if (size > MAX_UPLOAD) { reject(new Error('too large')); req.destroy(); return; }
        chunks.push(c);
      });
      req.on('end', resolve);
      req.on('error', reject);
    }).catch(() => {});
    const body = Buffer.concat(chunks);

    const cookies = {};
    for (const part of String(req.headers.cookie || '').split(';')) {
      const i = part.indexOf('=');
      if (i > 0) cookies[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
    }

    const ctype = String(req.headers['content-type'] || '');
    let form = {};
    let files = {};
    if (/application\/x-www-form-urlencoded/.test(ctype)) {
      form = Object.fromEntries(new URLSearchParams(body.toString('utf8')));
    } else if (/multipart\/form-data/.test(ctype)) {
      const parsed = parseMultipart(body, ctype);
      form = parsed.fields; files = parsed.files;
    }

    const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').toString().split(',')[0].trim();

    let out;
    try {
      out = await app.handle({
        method: req.method, path: p, query: url.searchParams,
        headers: req.headers, cookies, body, form, files, ip,
      });
    } catch (err) {
      console.error(err);
      res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('server error');
      return;
    }

    if (out && out.stream) {
      const f = path.join(UPLOADS, path.basename(out.stream.name));
      return serveFile(req, res, f, { download: out.stream.download });
    }

    const headers = { ...(out.headers || {}) };
    if (headers['set-cookie'] && !Array.isArray(headers['set-cookie'])) headers['set-cookie'] = [headers['set-cookie']];
    res.writeHead(out.status, headers);
    res.end(out.body || '');
  });

  server.listen(PORT, () => console.log(`CS104 platform on http://localhost:${PORT}`));
}

main().catch((e) => { console.error(e); process.exit(1); });
