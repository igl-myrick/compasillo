// CommonJS so electron-builder and the Vitest config test read it the same way.
// Identity comes from package.json and src/shared/identity.json only.
const pkg = require('./package.json')
const identity = require('./src/shared/identity.json')

/** @type {import('electron-builder').Configuration} */
module.exports = {
  appId: identity.appId,
  productName: pkg.productName,
  directories: { output: 'dist', buildResources: 'build' },
  files: ['out/**'],
  // The soundfont ships as its own file next to the app (an aggregate under GPL v3 §5),
  // never inside the code bundle.
  extraResources: [
    { from: 'resources/soundfonts', to: 'soundfonts', filter: ['**/*', '!README.md'] },
    // The font itself is a hashed renderer asset; OFL 1.1 requires its license to
    // travel with it.
    { from: 'src/renderer/src/assets/fonts/OFL.txt', to: 'licenses/Manrope-OFL.txt' },
    { from: 'resources/licenses/CC-BY-3.0.txt', to: 'licenses/CC-BY-3.0.txt' },
  ],
  fileAssociations: [
    {
      ext: identity.projectExtension,
      name: `${pkg.productName} Project`,
      role: 'Editor',
      mimeType: `application/x-${pkg.name}-project`,
    },
  ],
  publish: null,
  win: { target: ['nsis'] },
  nsis: { oneClick: false, allowToChangeInstallationDirectory: true },
  mac: {
    target: [{ target: 'dmg', arch: ['arm64', 'x64'] }],
    category: 'public.app-category.music',
    // On Windows and Linux Electron already puts it beside the app.
    extraResources: [
      {
        from: 'node_modules/electron/dist/LICENSES.chromium.html',
        to: 'licenses/LICENSES.chromium.html',
      },
    ],
    // Ad-hoc signed, not notarized (ARCHITECTURE_SPEC.md D26).
    identity: '-',
    hardenedRuntime: false,
    notarize: false,
  },
  linux: {
    target: ['AppImage', 'deb', 'rpm'],
    category: 'AudioVideo',
    // deb needs a maintainer; this avoids requiring an author email in package.json.
    maintainer: `${pkg.productName} maintainers`,
  },
}
