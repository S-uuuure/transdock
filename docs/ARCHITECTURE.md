# TransDock 系统架构说明

## 1. 整体数据流与隐私边界

```mermaid
flowchart LR
    U[用户文件: 拖拽 / 选择 / Ctrl+V] --> P[前端元数据探测\nformat / size / dims / duration / pdf-pages]
    P --> Q[统一任务队列\n支持取消 / 进度 / 前后体积对比 / ZIP 打包]
    Q --> A[模块 A: 图片引擎\nCanvas + 二分搜索画质 + EXIF 剥离]
    Q --> B[模块 B: 音视频引擎\nFFmpeg.wasm / 本地 GIF89a & 码率压制]
    Q --> C[模块 C: PDF 引擎\npdf.js 渲染 + pdf-lib 重组]
    Q --> D{模块 D: Office 三层路由}
    D -->|Tier 1 联网默认| G[自建极简网关\n限流 + 内存透传] --> GT[Gotenberg 容器\nread_only + tmpfs 即焚]
    D -->|Tier 2 离线增强| Z[ZetaJS LibreOffice WASM\n+ Local Font Access API]
    D -->|Tier 3 零依赖兜底| DP[docx-preview 本地渲染\n浏览器矢量打印 PDF]
```

## 2. 关键工程实现细节

1. **跨源隔离 (Cross-Origin Isolation)**
   - Vite 开发与预览服务器自动注入 `Cross-Origin-Opener-Policy: same-origin` 与 `Cross-Origin-Embedder-Policy: require-corp`，解锁 `SharedArrayBuffer`，为多线程 FFmpeg.wasm 与 ZetaJS 提供基础环境。
2. **卡红线精准压缩算法**
   - 对目标体积上限（如 `200KB` / `500KB`），先在质量区间 `[0.08, 0.96]` 进行 7 轮二分搜索，最大化主观画质；
   - 若最低质量仍超出红线，则逐轮按 `0.82` 比例微缩分辨率并继续搜索，确保输出体积严格达标。
3. **无状态零落盘后端设计**
   - `docker-compose.yml` 中 Gotenberg 容器启用 `read_only: true` 并挂载内存盘 `tmpfs: /tmp`，网关层全内存流式转发，附带 IP 滑动窗口限流与体积校验。
