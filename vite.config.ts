import { defineConfig } from 'vite'
import { frame } from './src/frame/plugin.ts'

export default defineConfig({
  base: './',
  plugins: [
    frame({
      name: 'Chords',
      shortName: 'Chords',
      cachePrefix: 'hargreaves',
      theme: '#4c2930',
      background: '#fff3e5',
      bar: '#4c2930',
    }),
  ],
})
