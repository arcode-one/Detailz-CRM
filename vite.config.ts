import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwind()],
  server: {
    host: '127.0.0.1',
    port: 5188,
    strictPort: true,
    proxy: { '/api': 'http://127.0.0.1:5138' },
    fs: { deny: ['.env', '.env.*', '**/.local/**', '**/.git/**', '**/*.fig', '**/*.{crt,pem}'] },
  },
  build: { assetsDir: 'static' },
})
