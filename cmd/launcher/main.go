package main

import (
	"embed"
	"fmt"
	"io/fs"
	"net"
	"net/http"
	"os"
	"os/exec"
	"path"
	"runtime"
	"strings"
)

//go:embed all:webdist
var embeddedFiles embed.FS

func openBrowser(url string) {
	var cmd *exec.Cmd
	switch runtime.GOOS {
	case "windows":
		cmd = exec.Command("cmd", "/c", "start", "", url)
	case "darwin":
		cmd = exec.Command("open", url)
	default:
		cmd = exec.Command("xdg-open", url)
	}
	_ = cmd.Start()
}

func listenLocal(startPort int) (net.Listener, int, error) {
	for port := startPort; port < startPort+30; port++ {
		ln, err := net.Listen("tcp", fmt.Sprintf("127.0.0.1:%d", port))
		if err == nil {
			return ln, port, nil
		}
	}
	return nil, 0, fmt.Errorf("no available local port found")
}

func main() {
	subFS, err := fs.Sub(embeddedFiles, "webdist")
	if err != nil {
		fmt.Fprintf(os.Stderr, "failed to mount embedded webdist: %v\n", err)
		os.Exit(1)
	}

	fileServer := http.FileServer(http.FS(subFS))

	handler := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		// Enable Cross-Origin Isolation for SharedArrayBuffer (multi-threaded WASM)
		w.Header().Set("Cross-Origin-Opener-Policy", "same-origin")
		w.Header().Set("Cross-Origin-Embedder-Policy", "require-corp")

		cleanPath := strings.TrimPrefix(path.Clean(r.URL.Path), "/")
		if cleanPath == "" || cleanPath == "." {
			cleanPath = "index.html"
		}

		// SPA fallback when requested route does not map to a static file
		if _, err := fs.Stat(subFS, cleanPath); err != nil {
			r2 := r.Clone(r.Context())
			r2.URL.Path = "/"
			fileServer.ServeHTTP(w, r2)
			return
		}

		fileServer.ServeHTTP(w, r)
	})

	ln, port, err := listenLocal(4173)
	if err != nil {
		fmt.Fprintf(os.Stderr, "启动本地服务失败: %v\n", err)
		os.Exit(1)
	}

	url := fmt.Sprintf("http://127.0.0.1:%d", port)
	fmt.Println("=================================================")
	fmt.Println("  TransDock 单文件离线版已启动（零依赖 · 零上传）")
	fmt.Printf("  访问地址: %s\n", url)
	fmt.Println("  COOP/COEP 跨源隔离: 已开启 (SharedArrayBuffer)")
	fmt.Println("  关闭本窗口即可退出服务")
	fmt.Println("=================================================")

	openBrowser(url)

	if err := http.Serve(ln, handler); err != nil {
		fmt.Fprintf(os.Stderr, "服务异常退出: %v\n", err)
		os.Exit(1)
	}
}
