import { resolve } from 'path'
import { defineConfig } from 'electron-vite'
import type { Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { APP_NAME } from './src/shared/constants'
import { cspFor } from './src/shared/csp'
import { synthProcessorPlugin } from './synth-processor'

const sharedAlias = { '@shared': resolve('src/shared') }

// A meta tag rather than a header: production loads from file://, where
// response headers can't be set. The title comes from the single name source.
function documentHeadPlugin(): Plugin {
  let mode: 'development' | 'production' = 'production'
  return {
    name: 'compasillo-document-head',
    configResolved(config) {
      mode = config.command === 'serve' ? 'development' : 'production'
    },
    transformIndexHtml: {
      order: 'pre',
      handler: () => [
        {
          tag: 'meta',
          attrs: { 'http-equiv': 'Content-Security-Policy', content: cspFor(mode) },
          injectTo: 'head-prepend',
        },
        { tag: 'title', children: APP_NAME, injectTo: 'head' },
      ],
    },
  }
}

export default defineConfig({
  main: {
    resolve: { alias: sharedAlias },
  },
  preload: {
    resolve: { alias: sharedAlias },
  },
  renderer: {
    resolve: { alias: sharedAlias },
    plugins: [react(), documentHeadPlugin(), synthProcessorPlugin()],
    // Never inline assets: the bundled font must stay a separate file (OFL, and the
    // CSP has no data: for fonts).
    build: { assetsInlineLimit: 0 },
  },
})
