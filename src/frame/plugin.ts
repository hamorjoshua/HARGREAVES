import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, writeFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import type { Plugin } from 'vite'

type Config = {
  name: string
  shortName: string
  cachePrefix: string
  theme: string
  background: string
  bar: string
}
export function frame(config: Config): Plugin {
  const data = {
    name: config.name,
    short_name: config.shortName,
    start_url: './',
    scope: './',
    display: 'standalone',
    orientation: 'portrait',
    theme_color: config.theme,
    background_color: config.background,
    icons: ['icon-192', 'icon-512', 'maskable-512'].map((s) => {
      const n = s.split('-')[1]
      return {
        src: './' + s + '.png',
        sizes: n + 'x' + n,
        type: 'image/png',
        purpose: s.startsWith('maskable') ? 'maskable' : 'any',
      }
    }),
  }
  return {
    configureServer(server) {
      server.middlewares.use('/manifest.webmanifest', (_req, res) => {
        res.setHeader('Content-Type', 'application/manifest+json')
        res.end(JSON.stringify(data))
      })
    },
    name: 'offline-frame',
    enforce: 'post',
    transformIndexHtml(html) {
      const launch = readdirSync('public/launch')
        .map((f) => {
          const [, w, h, scale] = f.match(/(\d+)x(\d+)@(\d+)\.png$/)!
          return `<link rel="apple-touch-startup-image" href="./launch/${f}" media="(device-width: ${Math.min(+w!, +h!)}px) and (device-height: ${Math.max(+w!, +h!)}px) and (-webkit-device-pixel-ratio: ${scale}) and (orientation: ${Number(w) < Number(h) ? 'portrait' : 'landscape'})">`
        })
        .join('\n')
      return html.replace(
        '</head>',
        `<title>${config.name}</title>
 <meta name="apple-mobile-web-app-title" content="${config.shortName}">
 <meta name="theme-color" content="${config.theme}">
 <style>:root{--bar:${config.bar};--paper:${config.background}}</style>
 ${launch}</head>`,
      )
    },
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'manifest.webmanifest',
        source: JSON.stringify(data),
      })
    },
    writeBundle(options) {
      const out = options.dir!
      const files = readdirSync(out, { recursive: true, encoding: 'utf8' })
        .filter((f) => f !== 'sw.js' && !readDir(f))
        .sort()
      function readDir(f: string) {
        return statSync(join(out, f)).isDirectory()
      }
      const hash = createHash('sha256')
      for (const file of files) hash.update(file).update(readFileSync(join(out, file)))
      const version = hash.digest('hex').slice(0, 12)
      const precache = JSON.stringify(files.map((f) => f.replaceAll('\\', '/')))
      writeFileSync(
        join(out, 'sw.js'),
        `
const scope = self.registration.scope;
const prefix = \`${config.cachePrefix}:\${scope}:\`;
const cacheName = prefix + '${version}';
const urls = ${precache}.map((path) => new URL(path, scope).href);
const index = new URL('index.html', scope).href;

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(cacheName).then((cache) =>
    cache.addAll(urls.map((url) => new Request(url, { cache: 'reload' })))
  ));
});

self.addEventListener('message', event => {
  if (event.data === 'activate-update') event.waitUntil(self.skipWaiting());
  if (event.data === 'clean-caches') event.waitUntil(cleanCaches());
});

// Each page asks for this once it has loaded. Older caches stay while another window may still need them,
// or while a newer version is downloading or waiting, because its cache would look out of date from here.
async function cleanCaches() {
  const keys = await caches.keys();
  const windows = (await self.clients.matchAll({includeUncontrolled:true})).filter(client => client.url.startsWith(scope));
  if (windows.length > 1 || self.registration.installing || self.registration.waiting) return;
  for (const key of keys) {
    if (key.startsWith(prefix) && key !== cacheName) await caches.delete(key);
  }
}

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    // During an explicitly requested update, other windows may still use old hashed assets.
    if (!(await self.clients.matchAll({includeUncontrolled:true})).some(client => client.url.startsWith(scope))) {
      for (const key of await caches.keys()) {
        if (key.startsWith(prefix) && key !== cacheName) await caches.delete(key);
      }
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || !request.url.startsWith(scope)) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      caches.open(cacheName).then(async (cache) => await cache.match(index) || fetch(request))
    );
  } else if (!urls.includes(request.url) && request.url.startsWith(new URL('assets/', scope).href)) {
    event.respondWith((async () => {
      for (const key of await caches.keys()) {
        if (!key.startsWith(prefix)) continue;
        const found = await caches.match(request, {cacheName:key});
        if (found) return found;
      }
      return fetch(request);
    })());
  } else if (urls.includes(request.url)) {
    event.respondWith(
      caches.open(cacheName).then(async (cache) => await cache.match(request.url) || fetch(request))
    );
  }
});`,
      )
    },
  }
}
