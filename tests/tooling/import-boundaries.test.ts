import { resolve } from 'node:path'
import { ESLint } from 'eslint'
import { describe, expect, it } from 'vitest'

// Static imports are one rule's job, import() the other's.
const BOUNDARY_RULES = ['no-restricted-imports', 'no-restricted-syntax']
const repoRoot = resolve(import.meta.dirname, '../..')
// The paths below don't exist on disk, so type-aware parsing is turned off and
// only the boundary rule runs.
const eslint = new ESLint({
  cwd: repoRoot,
  overrideConfig: { languageOptions: { parserOptions: { projectService: false, project: null } } },
  ruleFilter: ({ ruleId }) => BOUNDARY_RULES.includes(ruleId),
})

const cases: Array<[string, string, boolean]> = [
  // [filePath, code, shouldError]
  ['src/renderer/src/audio/engine.ts', "import 'spessasynth_lib'", false],
  ['src/renderer/src/render/x.ts', "import 'spessasynth_lib'", true],
  ['src/renderer/src/midi/io.ts', "import '@tonejs/midi'", false],
  ['src/renderer/src/model/x.ts', "import '@tonejs/midi'", true],
  ['src/renderer/src/model/x.ts', "import 'react'", true],
  ['src/renderer/src/model/x.ts', "import '../render/transform'", true],
  ['src/renderer/src/model/x.ts', "import '../audio/engine'", true],
  ['src/renderer/src/model/x.ts', "import '../midi/io'", true],
  ['src/renderer/src/model/x.ts', "import '@shared/constants'", false],
  ['src/renderer/src/app/App.tsx', "import 'electron'", true],
  ['src/renderer/src/app/App.tsx', "import 'node:fs'", true],
  ['src/renderer/src/app/App.tsx', "import 'fs'", true],
  ['src/main/index.ts', "import 'electron'", false],
  ['src/renderer/src/app/App.tsx', "import 'events'", true],
  ['src/renderer/src/model/x.ts', "import '../state/project'", true],
  ['src/renderer/src/model/x.ts', "import '../features/editor/x'", true],
  ['src/renderer/src/model/x.ts', "import '../components/Button'", true],
  ['src/renderer/src/model/x.ts', "import '../app/App'", true],
  ['src/renderer/src/model/x.ts', "import './time'", false],
  ['src/shared/x.ts', "import 'spessasynth_lib'", true],
  ['src/shared/x.ts', "import '@tonejs/midi'", true],
  ['src/shared/x.ts', "import 'electron'", true],
  ['src/shared/x.ts', "import 'node:fs'", true],
  ['src/shared/x.ts', "import 'zod'", false],
  ['src/main/x.ts', "import 'spessasynth_lib'", true],
  ['src/main/x.ts', "import 'node:fs'", false],
  ['src/preload/index.ts', "import 'zod'", true],
  ['src/preload/index.ts', "import '@shared/ipc'", false],
  ['src/renderer/src/app/App.tsx', "import '../../../main/menu'", true],
  ['src/renderer/src/state/x.ts', "import '../../../preload'", true],
  ['src/shared/x.ts', "import '../main/files'", true],
  ['src/renderer/src/state/x.ts', "void import('spessasynth_lib')", true],
  ['src/renderer/src/audio/engine.ts', "void import('spessasynth_lib')", false],
  ['src/renderer/src/audio/engine.ts', "void import('@tonejs/midi')", true],
  ['src/renderer/src/midi/io.ts', "void import('@tonejs/midi')", false],
  ['src/renderer/src/model/x.ts', "void import('@tonejs/midi')", true],
  ['src/renderer/src/model/x.ts', "void import('../state/project')", true],
  ['src/renderer/src/model/x.ts', "void import('./time')", false],
  ['src/renderer/src/app/App.tsx', "void import('electron')", true],
  ['src/renderer/src/app/App.tsx', "void import('node:fs')", true],
  ['src/renderer/src/app/App.tsx', "void import('../../../main/menu')", true],
  ['src/renderer/src/state/audio.ts', "void import('../audio/spessasynth-engine')", false],
  ['src/shared/x.ts', "void import('fs')", true],
  ['src/main/x.ts', "void import('spessasynth_lib')", true],
  ['src/main/x.ts', "void import('node:fs')", false],
  ['src/preload/index.ts', "void import('zod')", true],
  ['src/renderer/src/model/x.ts', 'export default 1', true],
]

describe('import boundaries', () => {
  it.each(cases)(
    '%s: %s → error=%s',
    async (filePath, code, shouldError) => {
      const [result] = await eslint.lintText(`${code}\n`, { filePath: resolve(repoRoot, filePath) })
      expect(result?.messages.filter((m) => m.fatal)).toEqual([])
      const hit = result?.messages.some((m) => BOUNDARY_RULES.includes(m.ruleId ?? '')) ?? false
      expect(hit).toBe(shouldError)
      // The first case also starts ESLint, which takes over 5 s on a busy machine.
    },
    30_000,
  )
})
