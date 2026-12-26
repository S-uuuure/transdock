import { Sparkles, ArrowRight } from 'lucide-react';
import type { SmartRecipe } from '../types';

interface SmartRecommendBarProps {
  recipes: SmartRecipe[];
}

const ACCENT_MAP: Record<SmartRecipe['accent'], string> = {
  blue: 'border-blue-200 bg-blue-50/70 text-blue-800 hover:bg-blue-100/80 dark:border-blue-800/70 dark:bg-blue-950/50 dark:text-blue-200 dark:hover:bg-blue-900/60',
  emerald:
    'border-emerald-200 bg-emerald-50/70 text-emerald-800 hover:bg-emerald-100/80 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-200 dark:hover:bg-emerald-900/60',
  amber:
    'border-amber-200 bg-amber-50/70 text-amber-800 hover:bg-amber-100/80 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-200 dark:hover:bg-amber-900/60',
  violet:
    'border-violet-200 bg-violet-50/70 text-violet-800 hover:bg-violet-100/80 dark:border-violet-800/70 dark:bg-violet-950/50 dark:text-violet-200 dark:hover:bg-violet-900/60'
};

export function SmartRecommendBar({ recipes }: SmartRecommendBarProps) {
  if (recipes.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center gap-1.5 pr-1 text-xs font-semibold text-slate-600 dark:text-slate-300">
        <Sparkles className="h-3.5 w-3.5 text-amber-500" />
        <span>场景推荐</span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {recipes.map((r) => (
          <button
            key={r.id}
            type="button"
            onClick={r.action}
            className={`group inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-all ${ACCENT_MAP[r.accent]}`}
          >
            <span>{r.label}</span>
            <span className="rounded bg-white/70 px-1 py-0.2 text-[10px] opacity-80 dark:bg-slate-900/70">
              {r.sublabel}
            </span>
            <ArrowRight className="h-3 w-3 opacity-60 transition-transform group-hover:translate-x-0.5" />
          </button>
        ))}
      </div>
    </div>
  );
}
