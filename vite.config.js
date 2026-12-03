import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          'react-vendor': ['react', 'react-dom', 'react-router-dom'],
          'supabase-vendor': ['@supabase/supabase-js'],
          'geo-vendor': ['d3-geo', 'leaflet', 'react-leaflet', 'react-leaflet-cluster'],
          'motion-vendor': ['motion'],
          'forms-vendor': ['react-hook-form', '@hookform/resolvers', 'zod'],
        },
      },
    },
  },
  server: {
    port: 3000,
    open: false,
    host: '0.0.0.0',
    allowedHosts: true,
  },
  test: {
    exclude: [
      '**/node_modules/**',
      '**/dist/**',
      '.agents/**',
      'supabase/functions/karishma-gateway/**',
      'tests/karishma-advanced/**',
      'tests/security/**',
      'tests/e2e/**',
    ],
  },
})
