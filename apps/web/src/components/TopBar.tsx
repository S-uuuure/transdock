import {
  ShieldCheck,
  CloudLightning,
  WifiOff,
  SlidersHorizontal,
  Layers,
  Command
} from 'lucide-react';
import type { EngineSettings } from '../types';

interface TopBarProps {
  settings: EngineSettings;
  onOpenDrawer: () => void;
  totalTasks: number;
}

export function TopBar({ settings, onOpenDrawer, totalTasks }: TopBarProps) {
  const cachedCount = Object.values(settings.packages).filter((p) => p.status === 'cached').length;

  // Automatically derived live privacy & runtime status (no confusing manual mode toggles)
  const modeMeta = (() => {
    if (!settings.isOnline) {
      return {
        label: '已离线运行',
        sub: '纯本地沙箱',
        dotClass: 'bg-sky-500',
        pillClass: 'border-sky-200 bg-sky-50/90 text-sky-800 hover:bg-sky-100/80',
        Icon: WifiOff
      };
    }
    if (settings.allowCloudOffice && settings.gatewayStatus === 'online') {
      return {
        label: '本地为主 · Office 容器加速',
        sub: '内存即焚',
        dotClass: 'bg-amber-500',
        pillClass: 'border-amber-200 bg-amber-50/90 text-amber-800 hover:bg-amber-100/80',
        Icon: CloudLightning
      };
    }
    if (cachedCount > 0) {
      return {
        label: '纯本地零上传',
        sub: `已离线就绪 (${cachedCount} 引擎)`,
        dotClass: 'bg-emerald-500',
        pillClass: 'border-emerald-200 bg-emerald-50/90 text-emerald-800 hover:bg-emerald-100/80',
        Icon: ShieldCheck
      };
    }
    return {
      label: '纯本地零上传',
      sub: '浏览器沙箱运行',
      dotClass: 'bg-emerald-500',
      pillClass: 'border-emerald-200 bg-emerald-50/90 text-emerald-800 hover:bg-emerald-100/80',
      Icon: ShieldCheck
    };
  })();

  return (
    <header className="sticky top-0 z-30 h-14 border-b border-slate-200/80 bg-white/85 backdrop-blur-md">
      <div className="mx-auto flex h-full max-w-[1440px] items-center justify-between px-4 sm:px-6">
        {/* Brand */}
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-sky-400 shadow-xs">
            <Layers className="h-4.5 w-4.5" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-[15px] font-semibold tracking-tight text-slate-900">
              TransDock
            </span>
            <span className="hidden rounded-full border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-500 sm:inline-block">
              v0.1 · OSS
            </span>
          </div>
          {totalTasks > 0 && (
            <span className="hidden text-xs text-slate-400 md:inline">
              · {totalTasks} 个任务在队列中
            </span>
          )}
        </div>

        {/* Center Auto-Computed Privacy & Status Pill */}
        <button
          type="button"
          onClick={onOpenDrawer}
          className={`group flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium transition-all ${modeMeta.pillClass}`}
          title="点击打开引擎与隐私状态中心"
        >
          <span className="relative flex h-2 w-2">
            <span
              className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-60 ${modeMeta.dotClass}`}
            />
            <span className={`relative inline-flex h-2 w-2 rounded-full ${modeMeta.dotClass}`} />
          </span>
          <modeMeta.Icon className="h-3.5 w-3.5" />
          <span>{modeMeta.label}</span>
          <span className="hidden text-[11px] opacity-70 sm:inline">· {modeMeta.sub}</span>
        </button>

        {/* Right Controls */}
        <div className="flex items-center gap-2">
          <div
            className="hidden items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] text-slate-500 lg:flex"
            title="随时按 Ctrl+V 直接粘贴截图或剪贴板文件"
          >
            <Command className="h-3 w-3 text-slate-400" />
            <span>Ctrl+V 粘贴文件</span>
          </div>

          <button
            type="button"
            onClick={onOpenDrawer}
            className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 shadow-2xs transition-colors hover:border-slate-300 hover:bg-slate-50"
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-slate-500" />
            <span className="hidden sm:inline">引擎与节点</span>
            {cachedCount > 0 && (
              <span className="rounded-full bg-slate-900 px-1.5 py-0.2 font-mono text-[10px] text-white">
                {cachedCount}/3
              </span>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
