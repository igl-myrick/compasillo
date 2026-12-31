import { readFileSync } from 'fs'
import type { Plugin } from 'vite'

const PROCESSOR = 'spessasynth_lib/dist/spessasynth_processor.min.js'
const FILE = `node_modules/${PROCESSOR}`
const DEFAULT_OPTIONS = '{sampleData:!0,copySampleData:!0}'

/**
 * The library's processor with one default changed: samples are read from the file's own
 * buffer rather than copied out of it, which halves the memory a large soundfont takes.
 * The library has the option but no way to pass it to its processor.
 */
export const withoutSampleCopies = (code: string): string => {
  const parts = code.split(DEFAULT_OPTIONS)
  if (parts.length !== 2) {
    throw new Error(`${PROCESSOR} has changed; update synth-processor.ts for it.`)
  }
  return parts.join('{sampleData:!0,copySampleData:!1}')
}

/** Serves `import url from '…/spessasynth_processor.min.js?url'` with the changed file. */
export function synthProcessorPlugin(): Plugin {
  const id = `\0${PROCESSOR}`
  const devPath = '/@synth-processor.js'
  let serving = false
  const source = (): string => withoutSampleCopies(readFileSync(FILE, 'utf8'))
  return {
    name: 'synth-processor',
    enforce: 'pre',
    configResolved(config) {
      serving = config.command === 'serve'
    },
    resolveId(imported) {
      return imported === `${PROCESSOR}?url` ? id : null
    },
    load(loading) {
      if (loading !== id) return null
      if (serving) return `export default ${JSON.stringify(devPath)}`
      const asset = this.emitFile({
        type: 'asset',
        name: 'spessasynth_processor.min.js',
        source: source(),
      })
      return `export default import.meta.ROLLUP_FILE_URL_${asset}`
    },
    configureServer(server) {
      server.middlewares.use(devPath, (_request, response) => {
        response.setHeader('Content-Type', 'text/javascript')
        response.end(source())
      })
    },
  }
}
