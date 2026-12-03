import tseslint from 'typescript-eslint'
import reactHooks from 'eslint-plugin-react-hooks'
import { builtinModules } from 'node:module'

const nodeBuiltins = builtinModules.filter((m) => !m.startsWith('_'))

// Flat config replaces (does not merge) a rule configured in an earlier object,
// so each folder lists its complete set of bans.
const ban = {
  spessasynth: {
    group: ['spessasynth_lib', 'spessasynth_lib/*'],
    message: 'Only renderer/src/audio/ may use spessasynth_lib.',
  },
  tonejsMidi: {
    group: ['@tonejs/midi', '@tonejs/midi/*'],
    message: 'Only renderer/src/midi/ may use @tonejs/midi.',
  },
  // Bare module names go in `paths` (exact match): as gitignore-style patterns they
  // would also match local files such as '@shared/constants'.
  nodeAndElectron: {
    paths: ['electron', ...nodeBuiltins],
    group: ['electron/*', 'node:*'],
    message: 'Renderer and shared code reach Node and Electron only through the preload API.',
  },
  modelOnly: {
    group: [
      'react',
      'react/*',
      'react-dom',
      'react-dom/*',
      'zustand',
      'zustand/*',
      '**/render',
      '**/render/**',
      '**/audio',
      '**/audio/**',
      '**/midi',
      '**/midi/**',
      '**/state',
      '**/state/**',
      '**/components',
      '**/components/**',
      '**/features',
      '**/features/**',
      '**/app',
      '**/app/**',
    ],
    message: 'model/ is pure TypeScript: no React, state stores, UI, rendering, audio or MIDI.',
  },
  // A sandboxed preload can only require electron at runtime; shared code is bundled in.
  preloadOnly: {
    regex: '^(?!electron$|@shared/|\.\./shared/).*',
    message: 'The sandboxed preload may import only electron and shared code.',
  },
}

const restrict = (...entries) => [
  'error',
  {
    paths: entries.flatMap(({ paths = [], message }) => paths.map((name) => ({ name, message }))),
    patterns: entries
      .map(({ paths: _paths, ...pattern }) => pattern)
      .filter((pattern) => pattern.group || pattern.regex),
  },
]

export default tseslint.config(
  {
    ignores: [
      'out/**',
      'dist/**',
      'node_modules/**',
      'docs/**',
      '.superpowers/**',
      'test-results/**',
      'playwright-report/**',
    ],
  },
  {
    files: ['**/*.{ts,tsx}'],
    extends: [...tseslint.configs.strictTypeChecked],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.web.json', './tsconfig.tooling.json'],
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/ban-ts-comment': [
        'error',
        { 'ts-expect-error': 'allow-with-description', 'ts-ignore': true, 'ts-nocheck': true },
      ],
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
    },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['**/*.config.*'],
    rules: {
      'no-restricted-syntax': [
        'error',
        { selector: 'ExportDefaultDeclaration', message: 'Use named exports.' },
      ],
    },
  },
  {
    files: ['src/renderer/**/*.tsx'],
    plugins: { 'react-hooks': reactHooks },
    rules: reactHooks.configs.recommended.rules,
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    rules: { 'no-restricted-imports': restrict(ban.spessasynth, ban.tonejsMidi) },
  },
  {
    files: ['src/preload/**/*.ts'],
    rules: { 'no-restricted-imports': restrict(ban.preloadOnly) },
  },
  {
    files: ['src/shared/**/*.ts', 'src/renderer/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': restrict(ban.spessasynth, ban.tonejsMidi, ban.nodeAndElectron),
    },
  },
  {
    files: ['src/renderer/src/audio/**/*.{ts,tsx}'],
    rules: { 'no-restricted-imports': restrict(ban.tonejsMidi, ban.nodeAndElectron) },
  },
  {
    files: ['src/renderer/src/midi/**/*.{ts,tsx}'],
    rules: { 'no-restricted-imports': restrict(ban.spessasynth, ban.nodeAndElectron) },
  },
  {
    files: ['src/renderer/src/model/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': restrict(
        ban.spessasynth,
        ban.tonejsMidi,
        ban.nodeAndElectron,
        ban.modelOnly,
      ),
    },
  },
)
