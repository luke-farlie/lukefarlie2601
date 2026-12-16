import { defineConfig } from 'astro/config'
import tailwindcss from '@tailwindcss/vite'
import vercel from '@astrojs/vercel'

export default defineConfig({
  // Every page prerenders; only /preview/* and /api/preview run as a Vercel function
  output: 'static',
  adapter: vercel(),
  vite: { plugins: [tailwindcss()] }
})
