import path from 'path';
import { defineConfig, loadEnv, Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

import fs from 'fs';

function sitemapXmlPlugin(): Plugin {
  return {
    name: 'sitemap-xml-route',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = req.url ? req.url.split('?')[0] : '';
        if (url === '/sitemap.xml' || url === '/sitemap') {
          const sitemapPath = path.resolve(__dirname, 'public/sitemap.xml');
          if (fs.existsSync(sitemapPath)) {
            res.setHeader('Content-Type', 'application/xml; charset=utf-8');
            res.setHeader('Cache-Control', 'public, max-age=86400');
            res.statusCode = 200;
            res.end(fs.readFileSync(sitemapPath, 'utf-8'));
            return;
          }
        }
        next();
      });
    }
  };
}

function safeDisabledHmrClientPlugin(): Plugin {
  return {
    name: 'safe-disabled-hmr-client',
    apply: 'serve',
    enforce: 'post',
    transform(code, id) {
      if (id.includes('vite/dist/client/client.mjs')) {
        let patched = code.replace(
          'ws.send(JSON.stringify(data));',
          'if (ws && ws.readyState === 1) { ws.send(JSON.stringify(data)); }'
        );
        patched = patched.replace(
          'const socket = options.createConnection();',
          'if (typeof WebSocket === "undefined") return; const socket = options.createConnection();'
        );
        return { code: patched, map: null };
      }
    }
  };
}

export default defineConfig(({ mode }) => {
    const env = loadEnv(mode, '.', '');
    return {
      server: {
        port: 3000,
        host: '0.0.0.0',
        hmr: false,
      },
      plugins: [
        sitemapXmlPlugin(),
        safeDisabledHmrClientPlugin(),
        react(),
        VitePWA({
          registerType: 'autoUpdate',
          includeAssets: [
            'favicon.ico',
            'apple-touch-icon.png',
            'logo.png',
            'hands.jpg',
            'school_campus.jpg',
            'school_premises.jpg',
            'drone_poster.jpg',
            'pwa-192x192.png',
            'pwa-512x512.png',
            'pwa-maskable-512x512.png'
          ],
          manifest: {
            id: "/",
            name: "God's Hand International Model School",
            short_name: "God's Hand",
            description: "Official portal for God's Hand International Model School. Monitor attendance, student results, and pay fees.",
            theme_color: "#1e3a8a",
            background_color: "#0f172a",
            display: "standalone",
            orientation: "portrait-primary",
            scope: "/",
            start_url: "/",
            categories: ["education", "productivity"],
            icons: [
              {
                src: "/pwa-192x192.png",
                sizes: "192x192",
                type: "image/png"
              },
              {
                src: "/pwa-512x512.png",
                sizes: "512x512",
                type: "image/png"
              },
              {
                src: "/pwa-maskable-512x512.png",
                sizes: "512x512",
                type: "image/png",
                purpose: "maskable"
              }
            ],
            shortcuts: [
              {
                name: "Proprietor Admin Panel",
                short_name: "Admin App",
                description: "Direct entry to Proprietor Admin Panel",
                url: "/?app_entry=admin",
                icons: [{ src: "/pwa-192x192.png", sizes: "192x192" }]
              },
              {
                name: "Staff Faculty Desk",
                short_name: "Staff App",
                description: "Direct entry to Staff & Teacher Portal",
                url: "/?app_entry=staff",
                icons: [{ src: "/pwa-192x192.png", sizes: "192x192" }]
              }
            ]
          },
          workbox: {
            maximumFileSizeToCacheInBytes: 10 * 1024 * 1024,
            globPatterns: ['**/*.{js,css,html,ico,png,svg,jpg,jpeg,webp}'],
            navigateFallback: 'index.html',
            navigateFallbackDenylist: [/^\/robots\.txt$/, /^\/llms\.txt$/, /^\/sitemap\.xml$/],
            runtimeCaching: [
              {
                urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
                handler: 'CacheFirst',
                options: {
                  cacheName: 'google-fonts-cache',
                  expiration: {
                    maxEntries: 10,
                    maxAgeSeconds: 60 * 60 * 24 * 365
                  },
                  cacheableResponse: {
                    statuses: [0, 200]
                  }
                }
              },
              {
                urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
                handler: 'CacheFirst',
                options: {
                  cacheName: 'gstatic-fonts-cache',
                  expiration: {
                    maxEntries: 10,
                    maxAgeSeconds: 60 * 60 * 24 * 365
                  },
                  cacheableResponse: {
                    statuses: [0, 200]
                  }
                }
              }
            ]
          },
          devOptions: {
            enabled: true,
            type: 'module'
          }
        })
      ],
      define: {
        'process.env.API_KEY': JSON.stringify(env.GEMINI_API_KEY),
        'process.env.GEMINI_API_KEY': JSON.stringify(env.GEMINI_API_KEY)
      },
      resolve: {
        alias: {
          '@': path.resolve(__dirname, '.'),
        },
        dedupe: ['react', 'react-dom', 'react/jsx-runtime', 'react/jsx-dev-runtime']
      },
      optimizeDeps: {
        include: [
          'react',
          'react-dom',
          'react-dom/client',
          'react/jsx-runtime',
          'react/jsx-dev-runtime',
          'qrcode.react',
          'recharts',
          'react-paystack',
          'html5-qrcode',
          'jspdf',
          'jspdf-autotable',
          '@supabase/supabase-js',
          'xlsx',
          'workbox-window'
        ]
      },
      build: {
        outDir: 'dist',
        sourcemap: false,
        rollupOptions: {
          output: {
            manualChunks: {
              'react-vendor': ['react', 'react-dom'],
              'supabase': ['@supabase/supabase-js'],
            }
          }
        }
      }
    };
});
