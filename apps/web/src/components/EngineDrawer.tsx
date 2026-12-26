import {
  X,
  ShieldCheck,
  CloudLightning,
  WifiOff,
  Download,
  Trash2,
  RefreshCw,
  Server,
  CheckCircle2,
  AlertCircle,
  Cpu,
  Type,
  Lock
} from 'lucide-react';
import type { EngineSettings, OfflinePackageState } from '../types';

interface EngineDrawerProps {
  open: boolean;
  settings: EngineSettings;
  onClose: () => void;
  onToggleCloudOffice: (enabled: boolean) => void;
  onDownloadPackage: (id: OfflinePackageState['id']) => void;
  onClearPackage: (id: OfflinePackageState['id']) => void;
  onUpdateGatewayUrl: (url: string) => void;
  onPingGateway: () => void;
  onRequestLocalFonts: () => void;
}

export function EngineDrawer({
  open,
  settings,
  onClose,
  onToggleCloudOffice,
  onDownloadPackage,
  onClearPackage,
  onUpdateGatewayUrl,
  onPingGateway,
  onRequestLocalFonts
}: EngineDrawerProps) {
  if (!open) return null;

  const pkgList = Object.values(settings.packages);
  const cachedCount = pkgList.filter((p) => p.status === 'cached').length;
  const totalCachedMB = pkgList
    .filter((p) => p.status === 'cached')
    .reduce((sum, p) => sum + p.sizeMB, 0);

  const liveBanner = (() => {
    if (!settings.isOnline) {
      return {
        title: '当前处于断网离线状态',
        desc: '基础图片、PDF、音频与已缓存引擎包均在本地正常运行，无需联网。',
        tone: 'border-sky-200 bg-sky-50/75 text-sky-900 dark:border-sky-800/70 dark:bg-sky-950/50 dark:text-sky-200',
        Icon: WifiOff
      };
    }
    if (settings.allowCloudOffice && settings.gatewayStatus === 'online') {
      return {
        title: '本地为主 · Office 无痕容器加速已连通',
        desc: '图片/音视频/PDF 依然 100% 本地零上传；仅 Office 文档会通过内存即焚节点加速。',
        tone: 'border-amber-200 bg-amber-50/75 text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-200',
        Icon: CloudLightning
      };
    }
    return {
      title: cachedCount > 0 ? '纯本地零上传 · 已具备离线增强能力' : '纯本地零上传',
      desc: '所有转换均在浏览器本地沙箱内完成，任何源文件都不会离开您的设备。',
      tone: 'border-emerald-200 bg-emerald-50/75 text-emerald-900 dark:border-emerald-800/70 dark:bg-emerald-950/40 dark:text-emerald-200',
      Icon: ShieldCheck
    };
  })();

  const BannerIcon = liveBanner.Icon;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Backdrop */}
      <div
        onClick={onClose}
        className="absolute inset-0 bg-slate-900/35 backdrop-blur-[2px] transition-opacity dark:bg-slate-950/65"
      />

      {/* Slide-over Drawer Panel */}
      <aside className="relative z-10 flex h-full w-full max-w-lg flex-col bg-white shadow-2xl dark:border-l dark:border-slate-800 dark:bg-slate-900">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              引擎与隐私状态中心
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              实时运行状态、离线引擎包缓存与可选 Office 加速节点
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-6 overflow-y-auto p-5">
          {/* 1. Auto-Detected Live Privacy & Capability Status */}
          <section className="space-y-3">
            <div className={`flex items-start gap-3 rounded-xl border p-3.5 ${liveBanner.tone}`}>
              <BannerIcon className="mt-0.5 h-5 w-5 shrink-0" />
              <div>
                <div className="text-xs font-semibold">{liveBanner.title}</div>
                <p className="mt-0.5 text-[11px] leading-relaxed opacity-85">{liveBanner.desc}</p>
              </div>
            </div>

            {/* Browser Runtime Capability Telemetry */}
            <div className="grid grid-cols-2 gap-2 rounded-xl border border-slate-200 bg-slate-50/80 p-3 text-xs dark:border-slate-800 dark:bg-slate-950/60">
              <div className="flex items-start gap-2">
                <Lock
                  className={`mt-0.5 h-4 w-4 shrink-0 ${
                    settings.crossOriginIsolated
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-amber-500'
                  }`}
                />
                <div>
                  <div className="font-medium text-slate-800 dark:text-slate-200">
                    COOP / COEP 跨源隔离
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {settings.crossOriginIsolated
                      ? '已开启 SharedArrayBuffer 多线程'
                      : '标准单线程模式'}
                  </div>
                </div>
              </div>

              <div className="flex items-start gap-2">
                <Type
                  className={`mt-0.5 h-4 w-4 shrink-0 ${
                    settings.localFontsGranted
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-slate-400 dark:text-slate-500'
                  }`}
                />
                <div>
                  <div className="font-medium text-slate-800 dark:text-slate-200">本机字体 API</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {settings.localFontsGranted
                      ? `已授权 (${settings.localFontsCount ?? 0} 款字体)`
                      : settings.localFontsSupported
                      ? '可授权宋体/微软雅黑'
                      : '降级使用开源思源字体'}
                  </div>
                  {settings.localFontsSupported && !settings.localFontsGranted && (
                    <button
                      type="button"
                      onClick={onRequestLocalFonts}
                      className="mt-1 text-[10px] font-semibold text-blue-600 hover:underline dark:text-sky-400"
                    >
                      点击授权 queryLocalFonts()
                    </button>
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* 2. Offline Engine Package Manager */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                离线引擎包管理（按需缓存一次，断网永久可用）
              </h3>
              <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                已占用 {totalCachedMB} MB
              </span>
            </div>

            <div className="space-y-2.5">
              {pkgList.map((pkg) => (
                <div
                  key={pkg.id}
                  className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs dark:border-slate-800 dark:bg-slate-950/60"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5">
                      <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                        <Cpu className="h-4 w-4" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                            {pkg.name}
                          </span>
                          <span className="rounded bg-slate-100 px-1.5 py-0.2 font-mono text-[10px] text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                            {pkg.sizeLabel}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          {pkg.description}
                        </p>
                        <div className="mt-1 font-mono text-[10px] text-slate-400 dark:text-slate-500">
                          版本 {pkg.version}
                          {pkg.cachedAt ? ` · 缓存于 ${pkg.cachedAt}` : ''}
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      {pkg.status === 'not-cached' && (
                        <button
                          type="button"
                          onClick={() => onDownloadPackage(pkg.id)}
                          className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-[11px] font-medium text-white hover:bg-blue-600 dark:bg-blue-600 dark:hover:bg-blue-500"
                        >
                          <Download className="h-3 w-3" />
                          缓存
                        </button>
                      )}
                      {pkg.status === 'cached' && (
                        <>
                          <button
                            type="button"
                            onClick={() => onDownloadPackage(pkg.id)}
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50 hover:text-slate-800 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                            title="检查并更新缓存"
                          >
                            <RefreshCw className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onClearPackage(pkg.id)}
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 dark:border-slate-700 dark:text-slate-400 dark:hover:border-rose-800 dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
                            title="清理本地缓存"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {pkg.status === 'downloading' && (
                    <div className="mt-2.5 space-y-1">
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        <div
                          className="h-full rounded-full bg-blue-600 transition-all duration-150 dark:bg-sky-500"
                          style={{ width: `${pkg.progress}%` }}
                        />
                      </div>
                      <div className="flex justify-between font-mono text-[10px] text-blue-600 dark:text-sky-400">
                        <span className="truncate pr-2">
                          {pkg.progressNote || '正在写入浏览器持久化存储...'}
                        </span>
                        <span className="shrink-0">{pkg.progress}%</span>
                      </div>
                    </div>
                  )}

                  {pkg.status === 'cached' && (
                    <div className="mt-2 inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                      <CheckCircle2 className="h-3 w-3" />
                      已缓存至本地，断网可用
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>

          {/* 3. Single Clear Toggle for Optional Office Stateless Container Acceleration */}
          <section className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Office 无痕容器加速（可选）
            </h3>

            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
              <label className="flex cursor-pointer items-start justify-between gap-3">
                <div>
                  <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    允许 Word / Office 转 PDF 走加速节点
                  </div>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                    关闭时严格 100% 纯本地运行；开启后仅 Office 文档会通过无状态 Gotenberg 容器高保真转换（内存即焚不落盘）。
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={settings.allowCloudOffice}
                  onChange={(e) => onToggleCloudOffice(e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-blue-600"
                />
              </label>

              {settings.allowCloudOffice && (
                <div className="space-y-2 border-t border-slate-200/80 pt-3 dark:border-slate-800">
                  <div className="flex items-center gap-2">
                    <div className="relative flex-1">
                      <Server className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                      <input
                        type="url"
                        value={settings.gatewayUrl}
                        onChange={(e) => onUpdateGatewayUrl(e.target.value)}
                        placeholder="http://localhost:8080"
                        className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pr-3 pl-8 font-mono text-xs text-slate-800 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={onPingGateway}
                      disabled={settings.gatewayStatus === 'checking'}
                      className="shrink-0 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    >
                      {settings.gatewayStatus === 'checking' ? '探测中...' : '测试连通'}
                    </button>
                  </div>

                  <div className="text-[11px]">
                    {settings.gatewayStatus === 'online' ? (
                      <span className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        节点在线 · RTT {settings.gatewayLatencyMs}ms（Gotenberg 就绪）
                      </span>
                    ) : settings.gatewayStatus === 'offline' ? (
                      <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
                        <AlertCircle className="h-3.5 w-3.5 text-amber-500" />
                        节点未启动（可运行 <code className="font-mono">docker compose up</code> 启动）
                      </span>
                    ) : (
                      <span className="text-slate-500 dark:text-slate-400">
                        默认指向本机 <code className="font-mono">http://localhost:8080</code>，也支持自建局域网节点。
                      </span>
                    )}
                  </div>
                </div>
              )}
            </div>
          </section>
        </div>

        {/* Footer */}
        <div className="border-t border-slate-100 bg-slate-50 px-5 py-3 text-[11px] text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
          图片、音频、视频与 PDF 处理始终完全在您的浏览器沙箱内完成，无任何遥测或文件留存。
        </div>
      </aside>
    </div>
  );
}
