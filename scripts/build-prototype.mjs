import { build } from 'vite'
import react from '@vitejs/plugin-react'
import { writeFileSync } from 'node:fs'

// Автономный прототип должен работать по file:// без сервера и ES-модулей.
const result = await build({
  configFile: false,
  plugins: [react()],
  define: { 'process.env.NODE_ENV': JSON.stringify('production') },
  build: {
    write: false,
    lib: { entry: 'src/prototype.tsx', formats: ['iife'], name: 'DetailzControls' },
    reportCompressedSize: false,
  },
})
const file = (Array.isArray(result) ? result[0] : result).output.find((item) => item.type === 'chunk')
writeFileSync('prototype-controls.js', file.code)
