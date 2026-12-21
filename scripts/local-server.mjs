import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { exec } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const args = process.argv.slice(2);
const noOpen = args.includes('--no-open');
const dirIdx = args.indexOf('--dir');
const DIST_DIR =
  dirIdx !== -1 && args[dirIdx + 1]
    ? path.resolve(args[dirIdx + 1])
    : path.resolve(__dirname, '../apps/web/dist');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.wasm': 'application/wasm',
  '.woff2': 'font/woff2'
};

if (!fs.existsSync(path.join(DIST_DIR, 'index.html'))) {
  console.error(`[TransDock] 未找到构建产物目录: ${DIST_DIR}`);
  console.error('请先运行 npm run build，或下载 GitHub Releases 中的便携压缩包。');
  process.exit(1);
}

function openBrowser(url) {
  if (noOpen) return;
  const platform = process.platform;
  const cmd =
    platform === 'win32'
      ? `start "" "${url}"`
      : platform === 'darwin'
      ? `open "${url}"`
      : `xdg-open "${url}"`;
  exec(cmd, () => {
    // ignore open errors on headless environments
  });
}

function createServer() {
  return http.createServer((req, res) => {
    const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
    let relPath = decodeURIComponent(reqUrl.pathname);
    if (relPath === '/' || relPath === '') relPath = '/index.html';

    // Prevent path traversal
    const safePath = path.normalize(relPath).replace(/^(\.\.[/\\])+/, '');
    let filePath = path.join(DIST_DIR, safePath);

    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      filePath = path.join(DIST_DIR, 'index.html');
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';

    // Cross-Origin Isolation headers for SharedArrayBuffer (multi-threaded WASM)
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    res.setHeader('Cross-Origin-Embedder-Policy', 'require-corp');
    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', ext === '.html' ? 'no-cache' : 'public, max-age=31536000');

    fs.createReadStream(filePath).pipe(res);
  });
}

function listenWithFallback(port, retriesLeft = 20) {
  const server = createServer();
  server.once('error', (err) => {
    if (err.code === 'EADDRINUSE' && retriesLeft > 0) {
      listenWithFallback(port + 1, retriesLeft - 1);
    } else {
      console.error('[TransDock] 启动失败:', err.message);
      process.exit(1);
    }
  });
  server.listen(port, '127.0.0.1', () => {
    const url = `http://127.0.0.1:${port}`;
    console.log('');
    console.log('  =================================================');
    console.log('   TransDock 本地隐私文件工坊已就绪（离线可用）');
    console.log(`   访问地址: ${url}`);
    console.log('   COOP/COEP 跨源隔离: 已开启 (SharedArrayBuffer)');
    console.log('   按 Ctrl + C 停止服务');
    console.log('  =================================================');
    console.log('');
    openBrowser(url);
  });
}

const initialPort = Number(process.env.PORT || 4173);
listenWithFallback(initialPort);
