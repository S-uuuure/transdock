import type { FileCategory, ImageOptions, MediaOptions, OfficeOptions, PdfOptions } from '../types';

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function formatDuration(seconds?: number): string {
  if (!seconds || !Number.isFinite(seconds)) return '--:--';
  const total = Math.round(seconds);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function formatElapsed(ms?: number): string {
  if (ms === undefined) return '';
  if (ms < 1000) return `${Math.round(ms)}ms`;
  return `${(ms / 1000).toFixed(2)}s`;
}

export function getExtension(filename: string): string {
  const parts = filename.toLowerCase().split('.');
  return parts.length > 1 ? parts.pop() || '' : '';
}

export function replaceExtension(filename: string, newExt: string): string {
  const cleanExt = newExt.replace(/^\./, '');
  const idx = filename.lastIndexOf('.');
  const base = idx > 0 ? filename.slice(0, idx) : filename;
  return `${base}.${cleanExt}`;
}

export function detectCategory(file: File): FileCategory {
  const ext = getExtension(file.name);
  const mime = file.type.toLowerCase();

  const imageExts = ['jpg', 'jpeg', 'png', 'webp', 'avif', 'heic', 'heif', 'svg', 'bmp', 'gif', 'ico'];
  const videoExts = ['mp4', 'mov', 'mkv', 'webm', 'avi', 'm4v', 'flv'];
  const audioExts = ['mp3', 'wav', 'flac', 'm4a', 'ogg', 'opus', 'aac', 'wma'];
  const officeExts = ['docx', 'doc', 'pptx', 'ppt', 'xlsx', 'xls'];

  if (ext === 'pdf' || mime === 'application/pdf') return 'pdf';
  if (imageExts.includes(ext) || mime.startsWith('image/')) return 'image';
  if (videoExts.includes(ext) || mime.startsWith('video/')) return 'video';
  if (audioExts.includes(ext) || mime.startsWith('audio/')) return 'audio';
  if (
    officeExts.includes(ext) ||
    mime.includes('wordprocessingml') ||
    mime.includes('spreadsheetml') ||
    mime.includes('presentationml') ||
    mime === 'application/msword'
  ) {
    return 'office';
  }
  return 'unknown';
}

export function categoryLabel(cat: FileCategory): string {
  switch (cat) {
    case 'image':
      return '图片';
    case 'video':
      return '视频';
    case 'audio':
      return '音频';
    case 'pdf':
      return 'PDF';
    case 'office':
      return 'Office';
    default:
      return '其他';
  }
}

export function defaultImageOptions(ext: string): ImageOptions {
  const isJpg = ext === 'jpg' || ext === 'jpeg';
  return {
    targetFormat: isJpg ? 'image/png' : 'image/jpeg',
    targetExt: isJpg ? 'png' : 'jpg',
    compressionMode: 'preset',
    qualityPreset: 'hd',
    quality: 0.9,
    targetSizeKB: 500,
    maxDimension: null,
    stripExif: true
  };
}

export function defaultMediaOptions(category: FileCategory, duration = 10): MediaOptions {
  return {
    mode: category === 'audio' ? 'audio' : 'remux',
    targetSizeMB: 25,
    gifStart: 0,
    gifEnd: Math.min(duration || 4, 6),
    gifWidth: 480,
    gifFps: 15,
    audioFormat: 'mp3',
    audioBitrate: 192,
    preserveTags: true
  };
}

export function defaultPdfOptions(): PdfOptions {
  return {
    mode: 'toWord',
    targetSizeMB: 2,
    exportImageFormat: 'image/png',
    exportDpi: 200,
    pages: []
  };
}

export function defaultOfficeOptions(): OfficeOptions {
  return {
    preferredEngine: 'auto',
    useLocalFonts: true
  };
}

/**
 * Calculates target video/audio bitrate allocation for target-size compression.
 */
export function calculateBitratePlan(targetSizeMB: number, durationSec: number) {
  const safeDuration = Math.max(durationSec || 5, 1);
  // Leave 4% container/muxing overhead so output strictly stays under the target redline
  const usableKbits = targetSizeMB * 0.96 * 8192;
  const totalKbps = Math.max(250, Math.floor(usableKbits / safeDuration));
  const audioKbps = totalKbps < 600 ? 64 : totalKbps < 1200 ? 96 : 128;
  const videoKbps = Math.max(150, totalKbps - audioKbps);
  return {
    totalKbps,
    videoKbps,
    audioKbps
  };
}
