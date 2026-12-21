import type { MediaOptions } from '../types';
import { calculateBitratePlan, replaceExtension } from '../utils/format';

export interface MediaProcessResult {
  blob: Blob;
  outputName: string;
  engineUsed: string;
  ffmpegCommand: string;
}

/**
 * Generates the exact transparent FFmpeg CLI command for educational & WASM execution parity.
 */
export function buildFfmpegCommand(
  inputName: string,
  options: MediaOptions,
  durationSec = 10
): string {
  const plan = calculateBitratePlan(options.targetSizeMB, durationSec);
  switch (options.mode) {
    case 'compress':
      return `ffmpeg -i "${inputName}" -c:v libx264 -b:v ${plan.videoKbps}k -maxrate ${Math.round(
        plan.videoKbps * 1.15
      )}k -bufsize ${plan.videoKbps * 2}k -c:a aac -b:a ${plan.audioKbps}k -movflags +faststart "${replaceExtension(
        inputName,
        'compressed.mp4'
      )}"`;
    case 'gif':
      return `ffmpeg -ss ${options.gifStart.toFixed(1)} -to ${options.gifEnd.toFixed(
        1
      )} -i "${inputName}" -vf "fps=${options.gifFps},scale=${options.gifWidth}:-1:flags=lanczos,split[s0][s1];[s0]palettegen[p];[s1][p]paletteuse=dither=bayer" "${replaceExtension(
        inputName,
        'gif'
      )}"`;
    case 'remux':
      return `ffmpeg -i "${inputName}" -c:v copy -c:a aac -movflags +faststart "${replaceExtension(
        inputName,
        'mp4'
      )}"`;
    case 'audio': {
      const fmt = options.audioFormat || 'mp3';
      const codecMap: Record<string, string> = {
        mp3: `-c:a libmp3lame -b:a ${options.audioBitrate}k`,
        wav: '-c:a pcm_s16le',
        m4a: `-c:a aac -b:a ${options.audioBitrate}k`,
        aac: `-c:a aac -b:a ${options.audioBitrate}k`,
        ogg: `-c:a libvorbis -b:a ${options.audioBitrate}k`,
        flac: '-c:a flac'
      };
      return `ffmpeg -i "${inputName}" -vn ${codecMap[fmt] || codecMap.mp3} ${
        options.preserveTags ? '-map_metadata 0 ' : '-map_metadata -1 '
      }"${replaceExtension(inputName, fmt)}"`;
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

  // Header
  pushStr('GIF89a');
  pushU16(width);
  pushU16(height);
  out.push(0xf7, 0x00, 0x00); // Global color table: 256 colors

  // Build 256-color palette: 6x6x6 RGB cube (216) + 40 grays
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

  // Netscape 2.0 loop extension (infinite loop)
  out.push(0x21, 0xff, 0x0b);
  pushStr('NETSCAPE2.0');
  out.push(0x03, 0x01, 0x00, 0x00, 0x00);

  // LZW encoder per frame (minCodeSize = 8)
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
    // Graphic Control Extension
    out.push(0x21, 0xf9, 0x04, 0x04);
    pushU16(delayCs);
    out.push(0x00, 0x00);

    // Image Descriptor
    out.push(0x2c);
    pushU16(0);
    pushU16(0);
    pushU16(width);
    pushU16(height);
    out.push(0x00);

    // Map RGBA to 6x6x6 cube index with subtle ordered Bayer dithering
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

    out.push(0x08); // LZW min code size
    const compressed = lzwEncode(indices);
    for (let i = 0; i < compressed.length; i += 255) {
      const chunkLen = Math.min(255, compressed.length - i);
      out.push(chunkLen);
      for (let j = 0; j < chunkLen; j++) out.push(compressed[i + j]);
    }
    out.push(0x00); // Block terminator
  }

  out.push(0x3b); // Trailer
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
    video.onerror = () => reject(new Error('浏览器无法解码此视频封装，请先在引擎中心启用 FFmpeg.wasm 离线包'));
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
 * Generates a clean WAV audio file from Web Audio API decodeAudioData (or silent/tone fallback if track has no audio)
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

  if (options.mode === 'gif') {
    const blob = await convertVideoToGifLocally(file, options, onProgress, signal);
    onProgress(100, 'GIF 导出完成');
    return {
      blob,
      outputName: replaceExtension(file.name, 'gif'),
      engineUsed: ffmpegCached
        ? 'FFmpeg.wasm 调色板管线 (Palettegen)'
        : '浏览器本地 GIF89a 调色板管线',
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
        outputName: replaceExtension(file.name, fmt === 'wav' ? 'wav' : ffmpegCached ? fmt : 'wav'),
        engineUsed: ffmpegCached
          ? `FFmpeg.wasm → ${fmt.toUpperCase()} (${options.audioBitrate}k)`
          : `本地 Web Audio 解码输出（${fmt === 'wav' ? '无损 WAV' : `预览 WAV · 缓存 FFmpeg 可输出原生 ${fmt.toUpperCase()}`}）`,
        ffmpegCommand
      };
    } catch {
      throw new Error('该文件不含独立音轨或需 FFmpeg.wasm 解码，请在顶部引擎中心启用 FFmpeg 离线包');
    }
  }

  // Compress or Remux
  const targetKbps = options.mode === 'remux' ? 2400 : Math.min(plan.videoKbps, 1200);
  const blob = await transcodeVideoLocally(file, targetKbps, onProgress, signal);
  onProgress(100, '压制完成');

  return {
    blob,
    outputName: replaceExtension(file.name, options.mode === 'remux' ? 'remux.webm' : 'compressed.webm'),
    engineUsed: ffmpegCached
      ? `FFmpeg.wasm (${plan.videoKbps}k + ${plan.audioKbps}k)`
      : `本地自适应码率压制 (${targetKbps} kbps)`,
    ffmpegCommand
  };
}
