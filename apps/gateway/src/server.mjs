import http from 'node:http';

const PORT = Number(process.env.PORT || 8080);
const GOTENBERG_URL = (process.env.GOTENBERG_URL || 'http://localhost:3000').replace(/\/$/, '');
const MAX_UPLOAD_BYTES = Number(process.env.MAX_UPLOAD_MB || 30) * 1024 * 1024;
const RATE_LIMIT_RPM = Number(process.env.RATE_LIMIT_RPM || 20);

// Simple sliding-window IP rate limiter (in-memory only)
const ipBuckets = new Map();

function checkRateLimit(ip) {
  const now = Date.now();
  const windowStart = now - 60_000;
  const list = (ipBuckets.get(ip) || []).filter((ts) => ts > windowStart);
  if (list.length >= RATE_LIMIT_RPM) return false;
  list.push(now);
  ipBuckets.set(ip, list);
  return true;
}

function setCorsHeaders(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
}

const server = http.createServer(async (req, res) => {
  setCorsHeaders(res);

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  // Health probe for frontend EngineDrawer node testing
  if (req.method === 'GET' && req.url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        status: 'ok',
        ephemeral: true,
        diskWrite: false,
        gotenbergTarget: GOTENBERG_URL
      })
    );
    return;
  }

  // Stateless memory-only streaming forwarder to Gotenberg LibreOffice route
  if (req.method === 'POST' && req.url === '/api/convert/office-to-pdf') {
    const ip = req.socket.remoteAddress || 'unknown';
    if (!checkRateLimit(ip)) {
      res.writeHead(429, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Rate limit exceeded, please retry later.' }));
      return;
    }

    const contentLength = Number(req.headers['content-length'] || 0);
    if (contentLength > MAX_UPLOAD_BYTES) {
      res.writeHead(413, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'File exceeds maximum upload limit.' }));
      return;
    }

    try {
      const chunks = [];
      let received = 0;
      for await (const chunk of req) {
        received += chunk.length;
        if (received > MAX_UPLOAD_BYTES) {
          res.writeHead(413, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Payload too large.' }));
          return;
        }
        chunks.push(chunk);
      }

      const bodyBuffer = Buffer.concat(chunks);
      const upstream = await fetch(`${GOTENBERG_URL}/forms/libreoffice/convert`, {
        method: 'POST',
        headers: {
          'Content-Type': req.headers['content-type'] || 'multipart/form-data'
        },
        body: bodyBuffer
      });

      if (!upstream.ok) {
        const msg = await upstream.text();
        res.writeHead(upstream.status, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: `Gotenberg error: ${msg}` }));
        return;
      }

      const pdfBytes = Buffer.from(await upstream.arrayBuffer());
      res.writeHead(200, {
        'Content-Type': 'application/pdf',
        'X-TransDock-Ephemeral': 'memory-only'
      });
      res.end(pdfBytes);
    } catch (err) {
      res.writeHead(502, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Upstream Gotenberg unreachable', detail: String(err) }));
    }
    return;
  }

  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ error: 'Not Found' }));
});

server.listen(PORT, () => {
  console.log(`[TransDock Gateway] Listening on http://localhost:${PORT} -> ${GOTENBERG_URL}`);
});
