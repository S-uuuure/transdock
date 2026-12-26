import type { MediaOptions } from '../types';
import { calculateBitratePlan, getExtension, replaceExtension } from '../utils/format';
import { buildFfmpegArgs, buildFfmpegCommand } from '../utils/ffmpegCommand';
import { getFfmpegBlobUrls } from './ffmpegCache';

export interface MediaProcessResult {
  blob: Blob;
  outputName: string;
  engineUsed: string;
  ffmpegCommand: string;
}

let ffmpegInstance: import('@ffmpeg/ffmpeg').FFmpeg | null = null;
let ffmpegLoadedVariant: 'mt' | 'st' | null = null;

export function resetFfmpegInstance() {
  if (ffmpegInstance) {
    try {
      ffmpegInstance.terminate();
    } catch {
      // ignore
    }
    ffmpegInstance = null;
    ffmpegLoadedVariant = null;
  }
}

const AUDIO_MIME_MAP: Record<string, string> = {
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  m4a: 'audio/mp4',
  aac: 'audio/aac',
  ogg: 'audio/ogg',
  flac: 'audio/flac'
};

async function runWithFfmpegWasm(
  file: File,
  options: MediaOptions,
  durationSec: number,
  onProgress: (pct: number, note: string) => void,
  signal: AbortSignal
): Promise<MediaProcessResult | null> {
  const urls = await getFfmpegBlobUrls();
  if (!urls) return null;

  if (signal.aborted) {
    urls.revoke();
    throw new DOMException('Cancelled', 'AbortError');
  }

  onProgress(8, `唤醒本地 FFmpeg.wasm (${urls.variant === 'mt' ? '多线程' : '单线程'})...`);

  try {
    if (!ffmpegInstance || ffmpegLoadedVariant !== urls.variant) {
      const { FFmpeg } = await import('@ffmpeg/ffmpeg');
      const ff = new FFmpeg();
      await ff.load({
        coreURL: urls.coreURL,
        wasmURL: urls.wasmURL,
        ...(urls.workerURL ? { workerURL: urls.workerURL } : {})
      });
      ffmpegInstance = ff;
      ffmpegLoadedVariant = urls.variant;
    }
  } finally {
    urls.revoke();
  }

  const ff = ffmpegInstance!;
  const jobId = Math.random().toString(36).slice(2, 8);
  const inExt = getExtension(file.name) || 'bin';
  const inName = `in_${jobId}.${inExt}`;

  let outExt = 'mp4';
  let outMime = 'video/mp4';
  let targetDisplayName = replaceExtension(file.name, 'mp4');

  if (options.mode === 'gif') {
    outExt = 'gif';
    outMime = 'image/gif';
    targetDisplayName = replaceExtension(file.name, 'gif');
  } else if (options.mode === 'audio') {
    outExt = options.audioFormat || 'mp3';
    outMime = AUDIO_MIME_MAP[outExt] || 'audio/mpeg';
    targetDisplayName = replaceExtension(file.name, outExt);
  } else if (options.mode === 'compress') {
    targetDisplayName = replaceExtension(file.name, 'compressed.mp4');
  }

  const outName = `out_${jobId}.${outExt}`;
  const args = buildFfmpegArgs(inName, outName, options, durationSec);
  const ffmpegCommand = buildFfmpegCommand(file.name, options, durationSec);

  const onFfmpegProgress = ({ progress }: { progress: number }) => {
    const ratio = Number.isFinite(progress) ? Math.max(0, Math.min(1, progress)) : 0;
    onProgress(Math.min(96, 15 + Math.round(ratio * 80)), 'FFmpeg.wasm 正在本地编码...');
  };

  let abortedBySignal = false;
  const onAbort = () => {
    abortedBySignal = true;
    resetFfmpegInstance();
  };

  ff.on('progress', onFfmpegProgress);
  signal.addEventListener('abort', onAbort, { once: true });

  try {
    onProgress(12, '写入 WASM 虚拟内存文件系统...');
    const inputBytes = new Uint8Array(await file.arrayBuffer());
    await ff.writeFile(inName, inputBytes);

    if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');

    const exitCode = await ff.exec(args);
    if (abortedBySignal || signal.aborted) {
      throw new DOMException('Cancelled', 'AbortError');
    }
    if (exitCode !== 0) {
      throw new Error(`FFmpeg.wasm 编码返回退出码 ${exitCode}`);
    }

    onProgress(97, '读取导出文件...');
    const raw = await ff.readFile(outName);
    // Always copy out of potential SharedArrayBuffer-backed WASM memory before constructing Blob
    const safeBytes = raw instanceof Uint8Array ? new Uint8Array(raw) : new TextEncoder().encode(raw);
    const blob = new Blob([safeBytes], { type: outMime });

    onProgress(100, '编码完成');
    return {
      blob,
      outputName: targetDisplayName,
      engineUsed: `FFmpeg.wasm (${urls.variant === 'mt' ? '多线程' : '单线程'} · 原生编码)`,
      ffmpegCommand
    };
  } catch (err) {
    if (abortedBySignal || signal.aborted) {
      throw new DOMException('Cancelled', 'AbortError');
    }
    throw err;
  } finally {
    signal.removeEventListener('abort', onAbort);
    try {
      ff.off('progress', onFfmpegProgress);
      await ff.deleteFile(inName).catch(() => {});
      await ff.deleteFile(outName).catch(() => {});
    } catch {
      // ignore if instance terminated
    }
  }
}

/**
 * Minimal real GIF89a encoder (6x6x6 + grayscale 256-color palette + LZW)
 * Allows instant zero-dependency local video-to-GIF export right in the browser!
 */
function encodeGif89a(
  frames: Uint8ClampedArray[],
  width: number,
  height: number,
  delayCs: number
): Blob {
  const out: number[] = [];
  const pushStr = (s: string) => {
    for (let i = 0; i < s.length; i++) out.push(s.charCodeAt(i));
  };
  const pushU16 = (v: number) => {
    out.push(v & 0xff, (v >> 8) & 0xff);
  };

  pushStr('GIF89a');
  pushU16(width);
  pushU16(height);
  out.push(0xf7, 0x00, 0x00);

  const palette: [number, number, number][] = [];
  for (let r = 0; r < 6; r++) {
    for (let g = 0; g < 6; g++) {
      for (let b = 0; b < 6; b++) {
        palette.push([Math.round((r * 255) / 5), Math.round((g * 255) / 5), Math.round((b * 255) / 5)]);
      }
    }
  }
  for (let i = 0; i < 40; i++) {
    const v = Math.round((i * 255) / 39);
    palette.push([v, v, v]);
  }
  for (const [r, g, b] of palette) out.push(r, g, b);

  out.push(0x21, 0xff, 0x0b);
  pushStr('NETSCAPE2.0');
  out.push(0x03, 0x01, 0x00, 0x00, 0x00);

  const lzwEncode = (indices: Uint8Array): number[] => {
    const minCodeSize = 8;
    const clearCode = 1 << minCodeSize;
    const eoiCode = clearCode + 1;
    const bytes: number[] = [];
    let bitBuf = 0;
    let bitCount = 0;
    const emit = (code: number, size: number) => {
      bitBuf |= code << bitCount;
      bitCount += size;
      while (bitCount >= 8) {
        bytes.push(bitBuf & 0xff);
        bitBuf >>= 8;
        bitCount -= 8;
      }
    };

    let codeSize = minCodeSize + 1;
    let nextCode = eoiCode + 1;
    let dict = new Map<number, number>();

    emit(clearCode, codeSize);
    let prefix = indices[0];

    for (let i = 1; i < indices.length; i++) {
      const k = indices[i];
      const key = (prefix << 8) | k;
      const found = dict.get(key);
      if (found !== undefined) {
        prefix = found;
      } else {
        emit(prefix, codeSize);
        if (nextCode < 4096) {
          dict.set(key, nextCode++);
          if (nextCode > (1 << codeSize) && codeSize < 12) {
            codeSize++;
          }
        } else {
          emit(clearCode, codeSize);
          dict = new Map();
          codeSize = minCodeSize + 1;
          nextCode = eoiCode + 1;
        }
        prefix = k;
      }
    }

    emit(prefix, codeSize);
    emit(eoiCode, codeSize);
    if (bitCount > 0) bytes.push(bitBuf & 0xff);
    return bytes;
  };

  const pixelCount = width * height;
  const indices = new Uint8Array(pixelCount);

  for (const rgba of frames) {
    out.push(0x21, 0xf9, 0x04, 0x04);
    pushU16(delayCs);
    out.push(0x00, 0x00);

    out.push(0x2c);
    pushU16(0);
    pushU16(0);
    pushU16(width);
    pushU16(height);
    out.push(0x00);

    for (let i = 0; i < pixelCount; i++) {
      const o = i * 4;
      const x = i % width;
      const y = (i / width) | 0;
      const dither = (((x & 1) << 1) | (y & 1)) * 6 - 9;
      const r = Math.min(5, Math.max(0, Math.round(((rgba[o] + dither) * 5) / 255)));
      const g = Math.min(5, Math.max(0, Math.round(((rgba[o + 1] + dither) * 5) / 255)));
      const b = Math.min(5, Math.max(0, Math.round(((rgba[o + 2] + dither) * 5) / 255)));
      indices[i] = r * 36 + g * 6 + b;
    }

    out.push(0x08);
    const compressed = lzwEncode(indices);
    for (let i = 0; i < compressed.length; i += 255) {
      const chunkLen = Math.min(255, compressed.length - i);
      out.push(chunkLen);
      for (let j = 0; j < chunkLen; j++) out.push(compressed[i + j]);
    }
    out.push(0x00);
  }

  out.push(0x3b);
  return new Blob([new Uint8Array(out)], { type: 'image/gif' });
}

/**
 * Re-encodes video in browser using Canvas + MediaRecorder with target bitrate when FFmpeg.wasm is not cached.
 */
async function transcodeVideoLocally(
  file: File,
  targetVideoKbps: number,
  onProgress: (pct: number, note: string) => void,
  signal: AbortSignal
): Promise<Blob> {
  const url = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.src = url;
  video.muted = true;
  video.playsInline = true;

  await new Promise<void>((resolve, reject) => {
    video.onloadedmetadata = () => resolve();
    video.onerror = () => reject(new Error('浏览器无法解码此视频封装，请先在引擎中心缓存 FFmpeg.wasm 离线包'));
  });

  const maxW = targetVideoKbps < 1200 ? 720 : 1280;
  const scale = video.videoWidth > maxW ? maxW / video.videoWidth : 1;
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(2, Math.round((video.videoWidth * scale) / 2) * 2);
  canvas.height = Math.max(2, Math.round((video.videoHeight * scale) / 2) * 2);
  const ctx = canvas.getContext('2d')!;

  const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
    ? 'video/webm;codecs=vp9'
    : 'video/webm';
  const stream = canvas.captureStream(24);
  const recorder = new MediaRecorder(stream, {
    mimeType: mime,
    videoBitsPerSecond: Math.max(180_000, Math.min(targetVideoKbps * 1000, 1_400_000))
  });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };

  const donePromise = new Promise<Blob>((resolve) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: 'video/webm' }));
  });

  recorder.start();
  video.playbackRate = 1.5;
  await video.play();

  const duration = Math.max(video.duration || 2.5, 0.5);
  await new Promise<void>((resolve, reject) => {
    const step = () => {
      if (signal.aborted) {
        video.pause();
        recorder.stop();
        reject(new DOMException('Cancelled', 'AbortError'));
        return;
      }
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const pct = Math.min(94, 15 + Math.round((video.currentTime / duration) * 79));
      onProgress(pct, `码率压制中 (${targetVideoKbps} kbps)...`);
      if (video.ended || video.currentTime >= duration - 0.05) {
        resolve();
      } else {
        requestAnimationFrame(step);
      }
    };
    requestAnimationFrame(step);
  });

  recorder.stop();
  const blob = await donePromise;
  URL.revokeObjectURL(url);
  return blob;
}

async function convertVideoToGifLocally(
  file: File,
  options: MediaOptions,
  onProgress: (pct: number, note: string) => void,
  signal: AbortSignal
): Promise<Blob> {
  const url = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.src = url;
  video.muted = true;
  video.playsInline = true;

  await new Promise<void>((resolve, reject) => {
    video.onloadedmetadata = () => resolve();
    video.onerror = () => reject(new Error('无法读取视频帧，请启用 FFmpeg.wasm 处理该格式'));
  });

  const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 2.5;
  const start = Math.max(0, Math.min(options.gifStart, duration - 0.3));
  const end = Math.max(start + 0.3, Math.min(options.gifEnd, duration));
  const fps = Math.min(options.gifFps, 12);
  const frameCount = Math.min(36, Math.max(4, Math.round((end - start) * fps)));

  const scale = Math.min(1, options.gifWidth / Math.max(1, video.videoWidth));
  const w = Math.max(64, Math.round(video.videoWidth * scale));
  const h = Math.max(64, Math.round(video.videoHeight * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;

  const frames: Uint8ClampedArray[] = [];
  for (let i = 0; i < frameCount; i++) {
    if (signal.aborted) {
      URL.revokeObjectURL(url);
      throw new DOMException('Cancelled', 'AbortError');
    }
    const ts = start + (i / Math.max(1, frameCount - 1)) * (end - start);
    video.currentTime = Math.min(ts, duration - 0.02);
    await new Promise<void>((res) => {
      const onSeeked = () => {
        video.removeEventListener('seeked', onSeeked);
        res();
      };
      video.addEventListener('seeked', onSeeked);
      setTimeout(res, 220);
    });
    ctx.drawImage(video, 0, 0, w, h);
    frames.push(ctx.getImageData(0, 0, w, h).data);
    onProgress(15 + Math.round(((i + 1) / frameCount) * 65), `采样视频帧 ${i + 1}/${frameCount}...`);
  }

  URL.revokeObjectURL(url);
  onProgress(86, '生成调色板并执行 LZW GIF 封装...');
  await new Promise((r) => setTimeout(r, 30));
  const delayCs = Math.max(5, Math.round(100 / fps));
  return encodeGif89a(frames, w, h, delayCs);
}

/**
 * Generates a clean WAV audio file from Web Audio API decodeAudioData
 */
async function extractAudioLocally(
  file: File,
  onProgress: (pct: number, note: string) => void
): Promise<Blob> {
  onProgress(35, '解码音轨...');
  const arrayBuf = await file.arrayBuffer();
  const audioCtx = new AudioContext();
  try {
    const decoded = await audioCtx.decodeAudioData(arrayBuf.slice(0));
    onProgress(78, '封装标准 PCM 音轨...');
    const numChannels = Math.min(2, decoded.numberOfChannels);
    const length = decoded.length * numChannels * 2 + 44;
    const buffer = new ArrayBuffer(length);
    const view = new DataView(buffer);
    const writeStr = (off: number, s: string) => {
      for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
    };
    writeStr(0, 'RIFF');
    view.setUint32(4, length - 8, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, numChannels, true);
    view.setUint32(24, decoded.sampleRate, true);
    view.setUint32(28, decoded.sampleRate * numChannels * 2, true);
    view.setUint16(32, numChannels * 2, true);
    view.setUint16(34, 16, true);
    writeStr(36, 'data');
    view.setUint32(40, length - 44, true);

    let offset = 44;
    for (let i = 0; i < decoded.length; i++) {
      for (let ch = 0; ch < numChannels; ch++) {
        const sample = Math.max(-1, Math.min(1, decoded.getChannelData(ch)[i]));
        view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
        offset += 2;
      }
    }
    return new Blob([buffer], { type: 'audio/wav' });
  } finally {
    await audioCtx.close();
  }
}

export async function processMediaTask(
  file: File,
  options: MediaOptions,
  durationSec: number,
  ffmpegCached: boolean,
  onProgress: (pct: number, note: string) => void,
  signal: AbortSignal
): Promise<MediaProcessResult> {
  const ffmpegCommand = buildFfmpegCommand(file.name, options, durationSec);
  const plan = calculateBitratePlan(options.targetSizeMB, durationSec);

  // Prefer real FFmpeg.wasm engine whenever cached in Cache Storage
  if (ffmpegCached) {
    const wasmResult = await runWithFfmpegWasm(file, options, durationSec, onProgress, signal);
    if (wasmResult) return wasmResult;
  }

  // Zero-dependency browser fallback when FFmpeg.wasm is not cached
  if (options.mode === 'gif') {
    const blob = await convertVideoToGifLocally(file, options, onProgress, signal);
    onProgress(100, 'GIF 导出完成');
    return {
      blob,
      outputName: replaceExtension(file.name, 'gif'),
      engineUsed: '浏览器本地 GIF89a 调色板管线',
      ffmpegCommand
    };
  }

  if (options.mode === 'audio') {
    const fmt = options.audioFormat || 'mp3';
    try {
      const blob = await extractAudioLocally(file, onProgress);
      onProgress(100, '音频转换完成');
      return {
        blob,
        outputName: replaceExtension(file.name, 'wav'),
        engineUsed:
          fmt === 'wav'
            ? 'Web Audio 本地无损 WAV 编码'
            : `本地预览 WAV（在引擎中心缓存 FFmpeg.wasm 后可输出原生 ${fmt.toUpperCase()}）`,
        ffmpegCommand
      };
    } catch {
      throw new Error('该文件不含独立音轨或需 FFmpeg.wasm 解码，请在顶部引擎中心启用 FFmpeg 离线包');
    }
  }

  const targetKbps = options.mode === 'remux' ? 2400 : Math.min(plan.videoKbps, 1200);
  const blob = await transcodeVideoLocally(file, targetKbps, onProgress, signal);
  onProgress(100, '压制完成');

  return {
    blob,
    outputName: replaceExtension(file.name, options.mode === 'remux' ? 'remux.webm' : 'compressed.webm'),
    engineUsed: `本地自适应码率压制 (${targetKbps} kbps · 缓存 FFmpeg 可输出原生 MP4)`,
    ffmpegCommand
  };
}
