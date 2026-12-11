import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  // host: true permite abrir la web desde otro equipo de la red local.
  server: { host: true, port: 5173 },
  preview: { host: true, port: 4173 },
})
