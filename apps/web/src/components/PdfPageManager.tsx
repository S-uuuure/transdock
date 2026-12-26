import { useState } from 'react';
import { RotateCw, Trash2, Undo2, GripVertical, ArrowLeft, ArrowRight } from 'lucide-react';
import type { PdfPageItem } from '../types';

interface PdfPageManagerProps {
  pages: PdfPageItem[];
  onChange: (pages: PdfPageItem[]) => void;
}

export function PdfPageManager({ pages, onChange }: PdfPageManagerProps) {
  const [dragIndex, setDragIndex] = useState<number | null>(null);

  const rotatePage = (id: string) => {
    onChange(
      pages.map((p) => (p.id === id ? { ...p, rotation: (p.rotation + 90) % 360 } : p))
    );
  };

  const toggleDelete = (id: string) => {
    onChange(pages.map((p) => (p.id === id ? { ...p, deleted: !p.deleted } : p)));
  };

  const movePage = (from: number, to: number) => {
    if (to < 0 || to >= pages.length || from === to) return;
    const next = [...pages];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    onChange(next);
  };

  const activeCount = pages.filter((p) => !p.deleted).length;

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
        <span>
          共 <strong className="text-slate-900 dark:text-slate-100">{pages.length}</strong> 页，已保留{' '}
          <strong className="text-blue-600 dark:text-sky-400">{activeCount}</strong> 页（支持拖拽排序）
        </span>
      </div>

      <div className="grid max-h-[320px] grid-cols-2 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-3">
        {pages.map((page, index) => (
          <div
            key={page.id}
            draggable
            onDragStart={() => setDragIndex(index)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={() => {
              if (dragIndex !== null) movePage(dragIndex, index);
              setDragIndex(null);
            }}
            className={`group relative flex flex-col overflow-hidden rounded-lg border transition-all ${
              page.deleted
                ? 'border-rose-200 bg-rose-50/40 opacity-55 dark:border-rose-900/60 dark:bg-rose-950/30'
                : 'border-slate-200 bg-white hover:border-blue-300 dark:border-slate-700 dark:bg-slate-800 dark:hover:border-blue-500'
            }`}
          >
            {/* Header strip */}
            <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/80 px-2 py-1 text-[10px] text-slate-500 dark:border-slate-700 dark:bg-slate-900/70 dark:text-slate-400">
              <span className="flex items-center gap-0.5 font-mono font-medium">
                <GripVertical className="h-3 w-3 cursor-grab text-slate-400" />
                #{index + 1}
                {page.pageNumber !== index + 1 && (
                  <span className="text-slate-400 dark:text-slate-500">(原P{page.pageNumber})</span>
                )}
              </span>
              {page.rotation > 0 && (
                <span className="rounded bg-blue-100 px-1 text-[9px] font-semibold text-blue-700 dark:bg-blue-950 dark:text-blue-300">
                  {page.rotation}°
                </span>
              )}
            </div>

            {/* Thumbnail */}
            <div className="flex h-28 items-center justify-center overflow-hidden bg-slate-100/70 p-2 dark:bg-slate-950/60">
              {page.thumbUrl ? (
                <img
                  src={page.thumbUrl}
                  alt={`第 ${page.pageNumber} 页`}
                  style={{ transform: `rotate(${page.rotation}deg)` }}
                  className="max-h-full max-w-full rounded-xs border border-slate-200 bg-white object-contain shadow-2xs transition-transform duration-200 dark:border-slate-700"
                />
              ) : (
                <div className="text-[11px] font-mono text-slate-400">Page {page.pageNumber}</div>
              )}
            </div>

            {/* Controls */}
            <div className="flex items-center justify-between border-t border-slate-100 bg-white px-1.5 py-1 dark:border-slate-700 dark:bg-slate-800">
              <div className="flex items-center gap-0.5">
                <button
                  type="button"
                  onClick={() => movePage(index, index - 1)}
                  disabled={index === 0}
                  className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-800 disabled:opacity-30 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-slate-200"
                  title="前移一页"
                >
                  <ArrowLeft className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => movePage(index, index + 1)}
                  disabled={index === pages.length - 1}
                  className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-800 disabled:opacity-30 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-slate-200"
                  title="后移一页"
                >
                  <ArrowRight className="h-3 w-3" />
                </button>
              </div>
              <div className="flex items-center gap-0.5">
                <button
                  type="button"
                  onClick={() => rotatePage(page.id)}
                  className="rounded p-1 text-slate-500 hover:bg-blue-50 hover:text-blue-600 dark:text-slate-400 dark:hover:bg-blue-950/60 dark:hover:text-blue-400"
                  title="顺时针旋转 90°"
                >
                  <RotateCw className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => toggleDelete(page.id)}
                  className={`rounded p-1 ${
                    page.deleted
                      ? 'text-emerald-600 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/60'
                      : 'text-slate-500 hover:bg-rose-50 hover:text-rose-600 dark:text-slate-400 dark:hover:bg-rose-950/60 dark:hover:text-rose-400'
                  }`}
                  title={page.deleted ? '恢复此页' : '删除此页'}
                >
                  {page.deleted ? <Undo2 className="h-3 w-3" /> : <Trash2 className="h-3 w-3" />}
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
