import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// Muss dem Namen des GitHub-Projekts entsprechen.
const base = '/trainingsplaner-app/'

export default defineConfig(({ command, isPreview }) => ({
  base: command === 'build' || isPreview ? base : '/',
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      // Neue Versionen werden nur nach Bestätigung geladen, nie mitten im Training.
      registerType: 'prompt',
      manifest: {
        name: 'Trainingsplaner',
        short_name: 'Training',
        description: 'Krafttraining planen und protokollieren',
        lang: 'de',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#0c0f12',
        theme_color: '#0f766e',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
}))
