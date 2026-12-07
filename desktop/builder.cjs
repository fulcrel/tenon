const fs = require('node:fs')
const path = require('node:path')

module.exports = {
  appId: 'com.fulcrel.tenon', productName: 'Tenon',
  directories: { app: 'build/desktop', output: 'dist', buildResources: 'desktop' },
  asar: true, npmRebuild: false,
  files: ['main.cjs', 'package.json', 'LICENSE', 'NOTICE', '!node_modules/**'],
  // Preserve the standalone server's rebuilt native dependency; app dependency collection can replace it with the development ABI.
  afterPack: async (context) => {
    const destination = path.join(context.packager.getResourcesDir(context.appOutDir), 'server')
    fs.rmSync(destination, { recursive: true, force: true })
    fs.cpSync(path.join(__dirname, '..', 'build', 'desktop', 'server'), destination, { recursive: true })
    if (!fs.existsSync(path.join(destination, 'node_modules', 'better-sqlite3', 'build', 'Release', 'better_sqlite3.node')))
      throw new Error('The packaged server is missing its rebuilt SQLite binding.')
  },
  artifactName: 'Tenon-${version}-${os}-${arch}.${ext}',
  mac: { target: ['dmg'], category: 'public.app-category.productivity', icon: 'desktop/icon.png' },
  win: { target: ['nsis'], icon: '榫.ico' },
  nsis: { oneClick: false, allowToChangeInstallationDirectory: true, deleteAppDataOnUninstall: false, createDesktopShortcut: true },
  linux: { target: ['AppImage'], category: 'Office', executableName: 'tenon', icon: 'desktop/icon.png', desktop: { entry: { StartupWMClass: 'Tenon' } } },
}
