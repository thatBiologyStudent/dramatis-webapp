import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig, type Plugin} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

/**
 * Serves addon/manifest.json at /manifest.json on the dev server and emits it
 * into the build, so Mezzanine's Developer mode can fetch <url>/manifest.json
 * and the packed addon carries it. Also strips the Google Fonts links from
 * index.html in the addon build: the addon CSP allows no remote styles, so the
 * font stacks fall back to system fonts there.
 */
function addonManifestPlugin(): Plugin {
  const manifestPath = path.resolve(__dirname, 'addon/manifest.json');
  const read = () => fs.readFileSync(manifestPath);
  return {
    name: 'dramatis-addon-manifest',
    configureServer(server) {
      server.middlewares.use('/manifest.json', (_req, res) => {
        res.setHeader('content-type', 'application/json');
        res.end(read());
      });
    },
    generateBundle() {
      this.emitFile({type: 'asset', fileName: 'manifest.json', source: read()});
      // The manifest's icon must sit next to it in the package.
      this.emitFile({
        type: 'asset',
        fileName: 'icon.png',
        source: fs.readFileSync(path.resolve(__dirname, 'addon/icon.png')),
      });
    },
    transformIndexHtml(html) {
      return html
        .replace(/\s*<link rel="preconnect"[^>]*>/g, '')
        .replace(/\s*<link\s+href="https:\/\/fonts\.googleapis\.com[^>]*>/g, '');
    },
  };
}

/**
 * Web builds only: resolve the addon-only font module (src/addon/fonts.ts) to
 * an empty stub. main.tsx imports it dynamically behind IS_ADDON, but Rollup
 * keeps dynamic imports even in statically dead branches — without this stub
 * the web build would emit the @fontsource woff2 files (and the PWA would
 * precache them). Addon builds resolve the real module.
 */
function stubAddonFontsPlugin(): Plugin {
  const stubId = '\0stub-addon-fonts';
  return {
    name: 'stub-addon-fonts',
    enforce: 'pre',
    resolveId(source) {
      if (source === './addon/fonts' || source.endsWith('/addon/fonts')) {
        return stubId;
      }
      return null;
    },
    load(id) {
      if (id === stubId) {
        return 'export function installAddonFonts() {}';
      }
      return null;
    },
  };
}

export default defineConfig(({mode}) => {
  // Addon build: npm run build:addon / dev:addon (mode "addon", see .env.addon).
  // The web build keeps every setting it had before.
  const isAddon = mode === 'addon' || process.env.VITE_MEZZANINE_ADDON === '1';
  // Path the app is served under, e.g. /tools/dramatis/ on thatbio.vercel.app. Defaults to /.
  // Addon builds use relative paths: Mezzanine serves the files from a sub-path.
  const base = isAddon ? './' : process.env.APP_BASE || '/';
  const outDir = isAddon ? 'dist-addon' : 'dist';
  return {
    base,
    build: {
      outDir,
    },
    plugins: [
      react(),
      tailwindcss(),
      ...(!isAddon ? [stubAddonFontsPlugin()] : []),
      ...(isAddon
        ? [addonManifestPlugin()]
        : [
            VitePWA({
              registerType: 'autoUpdate',
              includeAssets: ['favicon.png', 'favicon-32.png', 'apple-touch-icon.png', 'logo.webp', 'pwa-192x192.png', 'pwa-512x512.png', 'pwa-maskable-512x512.png'],
              manifest: {
                id: base,
                name: 'Dramatis — RP Character Studio',
                short_name: 'Dramatis',
                description: 'Step-by-step RP bot character studio with pluggable creator preset layouts, manual drafting, and OpenAI-compatible AI co-writing.',
                theme_color: '#0B0B0D',
                background_color: '#0B0B0D',
                display: 'standalone',
                start_url: base,
                scope: base,
                icons: [
                  {
                    src: 'pwa-192x192.png',
                    sizes: '192x192',
                    type: 'image/png',
                    purpose: 'any',
                  },
                  {
                    src: 'pwa-512x512.png',
                    sizes: '512x512',
                    type: 'image/png',
                    purpose: 'any',
                  },
                  {
                    src: 'pwa-maskable-512x512.png',
                    sizes: '512x512',
                    type: 'image/png',
                    purpose: 'maskable',
                  },
                ],
              },
              workbox: {
                globPatterns: ['**/*.{js,css,html,ico,png,svg,jpg,woff,woff2}'],
                navigateFallbackDenylist: [/\/api\//],
                runtimeCaching: [
                  {
                    urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
                    handler: 'CacheFirst',
                    options: {
                      cacheName: 'google-fonts-cache',
                      expiration: {
                        maxEntries: 10,
                        maxAgeSeconds: 60 * 60 * 24 * 365,
                      },
                      cacheableResponse: {
                        statuses: [0, 200],
                      },
                    },
                  },
                  {
                    urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
                    handler: 'CacheFirst',
                    options: {
                      cacheName: 'gstatic-fonts-cache',
                      expiration: {
                        maxEntries: 10,
                        maxAgeSeconds: 60 * 60 * 24 * 365,
                      },
                      cacheableResponse: {
                        statuses: [0, 200],
                      },
                    },
                  },
                ],
              },
              // No service worker while running locally (Start Dramatis.bat / npm run dev): the dev worker
              // hangs behind the Express middleware, and the local app needs no offline copy anyway.
              devOptions: {
                enabled: false,
              },
            }),
          ]),
      // Copies src/assets into the build output so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, outDir);
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // Addon dev server (npm run dev:addon): plain Vite on 5191, CORS open —
      // Mezzanine's addon frames have origin "null", which only passes with
      // Access-Control-Allow-Origin: *.
      ...(isAddon ? {port: 5191, strictPort: true, cors: {origin: '*'}} : {}),
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
