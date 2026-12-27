import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        // Hostinger serves .mjs as text/plain. Module workers require JavaScript.
        assetFileNames: asset => asset.name?.endsWith('pdf.worker.min.mjs')
          ? 'assets/pdf.worker-[hash].js'
          : 'assets/[name]-[hash][extname]',
      },
    },
  },
  server: {
    port: 3000, // Industry standard frontend port
    strictPort: true,
  }
})