import { defineConfig } from 'vite'
import { frame } from './src/frame/plugin.ts'

export default defineConfig({
  base: './',
  plugins: [
    frame({
      name: 'Chords',
      shortName: 'Chords',
      cachePrefix: 'hargreaves',
      theme: '#2f241d',
      background: '#f1ead9',
      bar: '#2f241d',
    }),
  ],
})
