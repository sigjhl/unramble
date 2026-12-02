import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Web-only config without Electron
export default defineConfig({
  plugins: [react()],
  base: './',
  // Expose both VITE_* and GEMINI_* env vars to import.meta.env
  envPrefix: ['VITE_', 'GEMINI_'],
  server: {
    host: '0.0.0.0',
    proxy: {
      '/api': {
        target: process.env.VITE_BACKEND_URL || 'http://localhost:8788',
        changeOrigin: true
      }
    }
  }
})
