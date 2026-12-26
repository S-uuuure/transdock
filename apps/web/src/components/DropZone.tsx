import { useRef } from 'react';
import {
  UploadCloud,
  Image as ImageIcon,
  Music,
  Film,
  FileText,
  FileSpreadsheet,
  Plus,
  Loader2,
  ClipboardPaste
} from 'lucide-react';

export type SampleKind = 'image' | 'audio' | 'video' | 'pdf' | 'docx';

interface DropZoneProps {
  compact: boolean;
  isDragging: boolean;
  loadingSample: SampleKind | null;
  onFilesAdded: (files: File[]) => void;
  onLoadSample: (kind: SampleKind) => void;
}

const SAMPLE_BUTTONS: { kind: SampleKind; label: string; Icon: typeof ImageIcon }[] = [
  { kind: 'image', label: '示例图片', Icon: ImageIcon },
  { kind: 'audio', label: '示例音频', Icon: Music },
  { kind: 'video', label: '示例短视频', Icon: Film },
  { kind: 'pdf', label: '示例 PDF', Icon: FileText },
  { kind: 'docx', label: '示例 Word', Icon: FileSpreadsheet }
];

export function DropZone({
  compact,
  isDragging,
  loadingSample,
  onFilesAdded,
  onLoadSample
}: DropZoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const list = e.target.files ? Array.from(e.target.files) : [];
    if (list.length > 0) onFilesAdded(list);
    e.target.value = '';
  };

  if (compact) {
    return (
      <div
        onClick={() => inputRef.current?.click()}
        className={`group flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-dashed px-4 py-2.5 transition-all ${
          isDragging
            ? 'border-blue-500 bg-blue-50/80 ring-4 ring-blue-100 dark:bg-blue-950/50 dark:ring-blue-900/40'
            : 'border-slate-300 bg-white hover:border-blue-400 hover:bg-slate-50/80 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-blue-500 dark:hover:bg-slate-800/80'
        }`}
      >
        <input ref={inputRef} type="file" multiple className="hidden" onChange={handleChange} />
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600 transition-colors group-hover:bg-blue-50 group-hover:text-blue-600 dark:bg-slate-800 dark:text-slate-300 dark:group-hover:bg-blue-950 dark:group-hover:text-blue-400">
            <Plus className="h-4 w-4" />
          </div>
          <p className="truncate text-xs text-slate-600 dark:text-slate-300">
            继续拖入任意文件，或按{' '}
            <kbd className="rounded border border-slate-200 bg-slate-100 px-1 py-0.5 font-mono text-[10px] text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
              Ctrl+V
            </kbd>{' '}
            粘贴，自动识别类型
          </p>
        </div>
        <span className="shrink-0 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white dark:bg-blue-600">
          添加文件
        </span>
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center py-8 sm:py-14">
      <input ref={inputRef} type="file" multiple className="hidden" onChange={handleChange} />

      {/* Single Serene Drop Box */}
      <div
        onClick={() => inputRef.current?.click()}
        className={`bg-dot-grid group relative cursor-pointer overflow-hidden rounded-3xl border-2 border-dashed px-6 py-14 text-center transition-all sm:px-12 sm:py-20 ${
          isDragging
            ? 'scale-[1.015] border-blue-500 bg-blue-50/75 shadow-xl ring-4 ring-blue-100 dark:bg-blue-950/40 dark:ring-blue-900/40'
            : 'border-slate-300/90 bg-white shadow-sm hover:border-blue-400 hover:shadow-md dark:border-slate-700 dark:bg-slate-900/90 dark:hover:border-blue-500'
        }`}
      >
        <div className="mx-auto flex max-w-md flex-col items-center">
          <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-2xl border border-slate-200/90 bg-white text-blue-600 shadow-sm transition-transform duration-200 group-hover:-translate-y-1 group-hover:border-blue-200 dark:border-slate-700 dark:bg-slate-800 dark:text-sky-400 dark:group-hover:border-sky-700">
            <UploadCloud className="h-8 w-8" />
          </div>

          <h1 className="text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl dark:text-slate-100">
            把文件拖到这里，自动识别并转换
          </h1>

          <p className="mt-2.5 text-sm text-slate-500 dark:text-slate-400">
            点击选择本地文件，或按{' '}
            <kbd className="rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 font-mono text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
              Ctrl + V
            </kbd>{' '}
            直接粘贴
          </p>

          <div className="mt-6 inline-flex items-center gap-2 rounded-full border border-slate-200/80 bg-slate-50/90 px-3.5 py-1.5 text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-800/90 dark:text-slate-400">
            <ClipboardPaste className="h-3.5 w-3.5 text-slate-400 dark:text-slate-500" />
            <span>自动匹配：图片（含 HEIC）· 音频 · 视频 · PDF · Word / Office</span>
          </div>
        </div>
      </div>

      {/* Subtle One-Click Sample Experience Strip */}
      <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
        <span className="text-xs text-slate-400 dark:text-slate-500">快速试一试：</span>
        {SAMPLE_BUTTONS.map(({ kind, label, Icon }) => (
          <button
            key={kind}
            type="button"
            disabled={loadingSample !== null}
            onClick={() => onLoadSample(kind)}
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/90 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 shadow-2xs transition-all hover:border-blue-300 hover:bg-blue-50/50 hover:text-blue-700 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-blue-600 dark:hover:bg-blue-950/50 dark:hover:text-blue-300"
          >
            {loadingSample === kind ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600 dark:text-sky-400" />
            ) : (
              <Icon className="h-3.5 w-3.5 text-slate-400 dark:text-slate-500" />
            )}
            <span>{label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
