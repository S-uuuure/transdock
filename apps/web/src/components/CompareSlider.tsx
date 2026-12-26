import { useRef, useState } from 'react';
import { MoveHorizontal } from 'lucide-react';
import { formatBytes } from '../utils/format';

interface CompareSliderProps {
  originalUrl: string;
  compressedUrl: string;
  originalSize: number;
  compressedSize: number;
}

export function CompareSlider({
  originalUrl,
  compressedUrl,
  originalSize,
  compressedSize
}: CompareSliderProps) {
  const [percent, setPercent] = useState(50);
  const containerRef = useRef<HTMLDivElement>(null);

  const updateFromClientX = (clientX: number) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return;
    const next = ((clientX - rect.left) / rect.width) * 100;
    setPercent(Math.max(2, Math.min(98, next)));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    updateFromClientX(e.clientX);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.buttons !== 1) return;
    updateFromClientX(e.clientX);
  };

  const savingsPct =
    originalSize > 0 ? Math.round(((originalSize - compressedSize) / originalSize) * 100) : 0;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-slate-700 dark:text-slate-300">画质对比滑块（左右拖动）</span>
        <span
          className={`font-mono text-[11px] font-semibold ${
            savingsPct >= 0
              ? 'text-emerald-600 dark:text-emerald-400'
              : 'text-amber-600 dark:text-amber-400'
          }`}
        >
          {savingsPct >= 0 ? `节省 ${savingsPct}%` : `增加 ${Math.abs(savingsPct)}%`}
        </span>
      </div>

      <div
        ref={containerRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        className="relative aspect-[16/10] w-full cursor-ew-resize select-none overflow-hidden rounded-xl border border-slate-200 bg-slate-900 dark:border-slate-700"
      >
        {/* Right / Bottom layer: Compressed */}
        <img
          src={compressedUrl}
          alt="压缩后"
          draggable={false}
          className="h-full w-full object-contain"
        />

        {/* Left / Clipped layer: Original */}
        <div
          className="absolute inset-0 overflow-hidden"
          style={{ clipPath: `inset(0 ${100 - percent}% 0 0)` }}
        >
          <img
            src={originalUrl}
            alt="原图"
            draggable={false}
            className="h-full w-full object-contain"
          />
        </div>

        {/* Vertical divider handle */}
        <div
          className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-white shadow-[0_0_8px_rgba(0,0,0,0.6)]"
          style={{ left: `${percent}%` }}
        >
          <div className="absolute top-1/2 left-1/2 flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-800 shadow-md">
            <MoveHorizontal className="h-3.5 w-3.5" />
          </div>
        </div>

        {/* Floating Size Badges */}
        <div className="pointer-events-none absolute top-2.5 left-2.5 rounded-md bg-slate-900/75 px-2 py-0.5 font-mono text-[10px] font-medium text-white backdrop-blur-xs">
          原图 · {formatBytes(originalSize)}
        </div>
        <div className="pointer-events-none absolute top-2.5 right-2.5 rounded-md bg-emerald-600/90 px-2 py-0.5 font-mono text-[10px] font-medium text-white backdrop-blur-xs">
          压缩后 · {formatBytes(compressedSize)}
        </div>
      </div>
    </div>
  );
}
