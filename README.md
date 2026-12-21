# TransDock — 隐私优先的极简单框本地文件转换工坊

> **零上传 · 拖入即自动识别 · 开箱即离线**  
> 🌐 **在线 Demo（免费托管，纯浏览器本地运行）**：[https://s-uuuure.github.io/transdock/](https://s-uuuure.github.io/transdock/)  
> *(在 GitHub 仓库 `Settings -> Pages -> Source` 选择 `GitHub Actions` 后自动生效，无需租服务器)*

TransDock 采用 **「一个拖拽框 + 自动识别目标格式」** 的极简设计：把图片、音频、视频、PDF 或 Word 拖进来，无需翻找模块菜单，页面会自动识别类型并在下方直接弹出对应的格式转换按钮。

---

## 核心功能

- **一框万能拖拽 & 粘贴**：支持拖拽、点击、全局 `Ctrl+V` 粘贴截图/文件；单文件保持专注单卡片，多文件（≥2）自动切换为批量队列 + `fflate` 一键打包 ZIP。
- **自动识别，直出转换按钮**：
  - **图片**：直接切换 **`JPG` / `JPEG` / `PNG` / `WebP` / `AVIF` / `BMP`**，支持二分搜索卡红线精准压缩（`<200KB / <500KB / <1MB / <2MB`）、一键去 EXIF、左右拖动对比滑块。
  - **音频**：直接切换 **`MP3` / `WAV` / `M4A` / `AAC` / `OGG` / `FLAC`**，支持 192k/320k 码率与内置试听。
  - **视频**：支持转通用 **MP4**、按体积红线压进 **25MB 微信直发**、截取片段转调色板优化 **GIF**、提取纯音频。
  - **PDF**：支持纯本地 **PDF 转 Word (`.docx`)**、PDF 逐页导出 PNG/JPG、扫描件自适应 DPI 瘦身（含矢量文档提醒）、缩略图旋转 / 删页 / 拖拽排序。
  - **Word / Office**：支持 **Word 转 PDF** 实时预览与矢量打印导出，可选开启本地 Gotenberg 内存即焚容器高保真加速。
- **隐私与离线保障**：默认 100% 本地浏览器沙箱运行；开启 `COOP/COEP` 跨源隔离解锁 `SharedArrayBuffer` 多线程；支持 PWA 安装到桌面离线使用。

---

## 三种「一键打开」使用方式

### 方式一：在线 Demo 直接用（推荐，零安装）
直接点击上方在线 Demo 链接即可使用。虽然是网址访问，但所有常规转换都在你的浏览器本地沙箱完成，**文件不会上传到任何服务器**；点击浏览器地址栏右侧的「安装应用 (PWA)」图标后，以后断网也能从桌面图标直接打开。

### 方式二：免环境单文件 `.exe`（Windows / macOS / Linux）
从本仓库右侧 **Releases** 页面下载对应系统的单文件程序（如 `transdock-windows-amd64.exe`）：
- 内嵌全部前端静态资源，**无需安装 Node.js、无需联网**；
- 双击运行，自动在 `http://127.0.0.1:4173` 启动带 `COOP/COEP` 跨源隔离头的本地服务，并自动弹出默认浏览器。

### 方式三：下载项目后双击「一键启动脚本」
下载本仓库（或 Releases 中的 `TransDock-Portable-OneClick.zip`）后：
- **Windows**：直接双击根目录的 **`一键启动.bat`**
- **macOS / Linux**：终端运行 `./start.sh`

脚本会自动检测本地构建产物（若已构建好则彻底离线秒开），在本地 `localhost` 启动静态服务并自动弹出浏览器。

---

## （可选）开启 Office 无痕容器加速后端

如果你需要处理排版极其复杂的 `.docx / .pptx / .xlsx` 转 PDF，可以在本机或局域网运行内存即焚的 Gotenberg 加速节点：

```bash
docker compose up -d
```

启动后在网页顶部点击「引擎与节点」→ 开启「允许 Office 文档走加速节点」→ 点击「测试连通」即可生效。

---

## 仓库目录结构

```text
trans/
├── 一键启动.bat                 # Windows 双击一键启动（自动开 localhost + 弹浏览器）
├── start.sh                     # macOS / Linux 一键启动脚本
├── scripts/local-server.mjs     # 零依赖本地静态服务（注入 COOP/COEP 响应头）
├── cmd/launcher/                # 纯 Go 单文件 .exe 启动器源码（embed.FS 内嵌前端）
├── apps/
│   ├── web/                     # React 19 + TypeScript + Vite + Tailwind CSS v4 + PWA 前端
│   └── gateway/                 # 极简无状态流式透传网关（限流 + 内存透传 Gotenberg）
├── .github/workflows/
│   ├── deploy-pages.yml         # 自动免费部署在线 Demo 至 GitHub Pages
│   └── release.yml              # 打 v* 标签自动构建 .exe + 便携版 ZIP 发布到 Releases
├── docs/ARCHITECTURE.md         # 系统架构与工程设计说明
└── docker-compose.yml           # Gotenberg + 无痕透传网关一键编排
```
