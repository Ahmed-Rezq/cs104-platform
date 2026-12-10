// Minimal multipart/form-data parser (Node). Returns { fields, files }.
function parseMultipart(buffer, contentType) {
  const m = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(contentType || '');
  if (!m) return { fields: {}, files: {} };
  const boundary = Buffer.from('--' + (m[1] || m[2]).trim());
  const fields = {};
  const files = {};

  let pos = buffer.indexOf(boundary);
  if (pos < 0) return { fields, files };

  while (pos >= 0) {
    let start = pos + boundary.length;
    // closing delimiter "--"
    if (buffer.slice(start, start + 2).toString() === '--') break;
    // skip CRLF
    if (buffer.slice(start, start + 2).toString() === '\r\n') start += 2;
    const headerEnd = buffer.indexOf('\r\n\r\n', start);
    if (headerEnd < 0) break;
    const rawHeaders = buffer.slice(start, headerEnd).toString('utf8');
    const bodyStart = headerEnd + 4;
    const next = buffer.indexOf(boundary, bodyStart);
    if (next < 0) break;
    const bodyEnd = next - 2; // strip trailing CRLF
    const data = buffer.slice(bodyStart, Math.max(bodyStart, bodyEnd));

    const nameM = /name="([^"]*)"/i.exec(rawHeaders);
    const fileM = /filename="([^"]*)"/i.exec(rawHeaders);
    const typeM = /content-type:\s*([^\r\n]+)/i.exec(rawHeaders);
    const name = nameM ? nameM[1] : '';
    if (name) {
      if (fileM && fileM[1]) {
        files[name] = { filename: fileM[1], mime: typeM ? typeM[1].trim() : '', buffer: data };
      } else {
        fields[name] = data.toString('utf8');
      }
    }
    pos = next;
  }
  return { fields, files };
}

module.exports = { parseMultipart };
