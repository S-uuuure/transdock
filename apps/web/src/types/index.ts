export type FileCategory = 'image' | 'video' | 'audio' | 'pdf' | 'office' | 'unknown';

export type TaskStatus = 'waiting' | 'processing' | 'done' | 'error' | 'cancelled';

export interface PdfPageItem {
  id: string;
  pageNumber: number; // 1-based original page number
  rotation: number; // 0 | 90 | 180 | 270
  deleted: boolean;
  thumbUrl?: string;
}

export interface FileMetadata {
  width?: number;
  height?: number;
  duration?: number; // seconds
  pageCount?: number;
  isVectorPdf?: boolean;
  hasExif?: boolean;
  previewUrl?: string;
}

export type ImageTargetExt = 'jpg' | 'jpeg' | 'png' | 'webp' | 'avif' | 'bmp';

export interface ImageOptions {
  targetFormat: 'image/jpeg' | 'image/png' | 'image/webp' | 'image/avif' | 'image/bmp';
  targetExt: ImageTargetExt;
  compressionMode: 'none' | 'targetSize' | 'preset';
  qualityPreset: 'social' | 'hd' | 'custom';
  quality: number; // 0.1 - 1.0
  targetSizeKB: number;
  maxDimension: number | null; // null = keep original
  stripExif: boolean;
}

export type AudioTargetFormat = 'mp3' | 'wav' | 'm4a' | 'aac' | 'ogg' | 'flac';

export interface MediaOptions {
  mode: 'compress' | 'gif' | 'remux' | 'audio';
  targetSizeMB: number;
  gifStart: number;
  gifEnd: number;
  gifWidth: 480 | 720;
  gifFps: 10 | 15;
  audioFormat: AudioTargetFormat;
  audioBitrate: 192 | 320;
  preserveTags: boolean;
}

export interface PdfOptions {
  mode: 'toWord' | 'toImages' | 'compress' | 'organize';
  targetSizeMB: number;
  exportImageFormat: 'image/png' | 'image/jpeg';
  exportDpi: 150 | 200 | 300;
  pages: PdfPageItem[];
}

export interface OfficeOptions {
  preferredEngine: 'auto' | 'online' | 'offline-wasm' | 'local-preview';
  useLocalFonts: boolean;
}

export interface TaskItem {
  id: string;
  file: File;
  name: string;
  ext: string;
  category: FileCategory;
  originalSize: number;
  metadata: FileMetadata;
  status: TaskStatus;
  progress: number;
  progressNote?: string;
  elapsedMs?: number;
  error?: string;
  outputBlob?: Blob;
  outputUrl?: string;
  outputName?: string;
  outputSize?: number;
  outputFiles?: { name: string; blob: Blob }[];
  engineUsed?: string;
  imageOptions: ImageOptions;
  mediaOptions: MediaOptions;
  pdfOptions: PdfOptions;
  officeOptions: OfficeOptions;
}

export interface OfflinePackageState {
  id: 'ffmpeg' | 'zetaOffice' | 'cjkFonts';
  name: string;
  description: string;
  sizeLabel: string;
  sizeMB: number;
  version: string;
  status: 'not-cached' | 'downloading' | 'cached';
  progress: number;
  progressNote?: string;
  cachedAt?: string;
}

export interface EngineSettings {
  allowCloudOffice: boolean;
  isOnline: boolean;
  crossOriginIsolated: boolean;
  localFontsSupported: boolean;
  localFontsGranted: boolean;
  localFontsCount?: number;
  gatewayUrl: string;
  gatewayStatus: 'unknown' | 'checking' | 'online' | 'offline';
  gatewayLatencyMs?: number;
  packages: Record<'ffmpeg' | 'zetaOffice' | 'cjkFonts', OfflinePackageState>;
}

export interface SmartRecipe {
  id: string;
  label: string;
  sublabel: string;
  category: FileCategory | 'batch';
  accent: 'blue' | 'emerald' | 'amber' | 'violet';
  count: number;
  action: () => void;
}
