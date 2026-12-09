import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Khi chạy local, Vite proxy /api và /ws sang backend Spring Boot (cùng origin → cookie + CSRF hoạt động).
// Bản GitHub Pages build với --base=/DATN/ và VITE_USE_MOCK=true (xem .github/workflows/pages.yml).
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:8080',
      '/ws': { target: 'ws://localhost:8080', ws: true },
    },
  },
})
