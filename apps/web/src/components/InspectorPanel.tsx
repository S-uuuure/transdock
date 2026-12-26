import { useEffect, useRef, useState } from 'react';
import {
  Play,
  Download,
  Copy,
  Shield,
  SlidersHorizontal,
  AlertTriangle,
  CloudLightning,
  Cpu,
  Printer,
  FileCode2,
  Eye,
  Sparkles,
  Check,
  Terminal,
  Loader2,
  ChevronDown,
  ChevronUp,
  Image as ImageIcon,
  Music,
  Film,
  FileText,
  FileSpreadsheet,
  ArrowRight,
  X
} from 'lucide-react';
import type {
  AudioTargetFormat,
  EngineSettings,
  ImageOptions,
  ImageTargetExt,
  MediaOptions,
  OfficeOptions,
  PdfOptions,
  TaskItem
} from '../types';
import { calculateBitratePlan, formatBytes, formatDuration } from '../utils/format';
import { buildFfmpegCommand } from '../utils/ffmpegCommand';
import { CompareSlider } from './CompareSlider';
import { PdfPageManager } from './PdfPageManager';

interface InspectorPanelProps {
  task: TaskItem | null;
  settings: EngineSettings;
  singleMode?: boolean;
  onUpdateImageOptions: (id: string, patch: Partial<ImageOptions>) => void;
  onUpdateMediaOptions: (id: string, patch: Partial<MediaOptions>) => void;
  onUpdatePdfOptions: (id: string, patch: Partial<PdfOptions>) => void;
  onUpdateOfficeOptions: (id: string, patch: Partial<OfficeOptions>) => void;
  onRunTask: (id: string) => void;
  onDownloadTask: (task: TaskItem) => void;
  onCopyImage?: (task: TaskItem) => Promise<boolean> | void;
  onRemoveTask?: (id: string) => void;
  onOpenDrawer: () => void;
}

const IMAGE_FORMATS: {
  ext: ImageTargetExt;
  mime: ImageOptions['targetFormat'];
  label: string;
  hint: string;
}[] = [
  { ext: 'jpg', mime: 'image/jpeg', label: 'JPG', hint: '最通用' },
  { ext: 'jpeg', mime: 'image/jpeg', label: 'JPEG', hint: '标准后缀' },
  { ext: 'png', mime: 'image/png', label: 'PNG', hint: '无损透明' },
  { ext: 'webp', mime: 'image/webp', label: 'WebP', hint: '体积最小' },
  { ext: 'avif', mime: 'image/avif', label: 'AVIF', hint: '新一代高压缩' },
  { ext: 'bmp', mime: 'image/bmp', label: 'BMP', hint: '无压缩位图' }
];

const AUDIO_FORMATS: { ext: AudioTargetFormat; label: string; hint: string }[] = [
  { ext: 'mp3', label: 'MP3', hint: '最通用' },
  { ext: 'wav', label: 'WAV', hint: '无损 PCM' },
  { ext: 'm4a', label: 'M4A', hint: '苹果/AAC' },
  { ext: 'aac', label: 'AAC', hint: '高压缩音质' },
  { ext: 'ogg', label: 'OGG', hint: '开源音频' },
  { ext: 'flac', label: 'FLAC', hint: '无损压缩' }
];

function getRecognizedHeader(task: TaskItem) {
  switch (task.category) {
    case 'image':
      return {
        badge: '已识别 · 图片格式转换',
        badgeClass:
          'bg-blue-50 text-blue-700 border-blue-200/80 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800/70',
        Icon: ImageIcon,
        cta: `转换为 ${task.imageOptions.targetExt.toUpperCase()}`
      };
    case 'audio':
      return {
        badge: '已识别 · 音频格式转换',
        badgeClass:
          'bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200/80 dark:bg-fuchsia-950/60 dark:text-fuchsia-300 dark:border-fuchsia-800/70',
        Icon: Music,
        cta: `转换为 ${task.mediaOptions.audioFormat.toUpperCase()}`
      };
    case 'video': {
      const ctaMap = {
        remux: '转换为 MP4',
        compress: `压制至 < ${task.mediaOptions.targetSizeMB}MB`,
        gif: '导出高清 GIF',
        audio: `提取 ${task.mediaOptions.audioFormat.toUpperCase()} 音频`
      };
      return {
        badge: '已识别 · 视频转换与压制',
        badgeClass:
          'bg-violet-50 text-violet-700 border-violet-200/80 dark:bg-violet-950/60 dark:text-violet-300 dark:border-violet-800/70',
        Icon: Film,
        cta: ctaMap[task.mediaOptions.mode]
      };
    }
    case 'pdf': {
      const ctaMap = {
        toWord: 'PDF 转 Word (.docx)',
        toImages: `PDF 逐页导出 ${task.pdfOptions.exportImageFormat === 'image/png' ? 'PNG' : 'JPG'}`,
        compress: `瘦身至 < ${task.pdfOptions.targetSizeMB}MB`,
        organize: '应用页调整并导出 PDF'
      };
      return {
        badge: '已识别 · PDF 文档转换',
        badgeClass:
          'bg-rose-50 text-rose-700 border-rose-200/80 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/70',
        Icon: FileText,
        cta: ctaMap[task.pdfOptions.mode]
      };
    }
    case 'office':
      return {
        badge: '已识别 · Word / Office 转 PDF',
        badgeClass:
          'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/70',
        Icon: FileSpreadsheet,
        cta: '转换为 PDF'
      };
    default:
      return {
        badge: '未识别格式',
        badgeClass:
          'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
        Icon: FileText,
        cta: '开始处理'
      };
  }
}

export function InspectorPanel({
  task,
  settings,
  singleMode = false,
  onUpdateImageOptions,
  onUpdateMediaOptions,
  onUpdatePdfOptions,
  onUpdateOfficeOptions,
  onRunTask,
  onDownloadTask,
  onCopyImage,
  onRemoveTask,
  onOpenDrawer
}: InspectorPanelProps) {
  const docxRef = useRef<HTMLDivElement>(null);
  const [docxRenderedId, setDocxRenderedId] = useState<string | null>(null);
  const [showImageAdvanced, setShowImageAdvanced] = useState(false);
  const [showOfficeEngines, setShowOfficeEngines] = useState(false);
  const [showFfmpegCli, setShowFfmpegCli] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Lazy-load officeEngine to render live .docx preview
  useEffect(() => {
    if (!task || task.category !== 'office' || task.ext !== 'docx' || !docxRef.current) return;
    if (docxRenderedId === task.id) return;
    let cancelled = false;
    import('../engines/officeEngine')
      .then(({ renderDocxIntoElement }) => {
        if (cancelled || !docxRef.current) return;
        return renderDocxIntoElement(task.file, docxRef.current);
      })
      .then(() => {
        if (!cancelled) setDocxRenderedId(task.id);
      })
      .catch(() => {
        // ignore preview errors on non-standard docs
      });
    return () => {
      cancelled = true;
    };
  }, [task, docxRenderedId]);

  if (!task) {
    return (
      <div className="flex h-full min-h-[360px] flex-col items-center justify-center rounded-2xl border border-slate-200/90 bg-white p-8 text-center text-slate-400 shadow-xs dark:border-slate-800 dark:bg-slate-900 dark:text-slate-500">
        <SlidersHorizontal className="mb-3 h-8 w-8 text-slate-300 dark:text-slate-700" />
        <p className="text-sm font-medium text-slate-600 dark:text-slate-300">点击左侧任意文件</p>
        <p className="mt-1 text-xs">这里会自动显示该文件对应的格式转换选项</p>
      </div>
    );
  }

  const isRunning = task.status === 'processing';
  const header = getRecognizedHeader(task);
  const HeaderIcon = header.Icon;
  const savingsPct =
    task.status === 'done' && task.outputSize !== undefined && task.originalSize > 0
      ? Math.round(((task.originalSize - task.outputSize) / task.originalSize) * 100)
      : null;

  const handleCopyClick = async () => {
    if (!onCopyImage) return;
    const ok = await onCopyImage(task);
    if (ok !== false) {
      setCopiedId(task.id);
      setTimeout(() => {
        setCopiedId((curr) => (curr === task.id ? null : curr));
      }, 2000);
    }
  };

  return (
    <div className="flex flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
      {/* Recognized File Summary Header */}
      <div className="flex items-start justify-between gap-3 border-b border-slate-100 bg-slate-50/60 px-5 py-4 dark:border-slate-800 dark:bg-slate-950/50">
        <div className="flex min-w-0 items-center gap-3.5">
          <div className="relative flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs dark:border-slate-700 dark:bg-slate-800">
            {task.metadata.previewUrl &&
            (task.category === 'image' || task.category === 'pdf') ? (
              <img
                src={task.metadata.previewUrl}
                alt={task.name}
                className="h-full w-full object-cover"
              />
            ) : (
              <HeaderIcon className="h-5 w-5 text-slate-700 dark:text-slate-300" />
            )}
            <span className="absolute right-0 bottom-0 rounded-tl-md bg-slate-900/85 px-1 py-0.2 font-mono text-[8px] font-semibold uppercase text-white">
              {task.ext || '?'}
            </span>
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${header.badgeClass}`}
              >
                <HeaderIcon className="h-3 w-3" />
                {header.badge}
              </span>
              <span className="font-mono text-xs text-slate-400 dark:text-slate-500">
                {formatBytes(task.originalSize)}
                {task.metadata.width && task.metadata.height
                  ? ` · ${task.metadata.width}×${task.metadata.height}`
                  : ''}
                {task.metadata.duration !== undefined
                  ? ` · ${formatDuration(task.metadata.duration)}`
                  : ''}
                {task.metadata.pageCount !== undefined ? ` · ${task.metadata.pageCount} 页` : ''}
              </span>
            </div>
            <h2 className="mt-1 truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
              {task.name}
            </h2>
          </div>
        </div>

        {singleMode && onRemoveTask && (
          <button
            type="button"
            onClick={() => onRemoveTask(task.id)}
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            title="移除文件，返回拖拽界面"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Live Progress / Error Strip */}
      {task.status === 'processing' && (
        <div className="border-b border-blue-100 bg-blue-50/70 px-5 py-2.5 dark:border-blue-900/50 dark:bg-blue-950/40">
          <div className="flex items-center justify-between text-xs text-blue-700 dark:text-sky-300">
            <span className="flex items-center gap-1.5 font-medium">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              {task.progressNote || '正在本地处理...'}
            </span>
            <span className="font-mono font-semibold">{task.progress}%</span>
          </div>
          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-blue-100 dark:bg-slate-800">
            <div
              className="h-full rounded-full bg-blue-600 transition-all duration-200 dark:bg-sky-500"
              style={{ width: `${Math.max(6, task.progress)}%` }}
            />
          </div>
        </div>
      )}

      {task.status === 'error' && task.error && (
        <div className="border-b border-rose-100 bg-rose-50 px-5 py-2.5 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
          {task.error}
        </div>
      )}

      {/* Auto-Adapted Conversion Controls */}
      <div className={`space-y-5 p-5 ${singleMode ? '' : 'max-h-[calc(100vh-250px)] overflow-y-auto'}`}>
        {/* ==================== IMAGE CONVERTER ==================== */}
        {task.category === 'image' && (
          <>
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  选择要转换的目标格式
                </span>
                <span className="font-mono text-[11px] text-slate-400 dark:text-slate-500">
                  {task.ext.toUpperCase()} → {task.imageOptions.targetExt.toUpperCase()}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                {IMAGE_FORMATS.map((fmt) => {
                  const active = task.imageOptions.targetExt === fmt.ext;
                  return (
                    <button
                      key={fmt.ext}
                      type="button"
                      onClick={() =>
                        onUpdateImageOptions(task.id, {
                          targetFormat: fmt.mime,
                          targetExt: fmt.ext
                        })
                      }
                      className={`flex flex-col items-center rounded-xl border px-2 py-2.5 transition-all ${
                        active
                          ? 'border-blue-600 bg-blue-50/90 text-blue-700 ring-2 ring-blue-100 dark:border-sky-500 dark:bg-sky-950/60 dark:text-sky-300 dark:ring-sky-900/50'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-200 dark:hover:border-slate-600 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span className="font-mono text-sm font-bold">{fmt.label}</span>
                      <span className="mt-0.5 text-[10px] opacity-70">{fmt.hint}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Quick Compression Redline Strip */}
            <div className="space-y-2.5 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/50">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  体积控制（可选）
                </span>
                <button
                  type="button"
                  onClick={() => setShowImageAdvanced((v) => !v)}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                >
                  <span>尺寸 / 画质 / EXIF</span>
                  {showImageAdvanced ? (
                    <ChevronUp className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateImageOptions(task.id, { compressionMode: 'preset', qualityPreset: 'hd' })
                  }
                  className={`rounded-lg border px-2.5 py-1 text-xs font-medium ${
                    task.imageOptions.compressionMode !== 'targetSize'
                      ? 'border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                  }`}
                >
                  高清原画质
                </button>
                {[
                  { kb: 200, label: '压至 < 200KB' },
                  { kb: 500, label: '压至 < 500KB' },
                  { kb: 1024, label: '压至 < 1MB' },
                  { kb: 2048, label: '压至 < 2MB' }
                ].map((preset) => {
                  const active =
                    task.imageOptions.compressionMode === 'targetSize' &&
                    task.imageOptions.targetSizeKB === preset.kb;
                  return (
                    <button
                      key={preset.kb}
                      type="button"
                      onClick={() =>
                        onUpdateImageOptions(task.id, {
                          compressionMode: 'targetSize',
                          targetSizeKB: preset.kb
                        })
                      }
                      className={`rounded-lg border px-2.5 py-1 font-mono text-xs font-medium ${
                        active
                          ? 'border-blue-600 bg-blue-600 text-white dark:border-sky-500 dark:bg-sky-500 dark:text-slate-950'
                          : 'border-slate-200 bg-white text-slate-600 hover:border-blue-300 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-sky-600'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>

              {showImageAdvanced && (
                <div className="mt-3 grid grid-cols-1 gap-3 border-t border-slate-200/80 pt-3 sm:grid-cols-2 dark:border-slate-800">
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                      自定义体积红线 (KB)
                    </label>
                    <input
                      type="number"
                      min={20}
                      max={20480}
                      value={task.imageOptions.targetSizeKB}
                      onChange={(e) =>
                        onUpdateImageOptions(task.id, {
                          compressionMode: 'targetSize',
                          targetSizeKB: Math.max(20, Number(e.target.value) || 200)
                        })
                      }
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                      最大边长限制
                    </label>
                    <select
                      value={task.imageOptions.maxDimension ?? 'orig'}
                      onChange={(e) =>
                        onUpdateImageOptions(task.id, {
                          maxDimension: e.target.value === 'orig' ? null : Number(e.target.value)
                        })
                      }
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    >
                      <option value="orig">保持原分辨率</option>
                      <option value="2560">限宽 2560px (2K)</option>
                      <option value="1920">限宽 1920px (1080P)</option>
                      <option value="1280">限宽 1280px (轻分享)</option>
                    </select>
                  </div>
                  <label className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50/60 px-3 py-2 sm:col-span-2 dark:border-emerald-800/60 dark:bg-emerald-950/40">
                    <span className="flex items-center gap-1.5 text-xs font-medium text-emerald-900 dark:text-emerald-300">
                      <Shield className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                      清除 EXIF 隐私信息（GPS 定位、相机型号、拍摄时间）
                    </span>
                    <input
                      type="checkbox"
                      checked={task.imageOptions.stripExif}
                      onChange={(e) =>
                        onUpdateImageOptions(task.id, { stripExif: e.target.checked })
                      }
                      className="h-4 w-4 accent-emerald-600"
                    />
                  </label>
                </div>
              )}
            </div>

            {task.status === 'done' && task.outputUrl && task.metadata.previewUrl ? (
              <CompareSlider
                originalUrl={task.metadata.previewUrl}
                compressedUrl={task.outputUrl}
                originalSize={task.originalSize}
                compressedSize={task.outputSize ?? task.originalSize}
              />
            ) : null}
          </>
        )}

        {/* ==================== AUDIO CONVERTER ==================== */}
        {task.category === 'audio' && (
          <>
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  选择要转换的目标音频格式
                </span>
                <span className="font-mono text-[11px] text-slate-400 dark:text-slate-500">
                  {task.ext.toUpperCase()} → {task.mediaOptions.audioFormat.toUpperCase()}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                {AUDIO_FORMATS.map((fmt) => {
                  const active = task.mediaOptions.audioFormat === fmt.ext;
                  return (
                    <button
                      key={fmt.ext}
                      type="button"
                      onClick={() =>
                        onUpdateMediaOptions(task.id, { mode: 'audio', audioFormat: fmt.ext })
                      }
                      className={`flex flex-col items-center rounded-xl border px-2 py-2.5 transition-all ${
                        active
                          ? 'border-fuchsia-600 bg-fuchsia-50/90 text-fuchsia-800 ring-2 ring-fuchsia-100 dark:border-fuchsia-500 dark:bg-fuchsia-950/60 dark:text-fuchsia-300 dark:ring-fuchsia-900/50'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-200 dark:hover:border-slate-600 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span className="font-mono text-sm font-bold">{fmt.label}</span>
                      <span className="mt-0.5 text-[10px] opacity-70">{fmt.hint}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/50">
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  音质码率：
                </span>
                {([192, 320] as const).map((br) => (
                  <button
                    key={br}
                    type="button"
                    onClick={() => onUpdateMediaOptions(task.id, { audioBitrate: br })}
                    className={`rounded-lg border px-2.5 py-1 font-mono text-xs font-medium ${
                      task.mediaOptions.audioBitrate === br
                        ? 'border-fuchsia-600 bg-fuchsia-600 text-white'
                        : 'border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {br} kbps
                  </button>
                ))}
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={task.mediaOptions.preserveTags}
                  onChange={(e) =>
                    onUpdateMediaOptions(task.id, { preserveTags: e.target.checked })
                  }
                  className="h-3.5 w-3.5 accent-fuchsia-600"
                />
                保留歌手/标题/封面标签
              </label>
            </div>

            {task.metadata.previewUrl && (
              <div className="rounded-xl border border-slate-200 bg-slate-900 p-3 dark:border-slate-700">
                <audio
                  src={task.outputUrl || task.metadata.previewUrl}
                  controls
                  className="w-full"
                />
              </div>
            )}
          </>
        )}

        {/* ==================== VIDEO CONVERTER ==================== */}
        {task.category === 'video' && (() => {
          const duration = task.metadata.duration || 4;
          const plan = calculateBitratePlan(task.mediaOptions.targetSizeMB, duration);
          const ffmpegCli = buildFfmpegCommand(task.name, task.mediaOptions, duration);

          return (
            <>
              <div className="space-y-2.5">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  选择要转换的格式或用途
                </span>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {(
                    [
                      { id: 'remux', title: '转为 MP4', hint: '通用兼容封装' },
                      { id: 'compress', title: '压进 25MB', hint: '微信直发瘦身' },
                      { id: 'gif', title: '转高清 GIF', hint: '调色板优化' },
                      { id: 'audio', title: '提取 MP3', hint: '剥离纯音频' }
                    ] as const
                  ).map((item) => {
                    const active = task.mediaOptions.mode === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => onUpdateMediaOptions(task.id, { mode: item.id })}
                        className={`flex flex-col items-start rounded-xl border p-3 text-left transition-all ${
                          active
                            ? 'border-violet-600 bg-violet-50/90 text-violet-900 ring-2 ring-violet-100 dark:border-violet-500 dark:bg-violet-950/60 dark:text-violet-200 dark:ring-violet-900/50'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-200 dark:hover:bg-slate-800'
                        }`}
                      >
                        <span className="text-xs font-bold">{item.title}</span>
                        <span className="mt-0.5 text-[10px] opacity-70">{item.hint}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {task.mediaOptions.mode === 'compress' && (
                <div className="space-y-2.5 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/50">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {[
                      { mb: 25, label: '微信直发 < 25MB' },
                      { mb: 10, label: '轻分享 < 10MB' },
                      { mb: 2, label: '极轻 < 2MB' }
                    ].map((p) => (
                      <button
                        key={p.mb}
                        type="button"
                        onClick={() => onUpdateMediaOptions(task.id, { targetSizeMB: p.mb })}
                        className={`rounded-lg border px-2.5 py-1 text-xs font-medium ${
                          task.mediaOptions.targetSizeMB === p.mb
                            ? 'border-violet-600 bg-violet-600 text-white'
                            : 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                    <div className="ml-auto flex items-center gap-1.5">
                      <span className="text-xs text-slate-500 dark:text-slate-400">自定义</span>
                      <input
                        type="number"
                        min={1}
                        max={500}
                        value={task.mediaOptions.targetSizeMB}
                        onChange={(e) =>
                          onUpdateMediaOptions(task.id, {
                            targetSizeMB: Math.max(1, Number(e.target.value) || 10)
                          })
                        }
                        className="w-16 rounded-lg border border-slate-200 bg-white px-2 py-1 font-mono text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      />
                      <span className="font-mono text-xs text-slate-500 dark:text-slate-400">MB</span>
                    </div>
                  </div>
                  <div className="font-mono text-[11px] text-slate-600 dark:text-slate-400">
                    自动码率分配：视频 {plan.videoKbps} kbps + 音频 {plan.audioKbps} kbps（总计{' '}
                    {plan.totalKbps} kbps）
                  </div>
                </div>
              )}

              {task.mediaOptions.mode === 'gif' && (
                <div className="space-y-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/50">
                  <div className="grid grid-cols-2 gap-3">
                    <label className="text-[11px] text-slate-600 dark:text-slate-400">
                      起始 {task.mediaOptions.gifStart.toFixed(1)}s
                      <input
                        type="range"
                        min={0}
                        max={Math.max(0.5, duration - 0.5)}
                        step={0.1}
                        value={task.mediaOptions.gifStart}
                        onChange={(e) => {
                          const start = Number(e.target.value);
                          onUpdateMediaOptions(task.id, {
                            gifStart: start,
                            gifEnd: Math.max(start + 0.4, task.mediaOptions.gifEnd)
                          });
                        }}
                        className="mt-1 w-full accent-violet-600"
                      />
                    </label>
                    <label className="text-[11px] text-slate-600 dark:text-slate-400">
                      结束 {task.mediaOptions.gifEnd.toFixed(1)}s
                      <input
                        type="range"
                        min={0.4}
                        max={Math.max(1, duration)}
                        step={0.1}
                        value={task.mediaOptions.gifEnd}
                        onChange={(e) =>
                          onUpdateMediaOptions(task.id, {
                            gifEnd: Math.max(task.mediaOptions.gifStart + 0.4, Number(e.target.value))
                          })
                        }
                        className="mt-1 w-full accent-violet-600"
                      />
                    </label>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs text-slate-500 dark:text-slate-400">宽度</span>
                      {([480, 720] as const).map((w) => (
                        <button
                          key={w}
                          type="button"
                          onClick={() => onUpdateMediaOptions(task.id, { gifWidth: w })}
                          className={`rounded-md border px-2 py-0.5 font-mono text-xs ${
                            task.mediaOptions.gifWidth === w
                              ? 'border-violet-600 bg-violet-600 text-white'
                              : 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                          }`}
                        >
                          {w}px
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs text-slate-500 dark:text-slate-400">帧率</span>
                      {([10, 15] as const).map((fps) => (
                        <button
                          key={fps}
                          type="button"
                          onClick={() => onUpdateMediaOptions(task.id, { gifFps: fps })}
                          className={`rounded-md border px-2 py-0.5 font-mono text-xs ${
                            task.mediaOptions.gifFps === fps
                              ? 'border-violet-600 bg-violet-600 text-white'
                              : 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                          }`}
                        >
                          {fps}fps
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {task.status === 'done' && task.outputUrl && task.outputName?.endsWith('.gif') ? (
                <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-900 dark:border-slate-700">
                  <img
                    src={task.outputUrl}
                    alt="生成的 GIF"
                    className="max-h-56 w-full object-contain"
                  />
                </div>
              ) : task.metadata.previewUrl ? (
                <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-950 dark:border-slate-700">
                  <video
                    src={task.outputUrl || task.metadata.previewUrl}
                    controls
                    className="max-h-52 w-full"
                  />
                </div>
              ) : null}

              <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-950/50">
                <button
                  type="button"
                  onClick={() => setShowFfmpegCli((v) => !v)}
                  className="flex w-full items-center justify-between px-3 py-2 text-[11px] font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                >
                  <span className="flex items-center gap-1.5">
                    <Terminal className="h-3.5 w-3.5" />
                    查看等效 FFmpeg 命令
                  </span>
                  <span>{showFfmpegCli ? '收起' : '展开'}</span>
                </button>
                {showFfmpegCli && (
                  <pre className="overflow-x-auto border-t border-slate-200 bg-slate-900 p-3 font-mono text-[10px] leading-relaxed text-sky-300 dark:border-slate-800">
                    {ffmpegCli}
                  </pre>
                )}
              </div>
            </>
          );
        })()}

        {/* ==================== PDF CONVERTER ==================== */}
        {task.category === 'pdf' && (
          <>
            <div className="space-y-2.5">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                选择要转换的格式或处理操作
              </span>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {(
                  [
                    { id: 'toWord', title: 'PDF 转 Word', hint: '导出 .docx' },
                    { id: 'toImages', title: 'PDF 转图片', hint: '逐页 PNG/JPG' },
                    { id: 'compress', title: 'PDF 瘦身', hint: '扫描件压缩' },
                    { id: 'organize', title: '页管理', hint: '旋转/删页/排序' }
                  ] as const
                ).map((item) => {
                  const active = task.pdfOptions.mode === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onUpdatePdfOptions(task.id, { mode: item.id })}
                      className={`flex flex-col items-start rounded-xl border p-3 text-left transition-all ${
                        active
                          ? 'border-rose-600 bg-rose-50/90 text-rose-900 ring-2 ring-rose-100 dark:border-rose-500 dark:bg-rose-950/60 dark:text-rose-200 dark:ring-rose-900/50'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-200 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span className="text-xs font-bold">{item.title}</span>
                      <span className="mt-0.5 text-[10px] opacity-70">{item.hint}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {task.pdfOptions.mode === 'toWord' && (
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 text-xs leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-300">
                在浏览器本地解析 PDF 文本段落并直接封装为标准{' '}
                <code className="rounded bg-white px-1.5 py-0.5 font-mono text-[11px] text-slate-800 dark:bg-slate-800 dark:text-slate-200">
                  .docx
                </code>{' '}
                文档，支持 Word / WPS 直接编辑，全程零上传。
              </div>
            )}

            {task.pdfOptions.mode === 'toImages' && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/50">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs text-slate-600 dark:text-slate-400">图片格式：</span>
                  {(
                    [
                      { id: 'image/png', label: 'PNG' },
                      { id: 'image/jpeg', label: 'JPG' }
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => onUpdatePdfOptions(task.id, { exportImageFormat: f.id })}
                      className={`rounded-lg border px-2.5 py-1 font-mono text-xs ${
                        task.pdfOptions.exportImageFormat === f.id
                          ? 'border-rose-600 bg-rose-600 text-white'
                          : 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-xs text-slate-600 dark:text-slate-400">清晰度：</span>
                  {([150, 200, 300] as const).map((dpi) => (
                    <button
                      key={dpi}
                      type="button"
                      onClick={() => onUpdatePdfOptions(task.id, { exportDpi: dpi })}
                      className={`rounded-lg border px-2 py-1 font-mono text-xs ${
                        task.pdfOptions.exportDpi === dpi
                          ? 'border-rose-600 bg-rose-600 text-white'
                          : 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {dpi} DPI
                    </button>
                  ))}
                </div>
              </div>
            )}

            {task.pdfOptions.mode === 'compress' && (
              <div className="space-y-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/50">
                {task.metadata.isVectorPdf && (
                  <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-300">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                    <span>
                      检测到该文档为纯文字紧凑型 PDF，建议优先保留矢量清晰度，避免栅格化压缩。
                    </span>
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs text-slate-600 dark:text-slate-400">目标体积红线：</span>
                  {[2, 5, 10].map((mb) => (
                    <button
                      key={mb}
                      type="button"
                      onClick={() => onUpdatePdfOptions(task.id, { targetSizeMB: mb })}
                      className={`rounded-lg border px-2.5 py-1 font-mono text-xs font-medium ${
                        task.pdfOptions.targetSizeMB === mb
                          ? 'border-rose-600 bg-rose-600 text-white'
                          : 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      &lt; {mb} MB
                    </button>
                  ))}
                </div>
              </div>
            )}

            {task.pdfOptions.mode === 'organize' && (
              <PdfPageManager
                pages={task.pdfOptions.pages}
                onChange={(pages) => onUpdatePdfOptions(task.id, { pages })}
              />
            )}
          </>
        )}

        {/* ==================== OFFICE TO PDF CONVERTER ==================== */}
        {task.category === 'office' && (
          <>
            <div className="flex items-center justify-between rounded-xl border border-emerald-200/90 bg-emerald-50/60 px-4 py-3 dark:border-emerald-800/70 dark:bg-emerald-950/40">
              <div className="flex items-center gap-2.5">
                <span className="rounded-lg bg-white px-2 py-1 font-mono text-xs font-bold uppercase text-slate-700 shadow-2xs dark:bg-slate-800 dark:text-slate-200">
                  .{task.ext}
                </span>
                <ArrowRight className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                <span className="rounded-lg bg-emerald-600 px-2.5 py-1 font-mono text-xs font-bold text-white shadow-2xs">
                  .PDF
                </span>
                <span className="text-xs font-medium text-emerald-900 dark:text-emerald-200">
                  高保真 Word / Office 转 PDF
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowOfficeEngines((v) => !v)}
                className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:underline dark:text-emerald-400"
              >
                <span>切换引擎</span>
                {showOfficeEngines ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </button>
            </div>

            {showOfficeEngines && (
              <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/50">
                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                  <span>三层智能引擎路由</span>
                  <button
                    type="button"
                    onClick={onOpenDrawer}
                    className="font-medium text-blue-600 hover:underline dark:text-sky-400"
                  >
                    管理节点与离线包 →
                  </button>
                </div>
                {(
                  [
                    {
                      id: 'auto',
                      title: '智能自动路由（推荐）',
                      desc: '在线优先无痕容器加速，离线自动回落本地渲染',
                      Icon: Sparkles
                    },
                    {
                      id: 'online',
                      title: '在线无痕容器加速 (Gotenberg)',
                      desc: `${settings.gatewayUrl} · 1~3秒高保真 · 内存即焚`,
                      Icon: CloudLightning
                    },
                    {
                      id: 'offline-wasm',
                      title: '离线高保真 (ZetaJS WASM)',
                      desc: '断网调用浏览器缓存 LibreOffice 引擎',
                      Icon: Cpu
                    },
                    {
                      id: 'local-preview',
                      title: '零依赖本地矢量兜底 (docx-preview)',
                      desc: '纯前端即时排版渲染并支持一键打印 PDF',
                      Icon: FileCode2
                    }
                  ] as const
                ).map((item) => {
                  const active = task.officeOptions.preferredEngine === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onUpdateOfficeOptions(task.id, { preferredEngine: item.id })}
                      className={`flex w-full items-center gap-2.5 rounded-lg border px-3 py-2 text-left transition-all ${
                        active
                          ? 'border-emerald-600 bg-white shadow-2xs dark:border-emerald-500 dark:bg-slate-900'
                          : 'border-slate-200/80 bg-white/70 hover:bg-white dark:border-slate-800 dark:bg-slate-900/50 dark:hover:bg-slate-900'
                      }`}
                    >
                      <item.Icon
                        className={`h-4 w-4 shrink-0 ${
                          active ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'
                        }`}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                          {item.title}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {item.desc}
                        </div>
                      </div>
                      {active && (
                        <Check className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {task.ext === 'docx' && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400">
                    <Eye className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                    实时文档预览
                  </span>
                  {task.status === 'done' && task.outputBlob && task.outputName?.endsWith('.html') && (
                    <button
                      type="button"
                      onClick={async () => {
                        const { printDocxAsVectorPdf } = await import('../engines/officeEngine');
                        printDocxAsVectorPdf(task.outputBlob!);
                      }}
                      className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-emerald-700"
                    >
                      <Printer className="h-3 w-3" />
                      矢量打印 / 另存 PDF
                    </button>
                  )}
                </div>
                <div
                  ref={docxRef}
                  className="transdock-docx-preview max-h-60 overflow-auto rounded-xl border border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
            )}
          </>
        )}

        {/* Primary Action & Result Download Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
          {task.status === 'done' && task.outputBlob ? (
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              <div className="min-w-0">
                <div className="truncate text-xs font-semibold text-emerald-900 dark:text-emerald-300">
                  已生成：{task.outputName}
                </div>
                <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  <span>{formatBytes(task.originalSize)}</span>
                  <span>→</span>
                  <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                    {formatBytes(task.outputSize ?? task.outputBlob.size)}
                  </span>
                  {savingsPct !== null && savingsPct > 0 && (
                    <span className="rounded bg-emerald-100 px-1.5 py-0.2 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300">
                      节省 {savingsPct}%
                    </span>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="text-xs text-slate-400 dark:text-slate-500">
              纯本地浏览器沙箱运行，文件不上传服务器
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isRunning}
              onClick={() => onRunTask(task.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold shadow-xs transition-all disabled:opacity-50 ${
                task.status === 'done'
                  ? 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                  : 'bg-slate-900 text-white hover:bg-blue-600 dark:bg-blue-600 dark:hover:bg-blue-500'
              }`}
            >
              {isRunning ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Play className="h-3.5 w-3.5 fill-current" />
              )}
              <span>{task.status === 'done' ? `重新${header.cta}` : header.cta}</span>
            </button>

            {task.status === 'done' && task.outputBlob && task.category === 'image' && onCopyImage && (
              <button
                type="button"
                onClick={handleCopyClick}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 shadow-xs transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-sky-500 dark:hover:bg-sky-950/50 dark:hover:text-sky-300"
              >
                {copiedId === task.id ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span className="text-emerald-700 dark:text-emerald-400">已复制</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>复制图片</span>
                  </>
                )}
              </button>
            )}

            {task.status === 'done' && task.outputBlob && (
              <button
                type="button"
                onClick={() => onDownloadTask(task)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-emerald-700"
              >
                <Download className="h-3.5 w-3.5" />
                下载文件
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
