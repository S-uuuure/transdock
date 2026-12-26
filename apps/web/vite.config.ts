import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: './',
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: 'TransDock — 本地隐私文件工坊',
        short_name: 'TransDock',
        description: '隐私优先、本地极速的全能文件格式转换与精准压制工作台',
        theme_color: '#0f172a',
        background_color: '#f8fafc',
        display: 'standalone',
        icons: []
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,wasm}'],
        maximumFileSizeToCacheInBytes: 10 * 1024 * 1024
      }
    })
  ],
  server: {
    port: 5173,
    headers: {
      // Enable Cross-Origin Isolation for SharedArrayBuffer (multi-threaded FFmpeg.wasm & ZetaJS)
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'require-corp'
    }
  },
  preview: {
    port: 4173,
    headers: {
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'require-corp'
    }
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('react-dom') || id.includes('/react/') || id.includes('\\react\\') || id.includes('scheduler')) {
              return 'vendor-react';
            }
            if (id.includes('lucide-react')) return 'vendor-icons';
            if (id.includes('pdfjs-dist')) return 'engine-pdfjs';
            if (id.includes('pdf-lib')) return 'engine-pdflib';
            if (id.includes('docx-preview') || id.includes('jszip')) return 'engine-docx';
            if (id.includes('@ffmpeg')) return 'engine-ffmpeg';
            if (id.includes('libheif-js')) return 'engine-heif';
            if (id.includes('fflate')) return 'vendor-fflate';
          }
        }
      }
    }
  },
  optimizeDeps: {
    exclude: ['@ffmpeg/ffmpeg', '@ffmpeg/util']
  }
});
