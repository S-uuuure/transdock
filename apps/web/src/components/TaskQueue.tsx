import {
  Play,
  Download,
  Copy,
  X,
  Trash2,
  Archive,
  CheckCircle2,
  AlertCircle,
  Clock,
  Loader2,
  Ban,
  Image as ImageIcon,
  Film,
  Music,
  FileText,
  FileSpreadsheet,
  File as FileIcon,
  RotateCcw,
  Layers
} from 'lucide-react';
import type { FileCategory, TaskItem } from '../types';
import { formatBytes, formatDuration, formatElapsed } from '../utils/format';

interface TaskQueueProps {
  tasks: TaskItem[];
  selectedId: string | null;
  filter: FileCategory | 'all';
  onFilterChange: (f: FileCategory | 'all') => void;
  onSelect: (id: string) => void;
  onRunTask: (id: string) => void;
  onCancelTask: (id: string) => void;
  onRemoveTask: (id: string) => void;
  onDownloadTask: (task: TaskItem) => void;
  onCopyImage?: (task: TaskItem) => void;
  onRunAll: () => void;
  onExportZip: () => void;
  onMergeImagesToPdf: () => void;
  onClearAll: () => void;
}

const FILTER_TABS: { id: FileCategory | 'all'; label: string }[] = [
  { id: 'all', label: '全部' },
  { id: 'image', label: '图片' },
  { id: 'video', label: '视频' },
  { id: 'audio', label: '音频' },
  { id: 'pdf', label: 'PDF' },
  { id: 'office', label: 'Office' }
];

function CategoryIcon({ cat }: { cat: FileCategory }) {
  switch (cat) {
    case 'image':
      return <ImageIcon className="h-4.5 w-4.5 text-blue-600 dark:text-sky-400" />;
    case 'video':
      return <Film className="h-4.5 w-4.5 text-violet-600 dark:text-violet-400" />;
    case 'audio':
      return <Music className="h-4.5 w-4.5 text-fuchsia-600 dark:text-fuchsia-400" />;
    case 'pdf':
      return <FileText className="h-4.5 w-4.5 text-rose-600 dark:text-rose-400" />;
    case 'office':
      return <FileSpreadsheet className="h-4.5 w-4.5 text-emerald-600 dark:text-emerald-400" />;
    default:
      return <FileIcon className="h-4.5 w-4.5 text-slate-500 dark:text-slate-400" />;
  }
}

function StatusBadge({ task }: { task: TaskItem }) {
  switch (task.status) {
    case 'waiting':
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
          <Clock className="h-3 w-3" />
          等待中
        </span>
      );
    case 'processing':
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700 dark:bg-blue-950/70 dark:text-blue-300">
          <Loader2 className="h-3 w-3 animate-spin" />
          处理中 {task.progress}%
        </span>
      );
    case 'done':
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300">
          <CheckCircle2 className="h-3 w-3" />
          完成 {task.elapsedMs ? `· ${formatElapsed(task.elapsedMs)}` : ''}
        </span>
      );
    case 'error':
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-700 dark:bg-rose-950/70 dark:text-rose-300">
          <AlertCircle className="h-3 w-3" />
          失败
        </span>
      );
    case 'cancelled':
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700 dark:bg-amber-950/70 dark:text-amber-300">
          <Ban className="h-3 w-3" />
          已取消
        </span>
      );
  }
}

export function TaskQueue({
  tasks,
  selectedId,
  filter,
  onFilterChange,
  onSelect,
  onRunTask,
  onCancelTask,
  onRemoveTask,
  onDownloadTask,
  onCopyImage,
  onRunAll,
  onExportZip,
  onMergeImagesToPdf,
  onClearAll
}: TaskQueueProps) {
  const filteredTasks = filter === 'all' ? tasks : tasks.filter((t) => t.category === filter);
  const completedTasks = tasks.filter((t) => t.status === 'done');
  const waitingOrRetry = tasks.filter((t) => t.status === 'waiting' || t.status === 'cancelled');
  const isAnyRunning = tasks.some((t) => t.status === 'processing');
  const imageCount = tasks.filter((t) => t.category === 'image').length;

  const totalOrig = completedTasks.reduce((acc, t) => acc + t.originalSize, 0);
  const totalOut = completedTasks.reduce((acc, t) => acc + (t.outputSize ?? t.originalSize), 0);
  const totalSaved = totalOrig - totalOut;
  const totalSavedPct = totalOrig > 0 ? Math.round((totalSaved / totalOrig) * 100) : 0;

  return (
    <div className="flex flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
      {/* Queue Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3 dark:border-slate-800">
        {/* Filter Pills */}
        <div className="flex flex-wrap items-center gap-1">
          {FILTER_TABS.map((tab) => {
            const count =
              tab.id === 'all' ? tasks.length : tasks.filter((t) => t.category === tab.id).length;
            if (tab.id !== 'all' && count === 0) return null;
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onFilterChange(tab.id)}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                  active
                    ? 'bg-slate-900 text-white dark:bg-sky-500 dark:text-slate-950'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`font-mono text-[10px] ${
                    active ? 'text-slate-300 dark:text-slate-900/70' : 'text-slate-400 dark:text-slate-500'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Batch Action Buttons */}
        <div className="flex flex-wrap items-center gap-1.5">
          {imageCount >= 2 && (
            <button
              type="button"
              onClick={onMergeImagesToPdf}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              title="将队列中所有图片统一尺寸合并为单份 PDF"
            >
              <Layers className="h-3.5 w-3.5 text-rose-500" />
              合为 PDF
            </button>
          )}

          <button
            type="button"
            onClick={onRunAll}
            disabled={isAnyRunning || tasks.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white shadow-2xs transition-colors hover:bg-blue-700 disabled:opacity-50"
          >
            {isAnyRunning ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Play className="h-3.5 w-3.5 fill-current" />
            )}
            {waitingOrRetry.length > 0 ? `批量处理 (${waitingOrRetry.length})` : '全部重新处理'}
          </button>

          <button
            type="button"
            onClick={onExportZip}
            disabled={completedTasks.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Archive className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
            打包 ZIP ({completedTasks.length})
          </button>

          <button
            type="button"
            onClick={onClearAll}
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
            title="清空队列"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Total Space Saved Banner */}
      {completedTasks.length > 0 && (
        <div className="flex items-center justify-between border-b border-emerald-100 bg-emerald-50/60 px-4 py-2 text-xs text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300">
          <span>
            已完成 <strong>{completedTasks.length}</strong> / {tasks.length} 项任务
          </span>
          {totalSaved > 0 ? (
            <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
              {formatBytes(totalOrig)} → {formatBytes(totalOut)}（累计节省 {formatBytes(totalSaved)} ·{' '}
              {totalSavedPct}%）
            </span>
          ) : (
            <span className="font-mono text-emerald-700 dark:text-emerald-400">
              输出总计 {formatBytes(totalOut)}
            </span>
          )}
        </div>
      )}

      {/* Task Rows */}
      <div className="max-h-[calc(100vh-280px)] min-h-[340px] divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
        {filteredTasks.map((task) => {
          const isSelected = task.id === selectedId;
          const savingsPct =
            task.status === 'done' && task.outputSize !== undefined && task.originalSize > 0
              ? Math.round(((task.originalSize - task.outputSize) / task.originalSize) * 100)
              : null;

          return (
            <div
              key={task.id}
              onClick={() => onSelect(task.id)}
              className={`group relative cursor-pointer px-4 py-3 transition-colors ${
                isSelected
                  ? 'bg-blue-50/60 dark:bg-blue-950/35'
                  : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/50'
              }`}
            >
              {isSelected && (
                <div className="absolute top-0 bottom-0 left-0 w-1 bg-blue-600 dark:bg-sky-400" />
              )}

              <div className="flex items-start gap-3">
                {/* Thumbnail / Icon */}
                <div className="relative flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200/80 bg-slate-50 dark:border-slate-700 dark:bg-slate-800">
                  {task.metadata.previewUrl &&
                  (task.category === 'image' || task.category === 'pdf') ? (
                    <img
                      src={task.metadata.previewUrl}
                      alt={task.name}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <CategoryIcon cat={task.category} />
                  )}
                  <span className="absolute right-0 bottom-0 rounded-tl-md bg-slate-900/80 px-1 py-0.2 font-mono text-[8px] font-semibold uppercase text-white">
                    {task.ext || '?'}
                  </span>
                </div>

                {/* Details */}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                      {task.name}
                    </p>
                    <StatusBadge task={task} />
                  </div>

                  <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                    {task.status === 'done' && task.outputSize !== undefined ? (
                      <span className="inline-flex items-center gap-1 font-mono font-medium text-slate-700 dark:text-slate-300">
                        <span>{formatBytes(task.originalSize)}</span>
                        <span className="text-slate-400">→</span>
                        <span className="text-slate-900 dark:text-slate-100">
                          {formatBytes(task.outputSize)}
                        </span>
                        {savingsPct !== null && savingsPct > 0 && (
                          <span className="rounded bg-emerald-100 px-1.5 py-0.2 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300">
                            节省 {savingsPct}%
                          </span>
                        )}
                      </span>
                    ) : (
                      <span className="font-mono">{formatBytes(task.originalSize)}</span>
                    )}

                    {task.metadata.width && task.metadata.height && (
                      <span>
                        {task.metadata.width}×{task.metadata.height}
                      </span>
                    )}
                    {task.metadata.duration !== undefined && (
                      <span>时长 {formatDuration(task.metadata.duration)}</span>
                    )}
                    {task.metadata.pageCount !== undefined && (
                      <span>{task.metadata.pageCount} 页</span>
                    )}
                    {task.metadata.hasExif && (
                      <span className="rounded bg-amber-50 px-1 text-[10px] text-amber-700 dark:bg-amber-950/70 dark:text-amber-300">
                        含 EXIF
                      </span>
                    )}
                    {task.engineUsed && task.status === 'done' && (
                      <span className="truncate text-slate-400 dark:text-slate-500">
                        · {task.engineUsed}
                      </span>
                    )}
                  </div>

                  {task.status === 'processing' && (
                    <div className="mt-2 space-y-1">
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        <div
                          className="h-full rounded-full bg-blue-600 transition-all duration-200 dark:bg-sky-500"
                          style={{ width: `${Math.max(5, task.progress)}%` }}
                        />
                      </div>
                      {task.progressNote && (
                        <p className="text-[10px] text-blue-600 dark:text-sky-400">
                          {task.progressNote}
                        </p>
                      )}
                    </div>
                  )}

                  {task.status === 'error' && task.error && (
                    <p className="mt-1.5 rounded-md bg-rose-50 px-2 py-1 text-[11px] text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
                      {task.error}
                    </p>
                  )}
                </div>

                {/* Inline Row Controls */}
                <div
                  className="flex shrink-0 items-center gap-1"
                  onClick={(e) => e.stopPropagation()}
                >
                  {task.status === 'processing' ? (
                    <button
                      type="button"
                      onClick={() => onCancelTask(task.id)}
                      className="rounded-lg border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] font-medium text-amber-700 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300"
                      title="取消当前任务"
                    >
                      取消
                    </button>
                  ) : task.status === 'done' ? (
                    <>
                      {task.category === 'image' && task.outputBlob && onCopyImage && (
                        <button
                          type="button"
                          onClick={() => onCopyImage(task)}
                          className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-sky-600 dark:hover:text-sky-400"
                          title="复制结果图片到剪贴板"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onDownloadTask(task)}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-medium text-white shadow-2xs hover:bg-emerald-700"
                      >
                        <Download className="h-3 w-3" />
                        下载
                      </button>
                      <button
                        type="button"
                        onClick={() => onRunTask(task.id)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                        title="按当前参数重新运行"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onRunTask(task.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-sky-500 dark:hover:bg-sky-950/50 dark:hover:text-sky-300"
                    >
                      <Play className="h-3 w-3 fill-current" />
                      开始
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => onRemoveTask(task.id)}
                    className="rounded-lg p-1.5 text-slate-300 opacity-0 transition-opacity group-hover:opacity-100 hover:bg-slate-100 hover:text-rose-600 dark:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-rose-400"
                    title="移出队列"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
