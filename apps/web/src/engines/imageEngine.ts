import type { ImageOptions } from '../types';
import { replaceExtension } from '../utils/format';

export interface ImageProcessResult {
  blob: Blob;
  outputName: string;
  engineUsed: string;
  finalWidth: number;
  finalHeight: number;
  finalQuality: number;
  iterations: number;
}

const MIME_TO_EXT: Record<ImageOptions['targetFormat'], string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/avif': 'avif',
  'image/bmp': 'bmp'
};

/**
 * Pure TypeScript 24-bit BMP encoder so BMP format conversion works natively in every browser.
 */
function encodeCanvasToBmp(canvas: HTMLCanvasElement): Blob {
  const ctx = canvas.getContext('2d')!;
  const { width, height } = canvas;
  const imgData = ctx.getImageData(0, 0, width, height).data;

  const rowSize = Math.floor((24 * width + 31) / 32) * 4;
  const pixelArraySize = rowSize * height;
  const fileSize = 54 + pixelArraySize;
  const buffer = new ArrayBuffer(fileSize);
  const view = new DataView(buffer);

  // BMP File Header
  view.setUint8(0, 0x42); // B
  view.setUint8(1, 0x4d); // M
  view.setUint32(2, fileSize, true);
  view.setUint32(10, 54, true);

  // DIB Header (BITMAPINFOHEADER)
  view.setUint32(14, 40, true);
  view.setInt32(18, width, true);
  view.setInt32(22, -height, true); // top-down
  view.setUint16(26, 1, true);
  view.setUint16(28, 24, true);
  view.setUint32(34, pixelArraySize, true);

  let offset = 54;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      view.setUint8(offset++, imgData[idx + 2]); // B
      view.setUint8(offset++, imgData[idx + 1]); // G
      view.setUint8(offset++, imgData[idx]); // R
    }
    const pad = rowSize - width * 3;
    offset += pad;
  }

  return new Blob([buffer], { type: 'image/bmp' });
}

function renderToCanvas(
  source: CanvasImageSource,
  width: number,
  height: number,
  fillWhiteBg: boolean
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  if (fillWhiteBg) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

async function encodeCanvas(
  canvas: HTMLCanvasElement,
  mime: ImageOptions['targetFormat'],
  quality: number
): Promise<{ blob: Blob; actualMime: ImageOptions['targetFormat'] }> {
  if (mime === 'image/bmp') {
    return { blob: encodeCanvasToBmp(canvas), actualMime: 'image/bmp' };
  }

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), mime, quality)
  );

  // Fallback if browser doesn't natively support AVIF encoding
  if (!blob || (mime === 'image/avif' && blob.type !== 'image/avif')) {
    const fallbackMime: ImageOptions['targetFormat'] = mime === 'image/avif' ? 'image/webp' : 'image/jpeg';
    const fb = await new Promise<Blob>((resolve) =>
      canvas.toBlob((b) => resolve(b!), fallbackMime, quality)
    );
    return { blob: fb, actualMime: fallbackMime };
  }

  return { blob, actualMime: mime };
}

export async function processImageTask(
  file: File,
  options: ImageOptions,
  onProgress: (pct: number, note: string) => void,
  signal: AbortSignal
): Promise<ImageProcessResult> {
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  const isHeic = ext === 'heic' || ext === 'heif' || file.type === 'image/heic' || file.type === 'image/heif';

  let source: CanvasImageSource;
  let naturalWidth: number;
  let naturalHeight: number;

  if (isHeic) {
    onProgress(15, '加载 libheif-js WASM 解码 HEIC...');
    const { decodeHeicToCanvas } = await import('./heicDecoder');
    const decoded = await decodeHeicToCanvas(file);
    source = decoded.canvas;
    naturalWidth = decoded.width;
    naturalHeight = decoded.height;
  } else {
    onProgress(12, '解码源图像...');
    const url = URL.createObjectURL(file);
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('无法解码该图像文件，请确认文件未损坏'));
      el.src = url;
    }).finally(() => URL.revokeObjectURL(url));
    source = img;
    naturalWidth = img.naturalWidth;
    naturalHeight = img.naturalHeight;
  }

  if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');

  let targetW = naturalWidth;
  let targetH = naturalHeight;

  if (options.maxDimension && Math.max(targetW, targetH) > options.maxDimension) {
    const ratio = options.maxDimension / Math.max(targetW, targetH);
    targetW = Math.round(targetW * ratio);
    targetH = Math.round(targetH * ratio);
  }

  const fillWhite = options.targetFormat === 'image/jpeg' || options.targetFormat === 'image/bmp';
  const isLossy =
    options.targetFormat === 'image/jpeg' ||
    options.targetFormat === 'image/webp' ||
    options.targetFormat === 'image/avif';

  // Mode 1: Direct conversion or quality preset
  if (options.compressionMode === 'preset' || options.compressionMode === 'none') {
    onProgress(55, options.stripExif ? '转换格式并清除 EXIF...' : '正在转码...');
    const q =
      options.compressionMode === 'none'
        ? 0.94
        : options.qualityPreset === 'social'
        ? 0.78
        : options.qualityPreset === 'hd'
        ? 0.92
        : options.quality;
    const canvas = renderToCanvas(source, targetW, targetH, fillWhite);
    const { blob, actualMime } = await encodeCanvas(canvas, options.targetFormat, q);
    const outExt =
      actualMime === options.targetFormat ? options.targetExt : MIME_TO_EXT[actualMime];
    const enginePrefix = isHeic ? 'libheif-js WASM 解码 · ' : '';
    onProgress(100, '完成');
    return {
      blob,
      outputName: replaceExtension(file.name, outExt),
      engineUsed: `${enginePrefix}${options.stripExif ? '本地极速转码 · 已清除 EXIF' : '本地极速转码'}`,
      finalWidth: targetW,
      finalHeight: targetH,
      finalQuality: q,
      iterations: 1
    };
  }

  // Mode 2: Target-size binary search compression (卡红线精准压缩)
  const targetBytes = Math.max(10, options.targetSizeKB) * 1024;
  let iterations = 0;
  let currentW = targetW;
  let currentH = targetH;
  let bestBlob: Blob | null = null;
  let bestMime: ImageOptions['targetFormat'] = options.targetFormat;
  let bestQuality = 0.85;

  // Allow up to 5 progressive downscale passes if even min quality exceeds redline
  for (let scalePass = 0; scalePass < 6; scalePass++) {
    if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');
    const canvas = renderToCanvas(source, currentW, currentH, fillWhite);

    if (!isLossy) {
      iterations++;
      onProgress(25 + scalePass * 12, `无损格式尺寸自适应 (${currentW}x${currentH})...`);
      const { blob, actualMime } = await encodeCanvas(canvas, options.targetFormat, 1);
      bestBlob = blob;
      bestMime = actualMime;
      bestQuality = 1;
      if (blob.size <= targetBytes) break;
    } else {
      let low = 0.08;
      let high = 0.96;
      let passBest: { blob: Blob; mime: ImageOptions['targetFormat']; q: number } | null = null;

      for (let i = 0; i < 7; i++) {
        if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');
        iterations++;
        const mid = (low + high) / 2;
        onProgress(
          Math.min(92, 20 + scalePass * 14 + i * 9),
          `二分搜索最优画质 q=${Math.round(mid * 100)}% (${currentW}×${currentH})`
        );
        const { blob, actualMime } = await encodeCanvas(canvas, options.targetFormat, mid);
        if (blob.size <= targetBytes) {
          passBest = { blob, mime: actualMime, q: mid };
          low = mid; // try higher quality
        } else {
          high = mid; // need stronger compression
        }
      }

      if (passBest) {
        bestBlob = passBest.blob;
        bestMime = passBest.mime;
        bestQuality = passBest.q;
        break;
      }

      // Even quality 0.08 exceeded redline -> record and scale down
      const minRes = await encodeCanvas(canvas, options.targetFormat, 0.08);
      bestBlob = minRes.blob;
      bestMime = minRes.actualMime;
      bestQuality = 0.08;
    }

    currentW = Math.max(120, Math.round(currentW * 0.82));
    currentH = Math.max(120, Math.round(currentH * 0.82));
  }

  const outExt = bestMime === options.targetFormat ? options.targetExt : MIME_TO_EXT[bestMime];
  const enginePrefix = isHeic ? 'libheif-js WASM 解码 · ' : '';
  onProgress(100, '精准达标');
  return {
    blob: bestBlob!,
    outputName: replaceExtension(file.name, outExt),
    engineUsed: `${enginePrefix}二分搜索画质 (${iterations}轮) · ${
      options.stripExif ? '已剥离 EXIF' : '保留原图信息'
    }`,
    finalWidth: currentW,
    finalHeight: currentH,
    finalQuality: bestQuality,
    iterations
  };
}
