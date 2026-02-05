import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  optimizeDeps: {
    // snarkjs contains WASM references that can confuse the optimizer
    exclude: ['snarkjs']
  },
  build: {
    target: 'esnext'
  },
  server: {
    headers: {
      // Required for SharedArrayBuffer (if snarkjs uses threading)
      'Cross-Origin-Embedder-Policy': 'require-corp',
      'Cross-Origin-Opener-Policy': 'same-origin',
    }
  }
})
