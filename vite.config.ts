import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

export default defineConfig(({ mode, command }) => {
  const { PORT = '3000' } = loadEnv(mode, process.cwd(), '')
  return {
    root: 'client',
    plugins: [react()],
    // A leftover development setting in a local .env must never ship React's debug bundle.
    define: command === 'build' ? { 'process.env.NODE_ENV': JSON.stringify('production') } : {},
    build: { outDir: '../dist/client', emptyOutDir: true },
    server: {
      port: 5173,
      strictPort: true,
      host: '127.0.0.1',
      proxy: {
        '^/(auth|readings|reports|doctor|health)(/|\\?|$)': 'http://127.0.0.1:' + PORT,
      },
    },
  }
})
