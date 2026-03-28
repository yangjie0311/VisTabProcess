import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { cpSync, mkdirSync, existsSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'copy-monaco-editor',
      closeBundle() {
        const src = resolve(__dirname, 'node_modules/monaco-editor/min/vs')
        const dest = resolve(__dirname, 'dist/monaco-editor/vs')
        if (existsSync(src)) {
          mkdirSync(dest, { recursive: true })
          cpSync(src, dest, { recursive: true })
        }
      }
    }
  ],
  server: {
    port: 3000,
    host: true
  }
})
