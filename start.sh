#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

if ! command -v node >/dev/null 2>&1; then
  echo "[提示] 未检测到 Node.js，请安装 Node.js 或直接下载 GitHub Releases 中的单文件二进制版。"
  exit 1
fi

if [ ! -f "apps/web/dist/index.html" ]; then
  echo "[TransDock] 首次运行（源码目录），正在安装依赖并构建离线前端..."
  npm --prefix apps/web install
  npm --prefix apps/web run build
fi

echo "[TransDock] 正在启动本地离线服务并打开浏览器..."
node scripts/local-server.mjs
