export type BuildMode = 'development' | 'production'

// Delivered by a meta tag, so frame-ancestors, report-uri and sandbox are left
// out: browsers ignore them there and log an error.
const productionDirectives: ReadonlyArray<readonly [string, string]> = [
  ['default-src', "'self'"],
  // spessasynth decodes SF3 samples with WebAssembly; wasm-unsafe-eval allows compiling
  // WebAssembly only, not JS eval.
  ['script-src', "'self' 'wasm-unsafe-eval'"],
  ['style-src', "'self'"],
  ['img-src', "'self' data: blob:"],
  ['font-src', "'self'"],
  ['connect-src', "'self'"],
  ['worker-src', "'self' blob:"],
  ['media-src', "'self' blob:"],
  ['object-src', "'none'"],
  ['base-uri', "'none'"],
  ['form-action', "'none'"],
]

// Vite's dev server injects <style> tags and talks over a websocket for HMR.
const developmentAdditions: Readonly<Record<string, string>> = {
  'style-src': "'unsafe-inline'",
  'connect-src': 'ws://localhost:*',
}

export function cspFor(mode: BuildMode): string {
  return productionDirectives
    .map(([name, value]) => {
      const extra = mode === 'development' ? developmentAdditions[name] : undefined
      return `${name} ${extra ? `${value} ${extra}` : value}`
    })
    .join('; ')
}
