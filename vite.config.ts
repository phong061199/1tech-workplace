import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const ALLOWED_HOSTS = ['www.2office.dpdns.org', '2office.dpdns.org', '.dpdns.org', 'localhost', '127.0.0.1'];

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          'react-vendor': ['react', 'react-dom'],
          icons: ['lucide-react'],
        },
      },
    },
  },
  server: {
    host: true,
    port: 5173,
    open: false,
    allowedHosts: ALLOWED_HOSTS,
    watch: {
      ignored: ['**/android/**', '**/data/**'],
    },
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:3001',
        changeOrigin: true,
        ws: true,
      },
      '/1Office-Workplace.apk': {
        target: 'http://127.0.0.1:3001',
        changeOrigin: true,
      },
      '/1Office-Workplace-Release.apk': {
        target: 'http://127.0.0.1:3001',
        changeOrigin: true,
      },
    },
  },
  preview: {
    host: true,
    port: 6060,
    allowedHosts: ALLOWED_HOSTS,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:3001',
        changeOrigin: true,
        ws: true,
      },
      '/1Office-Workplace.apk': {
        target: 'http://127.0.0.1:3001',
        changeOrigin: true,
      },
      '/1Office-Workplace-Release.apk': {
        target: 'http://127.0.0.1:3001',
        changeOrigin: true,
      },
      '/api/apk': {
        target: 'http://127.0.0.1:3001',
        changeOrigin: true,
      },
      '/api/download-apk': {
        target: 'http://127.0.0.1:3001',
        changeOrigin: true,
      },
    },
  },
});
