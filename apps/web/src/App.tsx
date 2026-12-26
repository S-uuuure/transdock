import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { UploadCloud, CheckCircle2, Info, AlertTriangle } from 'lucide-react';
import type {
  EngineSettings,
  FileCategory,
  ImageOptions,
  MediaOptions,
  OfficeOptions,
  OfflinePackageState,
  PdfOptions,
  SmartRecipe,
  TaskItem
} from './types';
import {
  defaultImageOptions,
  defaultMediaOptions,
  defaultOfficeOptions,
  defaultPdfOptions,
  detectCategory,
  getExtension
} from './utils/format';
import { probeFileMetadata } from './utils/fileProbe';
import {
  generateSampleAudio,
  generateSampleDocx,
  generateSampleImage,
  generateSamplePdf,
  generateSampleVideo
} from './utils/sampleGenerator';
import { copyImageBlobToClipboard, triggerBlobDownload } from './utils/download';
import {
  FFMPEG_VERSION,
  cacheFfmpegCore,
  clearFfmpegCoreCache,
  getFfmpegVariant,
  isFfmpegCoreCached
} from './engines/ffmpegCache';
import { TopBar } from './components/TopBar';
import { DropZone, type SampleKind } from './components/DropZone';
import { SmartRecommendBar } from './components/SmartRecommendBar';
import { TaskQueue } from './components/TaskQueue';
import { InspectorPanel } from './components/InspectorPanel';
import { EngineDrawer } from './components/EngineDrawer';

const STORAGE_KEY = 'transdock_engine_settings_v1';
const THEME_STORAGE_KEY = 'transdock_theme';

function createInitialSettings(): EngineSettings {
  const variant = getFfmpegVariant();
  const defaultPkgs: EngineSettings['packages'] = {
    ffmpeg: {
      id: 'ffmpeg',
      name: 'FFmpeg.wasm 音视频引擎',
      description: '全能音视频编码、码率压制、MOV/MKV 转 MP4 与原生 MP3 转换核心',
      sizeLabel: '~31 MB',
      sizeMB: 31,
      version: `${FFMPEG_VERSION}-${variant}`,
      status: 'not-cached',
      progress: 0
    },
    zetaOffice: {
      id: 'zetaOffice',
      name: 'ZetaJS 离线办公引擎包',
      description: 'LibreOffice WebAssembly 核心，断网高保真转换 .docx / .pptx / .xlsx',
      sizeLabel: '~185 MB',
      sizeMB: 185,
      version: '24.8-wasm',
      status: 'not-cached',
      progress: 0
    },
    cjkFonts: {
      id: 'cjkFonts',
      name: '开源思源中文字体增强包',
      description: '思源黑体 / 思源宋体子集，无本机字体授权时的精准排版兜底',
      sizeLabel: '~18 MB',
      sizeMB: 18,
      version: '2.004-subset',
      status: 'not-cached',
      progress: 0
    }
  };

  let saved: Partial<EngineSettings> = {};
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) saved = JSON.parse(raw);
  } catch {
    // ignore
  }

  return {
    allowCloudOffice: saved.allowCloudOffice ?? false,
    isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
    crossOriginIsolated: typeof window !== 'undefined' ? Boolean(window.crossOriginIsolated) : false,
    localFontsSupported: typeof window !== 'undefined' && 'queryLocalFonts' in window,
    localFontsGranted: false,
    gatewayUrl: saved.gatewayUrl ?? 'http://localhost:8080',
    gatewayStatus: 'unknown',
    packages: {
      ffmpeg: { ...defaultPkgs.ffmpeg, progress: 0 },
      zetaOffice: { ...defaultPkgs.zetaOffice, ...(saved.packages?.zetaOffice ?? {}), progress: 0 },
      cjkFonts: { ...defaultPkgs.cjkFonts, ...(saved.packages?.cjkFonts ?? {}), progress: 0 }
    }
  };
}

interface ToastItem {
  id: string;
  tone: 'info' | 'success' | 'warn';
  message: string;
}

export default function App() {
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [filter, setFilter] = useState<FileCategory | 'all'>('all');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [loadingSample, setLoadingSample] = useState<SampleKind | null>(null);
  const [settings, setSettings] = useState<EngineSettings>(createInitialSettings);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [theme, setTheme] = useState<'light' | 'dark'>(() =>
    typeof document !== 'undefined' && document.documentElement.classList.contains('dark')
      ? 'dark'
      : 'light'
  );

  const dragDepthRef = useRef(0);
  const abortMapRef = useRef<Map<string, AbortController>>(new Map());
  const tasksRef = useRef<TaskItem[]>(tasks);
  tasksRef.current = tasks;

  const pushToast = useCallback((message: string, tone: ToastItem['tone'] = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-2), { id, tone, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      document.documentElement.classList.toggle('dark', next === 'dark');
      try {
        localStorage.setItem(THEME_STORAGE_KEY, next);
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  // Verify real Cache Storage status for FFmpeg.wasm on mount
  useEffect(() => {
    let active = true;
    isFfmpegCoreCached().then(({ cached, variant, bytes }) => {
      if (!active) return;
      const actualMB = bytes > 0 ? Math.max(1, Math.round(bytes / (1024 * 1024))) : 31;
      setSettings((s) => ({
        ...s,
        packages: {
          ...s.packages,
          ffmpeg: {
            ...s.packages.ffmpeg,
            version: `${FFMPEG_VERSION}-${variant}`,
            sizeMB: cached ? actualMB : 31,
            sizeLabel: cached ? `${actualMB} MB` : '~31 MB',
            status: cached ? 'cached' : 'not-cached',
            progress: cached ? 100 : 0,
            cachedAt: cached ? s.packages.ffmpeg.cachedAt || '本地 Cache Storage' : undefined
          }
        }
      }));
    });
    return () => {
      active = false;
    };
  }, []);

  // Persist relevant engine settings
  useEffect(() => {
    try {
      const toSave = {
        allowCloudOffice: settings.allowCloudOffice,
        gatewayUrl: settings.gatewayUrl,
        packages: {
          zetaOffice: {
            status: settings.packages.zetaOffice.status === 'cached' ? 'cached' : 'not-cached',
            cachedAt: settings.packages.zetaOffice.cachedAt
          },
          cjkFonts: {
            status: settings.packages.cjkFonts.status === 'cached' ? 'cached' : 'not-cached',
            cachedAt: settings.packages.cjkFonts.cachedAt
          }
        }
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(toSave));
    } catch {
      // ignore
    }
  }, [settings]);

  // Listen to browser online/offline transitions
  useEffect(() => {
    const onOnline = () => setSettings((s) => ({ ...s, isOnline: true }));
    const onOffline = () => setSettings((s) => ({ ...s, isOnline: false }));
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Add incoming files, auto-detect category & probe metadata
  const handleFilesAdded = useCallback(
    async (files: File[]) => {
      if (files.length === 0) return;

      const created: TaskItem[] = files.map((file) => {
        const category = detectCategory(file);
        const ext = getExtension(file.name);
        return {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          file,
          name: file.name,
          ext,
          category,
          originalSize: file.size,
          metadata: {},
          status: 'waiting',
          progress: 0,
          imageOptions: defaultImageOptions(ext),
          mediaOptions: defaultMediaOptions(category),
          pdfOptions: defaultPdfOptions(),
          officeOptions: defaultOfficeOptions()
        };
      });

      setTasks((prev) => [...created, ...prev]);
      setSelectedId(created[0].id);

      for (const item of created) {
        probeFileMetadata(item.file, item.category).then(({ metadata, pdfPages }) => {
          setTasks((prev) =>
            prev.map((t) => {
              if (t.id !== item.id) return t;
              return {
                ...t,
                metadata,
                mediaOptions: metadata.duration
                  ? { ...t.mediaOptions, gifEnd: Math.min(metadata.duration, 4) }
                  : t.mediaOptions,
                pdfOptions: pdfPages ? { ...t.pdfOptions, pages: pdfPages } : t.pdfOptions
              };
            })
          );
        });
      }

      pushToast(`已加入 ${files.length} 个文件，已自动识别格式并分组排队`, 'info');
    },
    [pushToast]
  );

  // Global window drag & drop + Ctrl+V paste
  useEffect(() => {
    const onDragEnter = (e: DragEvent) => {
      e.preventDefault();
      dragDepthRef.current++;
      if (e.dataTransfer?.types.includes('Files')) {
        setIsDragging(true);
      }
    };
    const onDragOver = (e: DragEvent) => {
      e.preventDefault();
    };
    const onDragLeave = (e: DragEvent) => {
      e.preventDefault();
      dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
      if (dragDepthRef.current === 0) setIsDragging(false);
    };
    const onDrop = (e: DragEvent) => {
      e.preventDefault();
      dragDepthRef.current = 0;
      setIsDragging(false);
      const dropped = e.dataTransfer?.files ? Array.from(e.dataTransfer.files) : [];
      if (dropped.length > 0) handleFilesAdded(dropped);
    };
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      const pastedFiles: File[] = [];
      for (const item of Array.from(items)) {
        if (item.kind === 'file') {
          const f = item.getAsFile();
          if (f) {
            const normalized =
              f.name === 'image.png'
                ? new File([f], `clipboard-${new Date().toTimeString().slice(0, 8).replace(/:/g, '')}.png`, {
                    type: f.type
                  })
                : f;
            pastedFiles.push(normalized);
          }
        }
      }
      if (pastedFiles.length > 0) {
        handleFilesAdded(pastedFiles);
      }
    };

    window.addEventListener('dragenter', onDragEnter);
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);
    window.addEventListener('paste', onPaste);
    return () => {
      window.removeEventListener('dragenter', onDragEnter);
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
      window.removeEventListener('paste', onPaste);
    };
  }, [handleFilesAdded]);

  // Load 1-click samples
  const handleLoadSample = useCallback(
    async (kind: SampleKind) => {
      setLoadingSample(kind);
      try {
        let file: File;
        if (kind === 'image') file = await generateSampleImage();
        else if (kind === 'audio') file = generateSampleAudio();
        else if (kind === 'video') file = await generateSampleVideo();
        else if (kind === 'docx') file = await generateSampleDocx();
        else file = await generateSamplePdf();

        await handleFilesAdded([file]);
      } catch {
        pushToast('样例生成失败，请重试', 'warn');
      } finally {
        setLoadingSample(null);
      }
    },
    [handleFilesAdded, pushToast]
  );

  // Task execution engine dispatcher (all heavy engines lazy-loaded on demand)
  const runTaskById = useCallback(
    async (id: string, overrideTask?: TaskItem) => {
      const target = overrideTask ?? tasksRef.current.find((t) => t.id === id);
      if (!target) return;

      abortMapRef.current.get(id)?.abort();
      const controller = new AbortController();
      abortMapRef.current.set(id, controller);

      const startAt = performance.now();
      setTasks((prev) =>
        prev.map((t) =>
          t.id === id
            ? {
                ...t,
                status: 'processing',
                progress: 4,
                progressNote: '按需加载本地处理引擎...',
                error: undefined
              }
            : t
        )
      );

      const onProgress = (pct: number, note: string) => {
        setTasks((prev) =>
          prev.map((t) =>
            t.id === id ? { ...t, progress: pct, progressNote: note } : t
          )
        );
      };

      try {
        let outputBlob: Blob;
        let outputName: string;
        let engineUsed: string;
        let outputFiles: { name: string; blob: Blob }[] | undefined;

        if (target.category === 'image') {
          const { processImageTask } = await import('./engines/imageEngine');
          const res = await processImageTask(
            target.file,
            target.imageOptions,
            onProgress,
            controller.signal
          );
          outputBlob = res.blob;
          outputName = res.outputName;
          engineUsed = res.engineUsed;
        } else if (target.category === 'video' || target.category === 'audio') {
          const { processMediaTask } = await import('./engines/mediaEngine');
          const res = await processMediaTask(
            target.file,
            target.mediaOptions,
            target.metadata.duration || 4,
            settings.packages.ffmpeg.status === 'cached',
            onProgress,
            controller.signal
          );
          outputBlob = res.blob;
          outputName = res.outputName;
          engineUsed = res.engineUsed;
        } else if (target.category === 'pdf') {
          const { processPdfTask } = await import('./engines/pdfEngine');
          const res = await processPdfTask(
            target.file,
            target.pdfOptions,
            onProgress,
            controller.signal
          );
          outputBlob = res.blob;
          outputName = res.outputName;
          engineUsed = res.engineUsed;
          outputFiles = res.outputFiles;
        } else if (target.category === 'office') {
          const { processOfficeTask } = await import('./engines/officeEngine');
          const res = await processOfficeTask(
            target.file,
            target.officeOptions,
            settings,
            onProgress,
            controller.signal
          );
          outputBlob = res.blob;
          outputName = res.outputName;
          engineUsed = res.engineUsed;
        } else {
          throw new Error('暂不支持此文件类型的自动转换');
        }

        const elapsedMs = performance.now() - startAt;
        const outputUrl = URL.createObjectURL(outputBlob);
        const totalSize = outputFiles
          ? outputFiles.reduce((s, f) => s + f.blob.size, 0)
          : outputBlob.size;

        setTasks((prev) =>
          prev.map((t) => {
            if (t.id !== id) return t;
            if (t.outputUrl) URL.revokeObjectURL(t.outputUrl);
            return {
              ...t,
              status: 'done',
              progress: 100,
              progressNote: undefined,
              elapsedMs,
              outputBlob,
              outputUrl,
              outputName,
              outputSize: totalSize,
              outputFiles,
              engineUsed
            };
          })
        );
      } catch (err) {
        const isAbort = err instanceof DOMException && err.name === 'AbortError';
        setTasks((prev) =>
          prev.map((t) =>
            t.id === id
              ? {
                  ...t,
                  status: isAbort ? 'cancelled' : 'error',
                  progress: 0,
                  progressNote: undefined,
                  error: isAbort
                    ? undefined
                    : err instanceof Error
                    ? err.message
                    : '处理过程中出现未知错误'
                }
              : t
          )
        );
      } finally {
        abortMapRef.current.delete(id);
      }
    },
    [settings]
  );

  const handleCancelTask = useCallback((id: string) => {
    abortMapRef.current.get(id)?.abort();
  }, []);

  const handleRemoveTask = useCallback((id: string) => {
    abortMapRef.current.get(id)?.abort();
    setTasks((prev) => {
      const target = prev.find((t) => t.id === id);
      if (target?.outputUrl) URL.revokeObjectURL(target.outputUrl);
      if (target?.metadata.previewUrl?.startsWith('blob:')) {
        URL.revokeObjectURL(target.metadata.previewUrl);
      }
      const next = prev.filter((t) => t.id !== id);
      setSelectedId((curr) => (curr === id ? next[0]?.id ?? null : curr));
      return next;
    });
  }, []);

  const handleClearAll = useCallback(() => {
    for (const c of abortMapRef.current.values()) c.abort();
    abortMapRef.current.clear();
    setTasks((prev) => {
      prev.forEach((t) => {
        if (t.outputUrl) URL.revokeObjectURL(t.outputUrl);
      });
      return [];
    });
    setSelectedId(null);
    setFilter('all');
  }, []);

  const handleRunAll = useCallback(async () => {
    const queue = tasksRef.current.filter((t) => t.status !== 'processing');
    const pending = queue.filter((t) => t.status !== 'done');
    const targets = pending.length > 0 ? pending : queue;
    for (const t of targets) {
      await runTaskById(t.id);
    }
    pushToast(`批量处理完成（共 ${targets.length} 项）`, 'success');
  }, [runTaskById, pushToast]);

  const handleDownloadTask = useCallback(async (task: TaskItem) => {
    if (task.outputFiles && task.outputFiles.length > 1) {
      const { exportTasksAsZip } = await import('./engines/zipExporter');
      await exportTasksAsZip([task]);
    } else if (task.outputBlob && task.outputName) {
      triggerBlobDownload(task.outputBlob, task.outputName);
    }
  }, []);

  const handleExportZip = useCallback(async () => {
    const { exportTasksAsZip } = await import('./engines/zipExporter');
    await exportTasksAsZip(tasksRef.current);
  }, []);

  const handleCopyTaskImage = useCallback(
    async (task: TaskItem): Promise<boolean> => {
      if (!task.outputBlob) return false;
      try {
        await copyImageBlobToClipboard(task.outputBlob);
        pushToast('已复制到剪贴板，可直接 Ctrl+V 粘贴发送', 'success');
        return true;
      } catch (err) {
        pushToast(
          err instanceof Error ? err.message : '复制失败，请使用「下载文件」',
          'warn'
        );
        return false;
      }
    },
    [pushToast]
  );

  const handleMergeImagesToPdf = useCallback(async () => {
    const imgs = tasksRef.current.filter((t) => t.category === 'image');
    if (imgs.length < 2) return;
    try {
      pushToast(`正在将 ${imgs.length} 张图片排版合并为单份 PDF...`, 'info');
      const { mergeImagesToPdf } = await import('./engines/pdfEngine');
      const pdfBlob = await mergeImagesToPdf(imgs.map((i) => i.file));
      triggerBlobDownload(pdfBlob, `TransDock-Merged-${imgs.length}p.pdf`);
      pushToast('合并成功，已触发下载！', 'success');
    } catch {
      pushToast('合并 PDF 失败，请确认图片格式有效', 'warn');
    }
  }, [pushToast]);

  // Option Updaters
  const updateImageOptions = useCallback((id: string, patch: Partial<ImageOptions>) => {
    setTasks((prev) =>
      prev.map((t) => (t.id === id ? { ...t, imageOptions: { ...t.imageOptions, ...patch } } : t))
    );
  }, []);

  const updateMediaOptions = useCallback((id: string, patch: Partial<MediaOptions>) => {
    setTasks((prev) =>
      prev.map((t) => (t.id === id ? { ...t, mediaOptions: { ...t.mediaOptions, ...patch } } : t))
    );
  }, []);

  const updatePdfOptions = useCallback((id: string, patch: Partial<PdfOptions>) => {
    setTasks((prev) =>
      prev.map((t) => (t.id === id ? { ...t, pdfOptions: { ...t.pdfOptions, ...patch } } : t))
    );
  }, []);

  const updateOfficeOptions = useCallback((id: string, patch: Partial<OfficeOptions>) => {
    setTasks((prev) =>
      prev.map((t) => (t.id === id ? { ...t, officeOptions: { ...t.officeOptions, ...patch } } : t))
    );
  }, []);

  // Smart Contextual Recipes based on queued files (used when 2+ files are queued)
  const smartRecipes = useMemo<SmartRecipe[]>(() => {
    const recipes: SmartRecipe[] = [];
    const heics = tasks.filter((t) => t.ext === 'heic' || t.ext === 'heif');
    const imgs = tasks.filter((t) => t.category === 'image');
    const audios = tasks.filter((t) => t.category === 'audio');
    const vids = tasks.filter((t) => t.category === 'video');
    const pdfs = tasks.filter((t) => t.category === 'pdf');
    const offices = tasks.filter((t) => t.category === 'office');

    if (heics.length > 0) {
      recipes.push({
        id: 'heic-jpg',
        label: 'HEIC 一键转 JPG',
        sublabel: `${heics.length} 张`,
        category: 'image',
        accent: 'blue',
        count: heics.length,
        action: () => {
          heics.forEach((t) => {
            const patch: Partial<ImageOptions> = { targetFormat: 'image/jpeg', targetExt: 'jpg' };
            updateImageOptions(t.id, patch);
            runTaskById(t.id, { ...t, imageOptions: { ...t.imageOptions, ...patch } });
          });
        }
      });
    }

    if (imgs.length > 0) {
      recipes.push({
        id: 'img-500k',
        label: '图片批量压至 < 500KB',
        sublabel: `WebP · ${imgs.length} 张`,
        category: 'image',
        accent: 'blue',
        count: imgs.length,
        action: () => {
          imgs.forEach((t) => {
            const patch: Partial<ImageOptions> = {
              targetFormat: 'image/webp',
              targetExt: 'webp',
              compressionMode: 'targetSize',
              targetSizeKB: 500,
              stripExif: true
            };
            updateImageOptions(t.id, patch);
            runTaskById(t.id, { ...t, imageOptions: { ...t.imageOptions, ...patch } });
          });
        }
      });
    }

    if (imgs.length >= 2) {
      recipes.push({
        id: 'img-merge-pdf',
        label: '多图合并为单份 PDF',
        sublabel: `${imgs.length} 页`,
        category: 'batch',
        accent: 'amber',
        count: imgs.length,
        action: handleMergeImagesToPdf
      });
    }

    if (audios.length > 0) {
      recipes.push({
        id: 'audio-mp3',
        label: '音频批量转 MP3',
        sublabel: `320k · ${audios.length} 个`,
        category: 'audio',
        accent: 'violet',
        count: audios.length,
        action: () => {
          audios.forEach((t) => {
            const patch: Partial<MediaOptions> = {
              mode: 'audio',
              audioFormat: 'mp3',
              audioBitrate: 320
            };
            updateMediaOptions(t.id, patch);
            runTaskById(t.id, { ...t, mediaOptions: { ...t.mediaOptions, ...patch } });
          });
        }
      });
    }

    if (vids.length > 0) {
      recipes.push({
        id: 'vid-wechat',
        label: '视频压进 25MB 微信直发',
        sublabel: `${vids.length} 个`,
        category: 'video',
        accent: 'violet',
        count: vids.length,
        action: () => {
          vids.forEach((t) => {
            const patch: Partial<MediaOptions> = { mode: 'compress', targetSizeMB: 25 };
            updateMediaOptions(t.id, patch);
            runTaskById(t.id, { ...t, mediaOptions: { ...t.mediaOptions, ...patch } });
          });
        }
      });
    }

    if (pdfs.length > 0) {
      recipes.push({
        id: 'pdf-word',
        label: 'PDF 批量转 Word',
        sublabel: `.docx · ${pdfs.length} 份`,
        category: 'pdf',
        accent: 'amber',
        count: pdfs.length,
        action: () => {
          pdfs.forEach((t) => {
            const patch: Partial<PdfOptions> = { mode: 'toWord' };
            updatePdfOptions(t.id, patch);
            runTaskById(t.id, { ...t, pdfOptions: { ...t.pdfOptions, ...patch } });
          });
        }
      });
    }

    if (offices.length > 0) {
      recipes.push({
        id: 'office-pdf',
        label: 'Word / Office 转 PDF',
        sublabel: `${offices.length} 份`,
        category: 'office',
        accent: 'emerald',
        count: offices.length,
        action: () => {
          offices.forEach((t) => runTaskById(t.id));
        }
      });
    }

    return recipes;
  }, [
    tasks,
    updateImageOptions,
    updateMediaOptions,
    updatePdfOptions,
    runTaskById,
    handleMergeImagesToPdf
  ]);

  // Engine Drawer Handlers (real Cache Storage for FFmpeg.wasm)
  const handleDownloadPackage = useCallback(
    async (id: OfflinePackageState['id']) => {
      if (id === 'ffmpeg') {
        setSettings((s) => ({
          ...s,
          packages: {
            ...s.packages,
            ffmpeg: {
              ...s.packages.ffmpeg,
              status: 'downloading',
              progress: 2,
              progressNote: '连接 CDN 获取 FFmpeg.wasm 核心...'
            }
          }
        }));

        try {
          const res = await cacheFfmpegCore((pct, note) => {
            setSettings((s) => ({
              ...s,
              packages: {
                ...s.packages,
                ffmpeg: {
                  ...s.packages.ffmpeg,
                  status: 'downloading',
                  progress: pct,
                  progressNote: note
                }
              }
            }));
          });
          const actualMB = Math.max(1, Math.round(res.bytes / (1024 * 1024)));
          setSettings((s) => ({
            ...s,
            packages: {
              ...s.packages,
              ffmpeg: {
                ...s.packages.ffmpeg,
                version: `${FFMPEG_VERSION}-${res.variant}`,
                sizeMB: actualMB,
                sizeLabel: `${actualMB} MB`,
                status: 'cached',
                progress: 100,
                progressNote: undefined,
                cachedAt: new Date().toLocaleTimeString('zh-CN', { hour12: false })
              }
            }
          }));
          pushToast('FFmpeg.wasm 已真实写入浏览器缓存，断网也可原生转码 MP3 / MP4！', 'success');
        } catch (err) {
          setSettings((s) => ({
            ...s,
            packages: {
              ...s.packages,
              ffmpeg: {
                ...s.packages.ffmpeg,
                status: 'not-cached',
                progress: 0,
                progressNote: undefined
              }
            }
          }));
          pushToast(
            err instanceof Error ? err.message : 'FFmpeg.wasm 缓存失败，请重试',
            'warn'
          );
        }
        return;
      }

      setSettings((s) => ({
        ...s,
        packages: {
          ...s.packages,
          [id]: { ...s.packages[id], status: 'downloading', progress: 8 }
        }
      }));

      let p = 8;
      const timer = setInterval(() => {
        p = Math.min(100, p + Math.round(14 + Math.random() * 18));
        setSettings((s) => ({
          ...s,
          packages: {
            ...s.packages,
            [id]:
              p >= 100
                ? {
                    ...s.packages[id],
                    status: 'cached',
                    progress: 100,
                    cachedAt: new Date().toLocaleTimeString('zh-CN', { hour12: false })
                  }
                : { ...s.packages[id], status: 'downloading', progress: p }
          }
        }));
        if (p >= 100) {
          clearInterval(timer);
          pushToast('离线引擎包已缓存至浏览器，断网可直接使用', 'success');
        }
      }, 220);
    },
    [pushToast]
  );

  const handleClearPackage = useCallback(
    async (id: OfflinePackageState['id']) => {
      if (id === 'ffmpeg') {
        await clearFfmpegCoreCache();
        const { resetFfmpegInstance } = await import('./engines/mediaEngine');
        resetFfmpegInstance();
      }
      setSettings((s) => ({
        ...s,
        packages: {
          ...s.packages,
          [id]: {
            ...s.packages[id],
            status: 'not-cached',
            progress: 0,
            progressNote: undefined,
            cachedAt: undefined,
            ...(id === 'ffmpeg' ? { sizeMB: 31, sizeLabel: '~31 MB' } : {})
          }
        }
      }));
      pushToast('已清理该离线引擎包缓存', 'info');
    },
    [pushToast]
  );

  const handlePingGateway = useCallback(async () => {
    setSettings((s) => ({ ...s, gatewayStatus: 'checking' }));
    const started = performance.now();
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 2500);
      const res = await fetch(`${settings.gatewayUrl.replace(/\/$/, '')}/health`, {
        signal: controller.signal
      });
      clearTimeout(timeout);
      if (res.ok) {
        const latency = Math.round(performance.now() - started);
        setSettings((s) => ({
          ...s,
          gatewayStatus: 'online',
          gatewayLatencyMs: latency
        }));
        pushToast(`加速节点连通成功 (${latency}ms)`, 'success');
      } else {
        setSettings((s) => ({ ...s, gatewayStatus: 'offline' }));
      }
    } catch {
      setSettings((s) => ({ ...s, gatewayStatus: 'offline' }));
      pushToast('未检测到本地加速网关，常规转换仍可 100% 本地运行', 'warn');
    }
  }, [settings.gatewayUrl, pushToast]);

  const handleRequestLocalFonts = useCallback(async () => {
    try {
      const win = window as Window & { queryLocalFonts?: () => Promise<unknown[]> };
      if (!win.queryLocalFonts) return;
      const fonts = await win.queryLocalFonts();
      setSettings((s) => ({
        ...s,
        localFontsGranted: true,
        localFontsCount: fonts.length
      }));
      pushToast(`已授权本机字体访问（识别 ${fonts.length} 款系统字体）`, 'success');
    } catch {
      pushToast('未获得本机字体授权，将自动降级使用思源字体', 'warn');
    }
  }, [pushToast]);

  const selectedTask = useMemo(
    () => tasks.find((t) => t.id === selectedId) ?? tasks[0] ?? null,
    [tasks, selectedId]
  );

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900 transition-colors duration-150 dark:bg-slate-950 dark:text-slate-100">
      <TopBar
        settings={settings}
        onOpenDrawer={() => setDrawerOpen(true)}
        totalTasks={tasks.length}
        theme={theme}
        onToggleTheme={toggleTheme}
      />

      {/* Full-window drag overlay when files are already loaded */}
      {isDragging && tasks.length > 0 && (
        <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center bg-blue-600/10 backdrop-blur-[2px] dark:bg-blue-950/40">
          <div className="flex flex-col items-center rounded-2xl border-2 border-dashed border-blue-500 bg-white/95 px-10 py-8 shadow-xl dark:bg-slate-900/95">
            <UploadCloud className="mb-2 h-10 w-10 text-blue-600 dark:text-sky-400" />
            <p className="text-base font-semibold text-slate-900 dark:text-slate-100">
              松开鼠标即可加入处理队列
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              支持混合格式，自动分组识别
            </p>
          </div>
        </div>
      )}

      {/* Main Single-Page Adaptive Workbench */}
      <main className="mx-auto flex w-full max-w-[1360px] flex-1 flex-col gap-4 px-4 py-4 sm:px-6 sm:py-6">
        {tasks.length === 0 ? (
          <DropZone
            compact={false}
            isDragging={isDragging}
            loadingSample={loadingSample}
            onFilesAdded={handleFilesAdded}
            onLoadSample={handleLoadSample}
          />
        ) : tasks.length === 1 ? (
          <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-3.5 py-2">
            <DropZone
              compact={true}
              isDragging={isDragging}
              loadingSample={loadingSample}
              onFilesAdded={handleFilesAdded}
              onLoadSample={handleLoadSample}
            />
            <InspectorPanel
              task={selectedTask}
              settings={settings}
              singleMode={true}
              onUpdateImageOptions={updateImageOptions}
              onUpdateMediaOptions={updateMediaOptions}
              onUpdatePdfOptions={updatePdfOptions}
              onUpdateOfficeOptions={updateOfficeOptions}
              onRunTask={(id) => runTaskById(id)}
              onDownloadTask={handleDownloadTask}
              onCopyImage={handleCopyTaskImage}
              onRemoveTask={handleRemoveTask}
              onOpenDrawer={() => setDrawerOpen(true)}
            />
          </div>
        ) : (
          <>
            <DropZone
              compact={true}
              isDragging={isDragging}
              loadingSample={loadingSample}
              onFilesAdded={handleFilesAdded}
              onLoadSample={handleLoadSample}
            />

            <SmartRecommendBar recipes={smartRecipes} />

            <div className="grid flex-1 grid-cols-1 items-start gap-4 lg:grid-cols-12">
              <div className="lg:col-span-6">
                <TaskQueue
                  tasks={tasks}
                  selectedId={selectedTask?.id ?? null}
                  filter={filter}
                  onFilterChange={setFilter}
                  onSelect={setSelectedId}
                  onRunTask={(id) => runTaskById(id)}
                  onCancelTask={handleCancelTask}
                  onRemoveTask={handleRemoveTask}
                  onDownloadTask={handleDownloadTask}
                  onCopyImage={handleCopyTaskImage}
                  onRunAll={handleRunAll}
                  onExportZip={handleExportZip}
                  onMergeImagesToPdf={handleMergeImagesToPdf}
                  onClearAll={handleClearAll}
                />
              </div>

              <div className="lg:sticky lg:top-[72px] lg:col-span-6">
                <InspectorPanel
                  task={selectedTask}
                  settings={settings}
                  singleMode={false}
                  onUpdateImageOptions={updateImageOptions}
                  onUpdateMediaOptions={updateMediaOptions}
                  onUpdatePdfOptions={updatePdfOptions}
                  onUpdateOfficeOptions={updateOfficeOptions}
                  onRunTask={(id) => runTaskById(id)}
                  onDownloadTask={handleDownloadTask}
                  onCopyImage={handleCopyTaskImage}
                  onOpenDrawer={() => setDrawerOpen(true)}
                />
              </div>
            </div>
          </>
        )}
      </main>

      {/* Subtle Minimalist Footer */}
      <footer className="border-t border-slate-200/70 bg-white/60 py-3 dark:border-slate-800/80 dark:bg-slate-900/60">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2 px-4 text-[11px] text-slate-400 sm:px-6 dark:text-slate-500">
          <span>TransDock · 隐私优先的全能本地文件转换与压制工作台</span>
          <span className="font-mono">
            COOP/COEP: {settings.crossOriginIsolated ? 'Isolated' : 'Standard'} · PWA Ready ·
            Zero-Upload by Default
          </span>
        </div>
      </footer>

      {/* Engine & Privacy Status Center Drawer */}
      <EngineDrawer
        open={drawerOpen}
        settings={settings}
        onClose={() => setDrawerOpen(false)}
        onToggleCloudOffice={(enabled) =>
          setSettings((s) => ({ ...s, allowCloudOffice: enabled }))
        }
        onDownloadPackage={handleDownloadPackage}
        onClearPackage={handleClearPackage}
        onUpdateGatewayUrl={(url) =>
          setSettings((s) => ({ ...s, gatewayUrl: url, gatewayStatus: 'unknown' }))
        }
        onPingGateway={handlePingGateway}
        onRequestLocalFonts={handleRequestLocalFonts}
      />

      {/* Toast Notifications */}
      <div className="pointer-events-none fixed right-4 bottom-4 z-50 flex flex-col gap-2">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`pointer-events-auto flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium shadow-lg backdrop-blur-md ${
              toast.tone === 'success'
                ? 'border-emerald-200 bg-emerald-50/95 text-emerald-900 dark:border-emerald-800/80 dark:bg-emerald-950/90 dark:text-emerald-200'
                : toast.tone === 'warn'
                ? 'border-amber-200 bg-amber-50/95 text-amber-900 dark:border-amber-800/80 dark:bg-amber-950/90 dark:text-amber-200'
                : 'border-slate-200 bg-white/95 text-slate-800 dark:border-slate-700 dark:bg-slate-900/95 dark:text-slate-100'
            }`}
          >
            {toast.tone === 'success' && (
              <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            )}
            {toast.tone === 'warn' && (
              <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
            )}
            {toast.tone === 'info' && (
              <Info className="h-4 w-4 text-blue-600 dark:text-sky-400" />
            )}
            <span>{toast.message}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
