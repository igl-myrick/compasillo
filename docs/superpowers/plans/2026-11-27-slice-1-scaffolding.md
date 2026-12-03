# Slice 1: Scaffolding Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An empty, secure Electron window that builds, lints, type-checks, unit-tests, end-to-end-tests and packages on Windows, macOS and Linux in CI.

**Architecture:** electron-vite React + TypeScript template, stripped to the locked stack. Main, preload and renderer each get a strict tsconfig. Identity values (app name, project extension, format ID, PPQ) live once in `src/shared/`. ESLint enforces the import boundaries from day one, before the folders they guard have code.

**Tech Stack:** Electron, electron-vite, electron-builder, TypeScript (strict), React 19, pnpm, ESLint (flat config) + typescript-eslint, Prettier, Vitest, Playwright, GitHub Actions.

**Spec:** `ARCHITECTURE_SPEC.md` (§9 Slice 1, D22, D26) and `CLAUDE.md`. Read both before starting.

## Global Constraints

- No dependency may be added beyond the `CLAUDE.md` locked stack plus: `@vitejs/plugin-react`, the needed `@types/*`, Vitest, `@playwright/test`, ESLint, typescript-eslint, Prettier, `eslint-plugin-react-hooks`. Anything else needs the maintainer's yes in conversation.
- Remove `electron-updater`, every `@electron-toolkit/*` package, and `dev-app-update.yml` from the template.
- `.npmrc`: `node-linker=hoisted` and `save-exact=true`. Commit `pnpm-lock.yaml`.
- Script names: `dev`, `build`, `typecheck`, `lint`, `format`, `test`, `test:e2e`, `package`.
- Windows: `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`. Never weaken these.
- The app name is never hard-coded outside `package.json` (`productName`) and `src/shared/constants.ts`.
- `PROJECT_FORMAT_ID` is the literal `"compasillo-project"` and never changes.
- `PPQ = 480`.
- No network access at runtime. No remote assets.
- No asset (icon, font, image, sound) without its license file and a `THIRD_PARTY_NOTICES.md` entry. Template demo assets and icons are deleted, not kept.
- macOS: ad-hoc signed (`identity: "-"`), not notarized. Never the Mac App Store.
- Unit tests sit next to the code as `*.test.ts`. Repository-tooling tests go in `tests/tooling/`. Playwright tests go in `tests/e2e/`. Fixtures go in `tests/fixtures/`.
- Pushing to GitHub is an outward action: ask the maintainer before the first push.

## Review Focus

1. **A developer on a different OS than the CI runner.** Line endings must not break Prettier or lint on Windows. `.gitattributes` forces LF, and Task 2 adds a check that `pnpm lint` and `pnpm format --check` pass on a fresh Windows checkout.
2. **Sandboxed preload breaking silently.** With `sandbox: true`, the preload can only `require` a few Electron modules. A preload that imports anything else fails at runtime with only a console error. Task 4's e2e test asserts the preload API object exists in the page.
3. **The CSP blocking the production build but not dev.** Dev and production get different policies. Task 4 runs against the *built* app and asserts the production policy is the one in effect.
4. **Template leftovers bringing back banned packages or assets.** Task 1 ends with a search proving no `@electron-toolkit`, `electron-updater` or template image remains.
5. **Linux CI packaging failing on `rpm`.** Ubuntu runners lack `rpmbuild`. Task 6 installs it before `pnpm package`.

---

### Task 1: Scaffold and strip the template

**Files:**
- Create: everything from the electron-vite `react-ts` template, moved into the repository root
- Create: `.npmrc`, `.nvmrc`, `.gitignore`, `.gitattributes`
- Modify: `package.json`, `tsconfig.json`, `tsconfig.node.json`, `tsconfig.web.json`, `src/main/index.ts`, `src/preload/index.ts`, `src/preload/index.d.ts`, `src/renderer/src/App.tsx`, `src/renderer/src/main.tsx`
- Delete: `dev-app-update.yml`, `resources/icon.png`, `build/icon.*`, `src/renderer/src/assets/*`, `src/renderer/src/components/Versions.tsx`, the template ESLint and Prettier configs (replaced in Task 2)

**Interfaces:**
- Produces: a repository whose `pnpm build` and `pnpm typecheck` pass, with an empty React root rendering one `<main>` element.

- [ ] **Step 1: Generate the template outside the repo.**
  In the scratchpad, run `pnpm create @quick-start/electron@latest compasillo-template --template react-ts`. Decline any updater or extra-plugin prompts. Copy every file except `.git` and `node_modules` into the repository root. `CLAUDE.md`, `ARCHITECTURE_SPEC.md` and `docs/` already exist there: don't overwrite them.

- [ ] **Step 2: Initialize git.**
  Run `git init -b main`. Add `.gitattributes` containing `* text=auto eol=lf`. Make sure `.gitignore` covers `node_modules`, `out`, `dist`, `test-results`, `playwright-report`, `.superpowers/` (brainstorming scratch files, `UI_SPEC.md` §13).

- [ ] **Step 3: Strip the template.**
  - Remove from `package.json`: `electron-updater`, every `@electron-toolkit/*`, `eslint-plugin-react`, `eslint-plugin-react-refresh`, and anything else not allowed by Global Constraints.
  - Replace the `@electron-toolkit/tsconfig` bases with standalone configs: `"strict": true`, `"noUncheckedIndexedAccess": true`, `"exactOptionalPropertyTypes": true`, `"resolveJsonModule": true`, path alias `@shared/*` → `src/shared/*` in all three.
  - In `src/main/index.ts`, replace `is.dev` with `!app.isPackaged`, replace `electronApp.setAppUserModelId(...)` with `app.setAppUserModelId(...)` (Windows only, via `process.platform === 'win32'`), and drop `optimizer`.
  - Empty the preload (Task 3 fills it).
  - Reduce `App.tsx` to `export function App(): React.JSX.Element { return <main /> }`, with a named export. Update `main.tsx` to match.
  - Delete the template demo assets and icons listed above.

- [ ] **Step 4: Pin package manager settings.**
  `.npmrc`:
  ```
  node-linker=hoisted
  save-exact=true
  ```
  Set `"packageManager"` in `package.json` to the pnpm version in use.

- [ ] **Step 5: Install the locked stack at exact versions.**
  Run `pnpm add zustand immer zod spessasynth_lib @tonejs/midi`. Use the latest stable React 19 and Electron the template resolves. Check that no `^` or `~` remains in `package.json`.

- [ ] **Step 6: Pin Node.**
  Run `pnpm exec electron -p "process.versions.node"`. Write that major version to `.nvmrc`. Set `"engines": { "node": ">=<that major>" }`.

- [ ] **Step 7: Name the scripts.**
  `package.json` scripts must be exactly: `dev`, `build`, `typecheck` (runs `tsc --noEmit -p tsconfig.node.json && tsc --noEmit -p tsconfig.web.json`), `lint`, `format`, `test`, `test:e2e`, `package`. Leave `lint`, `format`, `test`, `test:e2e` and `package` as placeholders that exit 0; Tasks 2, 4 and 5 replace them.

- [ ] **Step 8: Verify the build.**
  Run `pnpm install && pnpm typecheck && pnpm build`. Expected: all exit 0.

- [ ] **Step 9: Verify nothing banned remains.**
  Search the repo, excluding `node_modules`, `out` and `pnpm-lock.yaml`, for `@electron-toolkit`, `electron-updater` and `*.png|*.svg|*.ico|*.icns`. Expected: no matches.

- [ ] **Step 10: Verify the window opens.**
  Run `pnpm dev`. Expected: an empty window opens with no errors in the terminal. Close it.

- [ ] **Step 11: Commit.**
  ```bash
  git add -A
  git commit -m "chore: scaffold electron-vite react-ts and strip to locked stack"
  ```

---

### Task 2: Lint, format and unit-test tooling with import boundaries

**Files:**
- Create: `eslint.config.mjs`, `.prettierrc.json`, `.prettierignore`, `vitest.config.ts`
- Create: `tests/tooling/import-boundaries.test.ts`
- Modify: `package.json` (scripts `lint`, `format`, `test`)

**Interfaces:**
- Consumes: Task 1's repository.
- Produces: `pnpm lint`, `pnpm format`, `pnpm test`. Vitest collects `src/**/*.test.ts` and `tests/tooling/**/*.test.ts`, in the `node` environment.

- [ ] **Step 1: Write the failing boundary test.**
  The test lints in-memory code with the ESLint Node API (`new ESLint({ cwd: repoRoot }).lintText(code, { filePath })`) and checks for the `no-restricted-imports` rule ID.
  ```ts
  // tests/tooling/import-boundaries.test.ts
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
  ]
  it.each(cases)('%s: %s → error=%s', async (filePath, code, shouldError) => {
    const [result] = await eslint.lintText(code, { filePath })
    const hit = result.messages.some((m) => m.ruleId === 'no-restricted-imports')
    expect(hit).toBe(shouldError)
  })
  ```
  The model's DOM ban is enforced by its tsconfig, not ESLint: Step 3 gives `src/renderer/src/model/` a tsconfig with `"lib": ["ES2023"]` and no `DOM`.

- [ ] **Step 2: Run it to verify it fails.**
  Run: `pnpm vitest run tests/tooling/import-boundaries.test.ts`
  Expected: FAIL (no ESLint config, or the rule isn't triggered).

- [ ] **Step 3: Write `eslint.config.mjs` and the model tsconfig.**
  - typescript-eslint `strictTypeChecked` for `src/**/*.{ts,tsx}`, with `@typescript-eslint/no-explicit-any: error` and `@typescript-eslint/ban-ts-comment` set to allow `ts-expect-error` only with a description.
  - `eslint-plugin-react-hooks` recommended for `src/renderer/**/*.tsx`.
  - `import/no-default-export` isn't available without a plugin. Use `no-restricted-syntax` on `ExportDefaultDeclaration` for `src/**`, with an override for config files that tools require (`*.config.*`).
  - `no-restricted-imports` per folder, with these exact pattern groups:

    | Files | Banned |
    |---|---|
    | `src/renderer/**` except `src/renderer/src/audio/**` | `spessasynth_lib` |
    | `src/renderer/**` except `src/renderer/src/midi/**` | `@tonejs/midi` |
    | `src/renderer/src/model/**` | `react`, `react-dom`, `react/*`, `**/render/**`, `**/audio/**`, `**/midi/**`, `zustand` |
    | `src/renderer/**` | `electron`, `node:*`, and Node built-in names (`fs`, `path`, `os`, `child_process`, `crypto`, `url`, `module`) |

    Flat-config overrides replace earlier `no-restricted-imports` entries rather than merging them. So write one config object per folder, each listing the complete set for that folder.
  - Add `src/renderer/src/model/tsconfig.json`, extending `tsconfig.web.json` with `"lib": ["ES2023"]`. Add it to the `typecheck` script. Its `include` is `src/renderer/src/model/**` and `src/shared/**`.

- [ ] **Step 4: Write `vitest.config.ts`, the Prettier config and the scripts.**
  - Vitest: environment `node`; include `src/**/*.test.ts` and `tests/tooling/**/*.test.ts`; `@shared` alias.
  - Prettier: `{ "semi": false, "singleQuote": true, "printWidth": 100, "trailingComma": "all", "endOfLine": "lf" }`. Ignore `out`, `dist`, `pnpm-lock.yaml`, `docs/superpowers`.
  - Scripts: `"lint": "eslint ."`, `"format": "prettier --write ."`, `"test": "vitest run"`.

- [ ] **Step 5: Run the tests to verify they pass.**
  Run: `pnpm test`
  Expected: PASS, 13 cases.

- [ ] **Step 6: Run the full checks.**
  Run: `pnpm format && pnpm lint && pnpm typecheck && pnpm prettier --check .`
  Expected: all exit 0.

- [ ] **Step 7: Commit.**
  ```bash
  git add -A
  git commit -m "chore: add eslint import boundaries, prettier and vitest"
  ```

---

### Task 3: Shared identity, typed IPC skeleton, window security and CSP

**Files:**
- Create: `src/shared/constants.ts`, `src/shared/file-types.json`, `src/shared/ipc.ts`, `src/shared/csp.ts`
- Create: `src/shared/constants.test.ts`, `src/shared/csp.test.ts`
- Modify: `src/main/index.ts`, `src/preload/index.ts`, `src/preload/index.d.ts`, `electron.vite.config.ts`, `src/renderer/index.html`

**Interfaces:**
- Produces, from `src/shared/constants.ts`:
  - `APP_NAME: string`, read from `package.json` `productName`, which is `"Compasillo"`
  - `PROJECT_EXTENSION: string`, read from `file-types.json`, `"cmps"` without the dot
  - `PROJECT_FORMAT_ID = 'compasillo-project' as const`
  - `PPQ = 480 as const`
- Produces, from `src/shared/file-types.json`: `{ "projectExtension": "cmps" }`. This file exists so the CommonJS electron-builder config (Task 5) and TypeScript read the same value.
- Produces, from `src/shared/ipc.ts`:
  - `IpcChannels`, a type map of `channel → { request: unknown; response: unknown }`, containing one entry `'app:get-info'` with `{ request: void; response: { appName: string; platform: NodeJS.Platform; version: string } }`
  - `IPC_CHANNELS`, a const object of the channel names
- Produces, from `src/shared/csp.ts`: `cspFor(mode: 'development' | 'production'): string`
- Produces, on `window.api` in the preload: `getAppInfo(): Promise<IpcChannels['app:get-info']['response']>`. Its type is declared in `src/preload/index.d.ts`. The renderer later reads the OS from here, never from the user agent.

- [ ] **Step 1: Write the failing tests.**
  ```ts
  // src/shared/constants.test.ts
  import pkg from '../../package.json'
  it('APP_NAME comes from package.json productName', () => {
    expect(APP_NAME).toBe(pkg.productName)
  })
  it('format id is permanent', () => expect(PROJECT_FORMAT_ID).toBe('compasillo-project'))
  it('PPQ is 480', () => expect(PPQ).toBe(480))
  it('extension has no dot', () => expect(PROJECT_EXTENSION).toBe('cmps'))
  ```
  ```ts
  // src/shared/csp.test.ts
  it('production policy', () => {
    expect(cspFor('production')).toBe(
      "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; " +
        "font-src 'self'; connect-src 'self'; worker-src 'self' blob:; media-src 'self' blob:; " +
        "object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
    )
  })
  it('development only adds what Vite HMR needs', () => {
    const dev = cspFor('development')
    expect(dev).toContain("style-src 'self' 'unsafe-inline'")
    expect(dev).toContain("connect-src 'self' ws://localhost:*")
    expect(dev).not.toContain('unsafe-eval')
  })
  ```

- [ ] **Step 2: Run them to verify they fail.**
  Run: `pnpm vitest run src/shared`
  Expected: FAIL (modules not found).

- [ ] **Step 3: Implement the shared modules.**
  Set `"productName": "Compasillo"` in `package.json`. Write `constants.ts`, `file-types.json`, `ipc.ts` and `csp.ts` with the exports above.

- [ ] **Step 4: Harden the main process.**
  In `src/main/index.ts`:
  - `BrowserWindow` `webPreferences`: `{ contextIsolation: true, nodeIntegration: false, sandbox: true, webSecurity: true, preload }`.
  - Window title from `APP_NAME`.
  - `webContents.setWindowOpenHandler(() => ({ action: 'deny' }))`.
  - A `will-navigate` handler that calls `event.preventDefault()` for any URL other than the app's own (the dev server URL in dev, the `file://` index in production).
  - `ipcMain.handle(IPC_CHANNELS.appGetInfo, ...)` returning `{ appName: APP_NAME, platform: process.platform, version: app.getVersion() }`.
  - macOS convention: don't quit when all windows close (`process.platform !== 'darwin'` → `app.quit()`), and re-create the window on `activate`.

- [ ] **Step 5: Expose the preload API.**
  `contextBridge.exposeInMainWorld('api', { getAppInfo: () => ipcRenderer.invoke(IPC_CHANNELS.appGetInfo) })`. Import only from `electron` and `@shared/*`. Type-only imports are fine. Anything else breaks under the sandbox.

- [ ] **Step 6: Inject the CSP.**
  In `electron.vite.config.ts`, add a small renderer plugin using `transformIndexHtml`. It inserts `<meta http-equiv="Content-Security-Policy" content="${cspFor(mode)}">` as the first child of `<head>`. Remove any CSP meta the template put in `index.html`. A meta tag is used because production loads from `file://`, where response headers can't be set.

- [ ] **Step 7: Run the tests and checks.**
  Run: `pnpm test && pnpm typecheck && pnpm lint && pnpm build`
  Expected: all pass.

- [ ] **Step 8: Commit.**
  ```bash
  git add -A
  git commit -m "feat: shared identity constants, typed ipc skeleton, window security and csp"
  ```

---

### Task 4: Playwright launch smoke test

**Files:**
- Create: `playwright.config.ts`, `tests/e2e/launch.spec.ts`
- Modify: `package.json` (script `test:e2e`)

**Interfaces:**
- Consumes: Task 3's `window.api.getAppInfo`, `cspFor`, `APP_NAME`.
- Produces: `pnpm test:e2e`, which runs against `out/` (the built app). Task 6's CI runs it on all three OSes.

- [ ] **Step 1: Write the failing smoke test.**
  It launches with `_electron.launch({ args: ['out/main/index.js'] })`.
  ```ts
  test('launches one secure window', async () => {
    const app = await electron.launch({ args: [mainEntry] })
    const page = await app.firstWindow()
    expect(await page.title()).toBe(APP_NAME)
    expect(app.windows()).toHaveLength(1)

    const prefs = await app.evaluate(({ BrowserWindow }) => {
      const p = BrowserWindow.getAllWindows()[0]!.webContents.getLastWebPreferences()
      return { ci: p?.contextIsolation, ni: p?.nodeIntegration, sb: p?.sandbox }
    })
    expect(prefs).toEqual({ ci: true, ni: false, sb: true })

    expect(await page.evaluate(() => typeof (window as unknown as { require?: unknown }).require)).toBe('undefined')
    expect(await page.evaluate(() => typeof (globalThis as { process?: unknown }).process)).toBe('undefined')

    const csp = await page.getAttribute('meta[http-equiv="Content-Security-Policy"]', 'content')
    expect(csp).toBe(cspFor('production'))

    const info = await page.evaluate(() => window.api.getAppInfo())
    expect(info.appName).toBe(APP_NAME)
    expect(['win32', 'darwin', 'linux']).toContain(info.platform)

    await app.close()
  })
  ```

- [ ] **Step 2: Run it to verify it fails or can't run.**
  Run: `pnpm build && pnpm exec playwright test`
  Expected: FAIL (missing config, or the first failing assertion).

- [ ] **Step 3: Write `playwright.config.ts`.**
  `testDir: 'tests/e2e'`, `workers: 1`, `retries: process.env.CI ? 1 : 0`, `reporter: process.env.CI ? 'github' : 'list'`. No browser projects: Electron only, so `playwright install` isn't needed. Script: `"test:e2e": "playwright test"`. CI calls `pnpm build` before it.

- [ ] **Step 4: Fix anything the test exposes, then run it.**
  Run: `pnpm build && pnpm test:e2e`
  Expected: PASS, 1 test.

- [ ] **Step 5: Commit.**
  ```bash
  git add -A
  git commit -m "test: e2e launch smoke test with security assertions"
  ```

---

### Task 5: Packaging config, license files and the soundfont folder

**Files:**
- Create: `electron-builder.config.cjs` (replaces the template's `electron-builder.yml`, which is deleted)
- Create: `THIRD_PARTY_NOTICES.md`, `resources/soundfonts/README.md`
- Create: `LICENSE` (from the maintainer, see Step 1)
- Create: `tests/tooling/builder-config.test.ts`
- Modify: `package.json` (script `package`)

**Interfaces:**
- Consumes: `package.json` `productName`, `src/shared/file-types.json`.
- Produces: `pnpm package`, which builds unsigned installers for the host OS into `dist/`.

- [ ] **Step 1: The maintainer supplies `LICENSE`.**
  Agents don't download it. The simplest route is creating the GitHub repository (Task 6, Step 1) with the "GNU General Public License v3.0" license template selected, then pulling it. Until then, the task can continue: the test below checks only the config.

- [ ] **Step 2: Write the failing config test.**
  ```ts
  // tests/tooling/builder-config.test.ts
  const config = require('../../electron-builder.config.cjs')
  it('takes identity from single sources', () => {
    expect(config.productName).toBe(pkg.productName)
    expect(config.fileAssociations[0].ext).toBe(fileTypes.projectExtension)
  })
  it('ships soundfonts as separate resources', () => {
    expect(config.extraResources).toContainEqual({ from: 'resources/soundfonts', to: 'soundfonts', filter: ['**/*'] })
  })
  it('targets', () => {
    expect(config.win.target).toEqual(['nsis'])
    expect(config.mac.target).toEqual([{ target: 'dmg', arch: ['arm64', 'x64'] }])
    expect(config.mac.identity).toBe('-')
    expect(config.linux.target).toEqual(['AppImage', 'deb', 'rpm'])
  })
  it('never publishes or auto-updates', () => {
    expect(config.publish).toBeNull()
  })
  ```

- [ ] **Step 3: Run it to verify it fails.**
  Run: `pnpm vitest run tests/tooling/builder-config.test.ts`
  Expected: FAIL (file not found).

- [ ] **Step 4: Write `electron-builder.config.cjs`.**
  - `appId: 'io.github.<owner>.compasillo'`, where `<owner>` is the GitHub owner the maintainer gives in Task 6. Until then use `'io.github.OWNER.compasillo'` and leave a `// set in Task 6` comment.
  - `productName` from `package.json`.
  - `fileAssociations: [{ ext, name: \`${productName} Project\`, role: 'Editor' }]`.
  - `extraResources` as tested. `files` limited to `out/**`.
  - `publish: null`. `mac.hardenedRuntime: false`, `mac.notarize: false`.
  - No icons yet: the UI spec will provide one with its license.

  Script: `"package": "pnpm build && electron-builder --config electron-builder.config.cjs --publish never"`.

- [ ] **Step 5: Write the notices and the soundfont README.**
  - `THIRD_PARTY_NOTICES.md`: a heading, one line saying the app is GPL v3 (see `LICENSE`), and an empty "Bundled assets" section noting that YDP Grand Piano (CC BY 3.0) will be added by the maintainer before slice 4.
  - `resources/soundfonts/README.md`: one paragraph saying the maintainer places the soundfont and its license here, agents don't download it, and it ships as a separate file.

- [ ] **Step 6: Run the test and a local package.**
  Run: `pnpm test && pnpm package`
  Expected: tests PASS. On the maintainer's Windows machine, `dist/` contains an NSIS installer. Install it, launch it, confirm the empty window opens, then uninstall.

- [ ] **Step 7: Commit.**
  ```bash
  git add -A
  git commit -m "build: electron-builder config, notices stub, soundfont folder"
  ```

---

### Task 6: CI on three OSes, the GitHub remote and the pinned versions

**Files:**
- Create: `.github/workflows/ci.yml`
- Modify: `electron-builder.config.cjs` (real `appId`), `CLAUDE.md` (Pinned versions table and approved list)

**Interfaces:**
- Consumes: every script from Tasks 1–5.
- Produces: a green CI run on `windows-latest`, `macos-latest`, `ubuntu-latest`. That's slice 1's done criterion.

- [ ] **Step 1: The maintainer creates the public GitHub repository.**
  Ask the maintainer for the owner and name. They create it (public, with the GPL v3 license template). Then run `git remote add origin <url>`, `git pull origin main --allow-unrelated-histories` (brings in `LICENSE`), and set the real `appId`.

- [ ] **Step 2: Write `.github/workflows/ci.yml`.**
  - Trigger: `push` and `pull_request`.
  - `strategy.matrix.os: [windows-latest, macos-latest, ubuntu-latest]`, `fail-fast: false`.
  - Steps:
    1. `actions/checkout`, `pnpm/action-setup`, `actions/setup-node` with `node-version-file: .nvmrc` and `cache: pnpm`
    2. `pnpm install --frozen-lockfile`
    3. `pnpm typecheck`, `pnpm lint`, `pnpm exec prettier --check .`, `pnpm test`
    4. `pnpm build`
    5. e2e: `xvfb-run -a pnpm test:e2e` on Linux, `pnpm test:e2e` elsewhere
    6. Linux only: `sudo apt-get update && sudo apt-get install -y rpm`
    7. `pnpm package` with `CSC_IDENTITY_AUTO_DISCOVERY: false`
    8. `actions/upload-artifact` for `dist/*` (exclude unpacked folders), named per OS, 7-day retention
  - Pin each action to a full release tag.

- [ ] **Step 3: Ask before pushing.**
  Tell the maintainer what will be pushed and to where. On their yes, run `git push -u origin main`.

- [ ] **Step 4: Verify CI.**
  Run: `gh run watch` (or check the Actions tab).
  Expected: all three jobs green. If macOS fails, fix it through CI only, and flag every macOS-specific change in the summary for manual testing (`CLAUDE.md`).

- [ ] **Step 5: Record the versions.**
  Fill `CLAUDE.md`'s Pinned versions table from `package.json` (electron, electron-vite, electron-builder, react/react-dom, typescript, zustand, immer, spessasynth_lib, @tonejs/midi, zod). Replace the sentence "Record the exact list here during scaffolding." with a table of the other approved dev packages and their versions.

- [ ] **Step 6: Commit and push.**
  ```bash
  git add -A
  git commit -m "ci: three-os matrix with e2e and packaging; record pinned versions"
  git push
  ```
  Expected: CI green again.

**Slice 1 done:** CI is green on Windows, macOS and Linux, and a window opens. Summary must flag for manual macOS testing: the window-close/`activate` behavior (Task 3, Step 4) and the DMG's first launch.
