import manropeLicense from '../../assets/fonts/OFL.txt?raw'
import appLicense from '../../../../../LICENSE?raw'
import ccBy from '../../../../../resources/licenses/CC-BY-3.0.txt?raw'
import pianoNotice from '../../../../../resources/soundfonts/YDP-GrandPiano-20160804.txt?raw'

export type Credit = {
  name: string
  /** The npm package, for one that is. */
  package?: string
  version?: string
  author: string
  license: string
  /** Source, changes and links, above the license text. */
  notes?: string
  text: string
}

// Each package's own license file and version, as installed, so neither can go stale.
// A glob rather than imports: most packages don't export these files, and the import
// boundaries rightly keep the synth and MIDI libraries out of this folder.
const NODE_MODULES = '../../../../../node_modules/'
const TEXTS = import.meta.glob<string>(
  [
    '../../../../../node_modules/{react,react-dom,scheduler,zustand,immer,zod}/LICENSE',
    '../../../../../node_modules/{midi-file,fflate}/LICENSE*',
    '../../../../../node_modules/{spessasynth_lib,spessasynth_core,stb-vorbis,electron}/LICENSE',
  ],
  { query: '?raw', import: 'default', eager: true },
)
const VERSIONS = import.meta.glob<string>(
  [
    '../../../../../node_modules/{react,react-dom,scheduler,zustand,immer,zod}/package.json',
    '../../../../../node_modules/{midi-file,fflate}/package.json',
    '../../../../../node_modules/{spessasynth_lib,spessasynth_core,stb-vorbis,electron}/package.json',
  ],
  { import: 'version', eager: true },
)

const packageCredit = (
  name: string,
  packageName: string,
  about: Pick<Credit, 'author' | 'license' | 'notes'>,
): Credit => {
  const folder = `${NODE_MODULES}${packageName}/`
  const file = Object.keys(TEXTS).find((path) => path.startsWith(`${folder}LICENSE`))
  const text = file === undefined ? undefined : TEXTS[file]
  const version = VERSIONS[`${folder}package.json`]
  // The tests load this file, so a package that drops its license can't slip through.
  if (text === undefined || version === undefined) throw new Error(`No license for ${packageName}`)
  return { name, package: packageName, version, text, ...about }
}

export const APP_LICENSE_TEXT = appLicense

const META = 'Meta Platforms, Inc. and affiliates'

export const CREDITS: readonly Credit[] = [
  {
    name: 'YDP Grand Piano',
    author: 'roberto@zenvoid.org, for the FreePats project',
    license: 'CC BY 3.0',
    notes: [
      'The built-in soundfont, release 2016-08-04, from the FreePats project: https://freepats.zenvoid.org/',
      'Built from the Zenph Studios Yamaha Disklavier Pro Piano Multisamples for OLPC.',
      'License: http://creativecommons.org/licenses/by/3.0/',
      'Changes: converted from SF2 to SF3 (Ogg Vorbis compressed samples) with sf3convert. No other changes.',
    ].join('\n'),
    text: `${pianoNotice.trimEnd()}\n\n\n${ccBy}`,
  },
  {
    name: 'Manrope',
    author: 'The Manrope Project Authors',
    license: 'OFL 1.1',
    notes: 'The font, unmodified: https://github.com/googlefonts/manrope',
    text: manropeLicense,
  },
  packageCredit('Electron', 'electron', {
    author: 'Electron contributors and GitHub Inc.',
    license: 'MIT',
    notes:
      'https://github.com/electron/electron\nIncludes Chromium and other open source software. Their licenses are in LICENSES.chromium.html, installed with the app.',
  }),
  packageCredit('React', 'react', { author: META, license: 'MIT', notes: 'https://react.dev' }),
  packageCredit('React DOM', 'react-dom', {
    author: META,
    license: 'MIT',
    notes: 'https://react.dev',
  }),
  packageCredit('Scheduler', 'scheduler', {
    author: META,
    license: 'MIT',
    notes: 'https://react.dev',
  }),
  packageCredit('Zustand', 'zustand', {
    author: 'Paul Henschel',
    license: 'MIT',
    notes: 'https://github.com/pmndrs/zustand',
  }),
  packageCredit('Immer', 'immer', {
    author: 'Michel Weststrate',
    license: 'MIT',
    notes: 'https://github.com/immerjs/immer',
  }),
  packageCredit('Zod', 'zod', {
    author: 'Colin McDonnell',
    license: 'MIT',
    notes: 'https://zod.dev',
  }),
  packageCredit('SpessaSynth', 'spessasynth_lib', {
    author: 'spessasus',
    license: 'Apache-2.0',
    // The change is in synth-processor.ts.
    notes:
      'https://github.com/spessasus/spessasynth_lib\nChanges: its audio processor reads samples from the loaded file instead of copying them.',
  }),
  packageCredit('SpessaSynth core', 'spessasynth_core', {
    author: 'spessasus',
    license: 'Apache-2.0',
    notes: 'https://github.com/spessasus/spessasynth_core',
  }),
  packageCredit('stb-vorbis', 'stb-vorbis', {
    author: 'spessasus',
    license: 'Apache-2.0',
    notes:
      'https://github.com/spessasus/stb-vorbis\nIncludes stb_vorbis by Sean Barrett (public domain or MIT): https://github.com/nothings/stb',
  }),
  packageCredit('fflate', 'fflate', {
    author: 'Arjun Barrett',
    license: 'MIT',
    notes: 'https://github.com/101arrowz/fflate',
  }),
  packageCredit('midi-file', 'midi-file', {
    author: 'Carter Thaxton',
    license: 'MIT',
    notes: 'https://github.com/carter-thaxton/midi-file',
  }),
]
