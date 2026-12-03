import tseslint from 'typescript-eslint'
import reactHooks from 'eslint-plugin-react-hooks'

const nodeBuiltins = ['fs', 'path', 'os', 'child_process', 'crypto', 'url', 'module']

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
  nodeAndElectron: {
    group: [
      'electron',
      'electron/*',
      'node:*',
      ...nodeBuiltins,
      ...nodeBuiltins.map((m) => `${m}/*`),
    ],
    message: 'The renderer talks to main only through the preload API.',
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
    ],
    message: 'model/ is pure TypeScript: no React, state stores, rendering, audio or MIDI.',
  },
}

const restrict = (...entries) => ['error', { patterns: entries }]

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
    files: ['src/renderer/**/*.{ts,tsx}'],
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
