export const FFMPEG_CACHE_NAME = 'transdock-ffmpeg-core-v0.12.10';
export const FFMPEG_VERSION = '0.12.10';

const CDN_BASES = ['https://cdn.jsdelivr.net/npm', 'https://unpkg.com'];

interface CoreAssetSpec {
  fileName: string;
  mime: string;
}

const CORE_FILES: Record<'mt' | 'st', CoreAssetSpec[]> = {
  mt: [
    { fileName: 'ffmpeg-core.js', mime: 'text/javascript' },
    { fileName: 'ffmpeg-core.wasm', mime: 'application/wasm' },
    { fileName: 'ffmpeg-core.worker.js', mime: 'text/javascript' }
  ],
  st: [
    { fileName: 'ffmpeg-core.js', mime: 'text/javascript' },
    { fileName: 'ffmpeg-core.wasm', mime: 'application/wasm' }
  ]
};

export function getFfmpegVariant(): 'mt' | 'st' {
  return typeof window !== 'undefined' && window.crossOriginIsolated ? 'mt' : 'st';
}

function getCacheKey(variant: 'mt' | 'st', fileName: string): string {
  return `https://transdock.local/ffmpeg/${FFMPEG_VERSION}/${variant}/${fileName}`;
}

function getRemotePackagePath(variant: 'mt' | 'st', fileName: string): string {
  const pkg = variant === 'mt' ? `@ffmpeg/core-mt@${FFMPEG_VERSION}` : `@ffmpeg/core@${FFMPEG_VERSION}`;
  return `${pkg}/dist/esm/${fileName}`;
}

export async function isFfmpegCoreCached(): Promise<{
  cached: boolean;
  variant: 'mt' | 'st';
  bytes: number;
}> {
  const variant = getFfmpegVariant();
  if (typeof window === 'undefined' || !('caches' in window)) {
    return { cached: false, variant, bytes: 0 };
  }

  try {
    const cache = await caches.open(FFMPEG_CACHE_NAME);
    const specs = CORE_FILES[variant];
    let totalBytes = 0;

    for (const spec of specs) {
      const match = await cache.match(getCacheKey(variant, spec.fileName));
      if (!match) {
        return { cached: false, variant, bytes: 0 };
      }
      const lenHeader = Number(match.headers.get('Content-Length') || 0);
      if (lenHeader > 0) {
        totalBytes += lenHeader;
      } else {
        const buf = await match.clone().arrayBuffer();
        totalBytes += buf.byteLength;
      }
    }

    return { cached: true, variant, bytes: totalBytes };
  } catch {
    return { cached: false, variant, bytes: 0 };
  }
}

async function fetchWithProgress(
  urls: string[],
  mime: string,
  onChunk: (loaded: number, totalHint: number) => void
): Promise<Blob> {
  let lastErr: unknown;

  for (const url of urls) {
    try {
      const res = await fetch(url, { mode: 'cors' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);

      const totalHint = Number(res.headers.get('Content-Length') || 0);
      if (!res.body) {
        const buf = await res.arrayBuffer();
        onChunk(buf.byteLength, totalHint || buf.byteLength);
        return new Blob([buf], { type: mime });
      }

      const reader = res.body.getReader();
      const chunks: Uint8Array[] = [];
      let loaded = 0;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          chunks.push(value);
          loaded += value.byteLength;
          onChunk(loaded, totalHint);
        }
      }

      const merged = new Uint8Array(loaded);
      let offset = 0;
      for (const c of chunks) {
        merged.set(c, offset);
        offset += c.byteLength;
      }
      return new Blob([merged], { type: mime });
    } catch (err) {
      lastErr = err;
    }
  }

  throw lastErr instanceof Error ? lastErr : new Error('网络请求失败');
}

export async function cacheFfmpegCore(
  onProgress: (pct: number, note: string) => void
): Promise<{ variant: 'mt' | 'st'; bytes: number }> {
  if (typeof window === 'undefined' || !('caches' in window)) {
    throw new Error('当前浏览器不支持 Cache Storage 持久化缓存');
  }
  if (!navigator.onLine) {
    throw new Error('当前处于离线状态，首次下载 FFmpeg.wasm 离线包需要联网');
  }

  const variant = getFfmpegVariant();
  const specs = CORE_FILES[variant];
  const cache = await caches.open(FFMPEG_CACHE_NAME);

  // Estimate ~31.5 MB total package size across files when Content-Length isn't known upfront
  const estimatedTotal = 31.5 * 1024 * 1024;
  let completedBytes = 0;

  try {
    for (let i = 0; i < specs.length; i++) {
      const spec = specs[i];
      const urls = CDN_BASES.map((base) => `${base}/${getRemotePackagePath(variant, spec.fileName)}`);

      onProgress(
        Math.max(2, Math.min(95, Math.round((completedBytes / estimatedTotal) * 100))),
        `下载 ${spec.fileName} (${i + 1}/${specs.length})...`
      );

      const blob = await fetchWithProgress(urls, spec.mime, (loaded, totalHint) => {
        const denom = Math.max(estimatedTotal, completedBytes + (totalHint || loaded));
        const pct = Math.min(97, Math.max(3, Math.round(((completedBytes + loaded) / denom) * 100)));
        const mbDone = ((completedBytes + loaded) / (1024 * 1024)).toFixed(1);
        onProgress(pct, `正在缓存 ${spec.fileName} · 已下载 ${mbDone} MB`);
      });

      completedBytes += blob.size;
      const response = new Response(blob, {
        headers: {
          'Content-Type': spec.mime,
          'Content-Length': String(blob.size)
        }
      });
      await cache.put(getCacheKey(variant, spec.fileName), response);
    }

    onProgress(100, '已写入浏览器 Cache Storage');
    return { variant, bytes: completedBytes };
  } catch (err) {
    throw new Error(
      `下载 FFmpeg.wasm 失败（请检查网络或 CDN 连通性）：${
        err instanceof Error ? err.message : '未知错误'
      }`
    );
  }
}

export async function clearFfmpegCoreCache(): Promise<void> {
  if (typeof window === 'undefined' || !('caches' in window)) return;
  await caches.delete(FFMPEG_CACHE_NAME);
}

export async function getFfmpegBlobUrls(): Promise<{
  coreURL: string;
  wasmURL: string;
  workerURL?: string;
  variant: 'mt' | 'st';
  revoke: () => void;
} | null> {
  if (typeof window === 'undefined' || !('caches' in window)) return null;

  const variant = getFfmpegVariant();
  const cache = await caches.open(FFMPEG_CACHE_NAME);
  const createdUrls: string[] = [];

  try {
    const readAsBlobUrl = async (spec: CoreAssetSpec) => {
      const res = await cache.match(getCacheKey(variant, spec.fileName));
      if (!res) return null;
      const buf = await res.arrayBuffer();
      const url = URL.createObjectURL(new Blob([buf], { type: spec.mime }));
      createdUrls.push(url);
      return url;
    };

    const specs = CORE_FILES[variant];
    const coreURL = await readAsBlobUrl(specs[0]);
    const wasmURL = await readAsBlobUrl(specs[1]);
    const workerURL = specs[2] ? await readAsBlobUrl(specs[2]) : undefined;

    if (!coreURL || !wasmURL || (variant === 'mt' && !workerURL)) {
      createdUrls.forEach((u) => URL.revokeObjectURL(u));
      return null;
    }

    return {
      coreURL,
      wasmURL,
      workerURL: workerURL ?? undefined,
      variant,
      revoke: () => createdUrls.forEach((u) => URL.revokeObjectURL(u))
    };
  } catch {
    createdUrls.forEach((u) => URL.revokeObjectURL(u));
    return null;
  }
}
