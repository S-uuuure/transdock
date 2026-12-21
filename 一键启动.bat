@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"

title TransDock 本地隐私文件工坊

where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo [提示] 未检测到 Node.js 运行环境。
  echo 你可以选择以下任意一种方式：
  echo   1. 下载 GitHub Releases 中的免安装单文件版 transdock.exe（无需任何环境，双击即用）
  echo   2. 或安装 Node.js ^(https://nodejs.org/^) 后重新双击本脚本
  echo.
  pause
  exit /b 1
)

if not exist "apps\web\dist\index.html" (
  echo [TransDock] 首次运行（源码目录），正在安装依赖并构建离线前端...
  call npm.cmd --prefix apps\web install
  if errorlevel 1 (
    echo [错误] 依赖安装失败，请检查网络连接。
    pause
    exit /b 1
  )
  call npm.cmd --prefix apps\web run build
  if errorlevel 1 (
    echo [错误] 前端构建失败。
    pause
    exit /b 1
  )
)

echo [TransDock] 正在启动本地离线服务并打开浏览器...
node scripts\local-server.mjs
pause
