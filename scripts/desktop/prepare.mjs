import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { rebuild } from '@electron/rebuild'

const require = createRequire(import.meta.url)
const root = process.cwd()
const stage = path.join(root, 'build', 'desktop')
const standalone = path.join(root, '.next', 'standalone')
if (!fs.existsSync(path.join(standalone, 'server.js'))) throw new Error('Build the Next.js standalone server before preparing the desktop app.')
fs.rmSync(stage, { recursive: true, force: true })
fs.mkdirSync(stage, { recursive: true })
const excludePrivate = (source) => {
  const relative = path.relative(standalone, source)
  const parts = relative.split(path.sep)
  return !['data', 'export', '.git'].includes(parts[0]) && !parts.some((part) => part.startsWith('.env') || /\.(?:db|sqlite|sqlite3)(?:-|$)/.test(part) || part.endsWith('.log'))
}
const server = path.join(stage, 'server')
fs.cpSync(standalone, server, { recursive: true, filter: excludePrivate })
// The tracing root is a build-only absolute path; it must not become a dependency on the build machine.
const entry = path.join(server, 'server.js')
let entryText = fs.readFileSync(entry, 'utf8')
if (!/^const nextConfig = (.+)$/m.test(entryText)) throw new Error('Unexpected Next.js standalone configuration; cannot remove the build-machine tracing path.')
entryText = entryText.replace(/^const nextConfig = (.+)$/m, (_line, json) => {
  const config = JSON.parse(json)
  delete config.outputFileTracingRoot
  return `const nextConfig = ${JSON.stringify(config)}`
})
fs.writeFileSync(entry, entryText)
// Tracing keeps runtime files only; rebuilding SQLite also needs binding.gyp and its C++ sources.
const sqlite = path.join(server, 'node_modules', 'better-sqlite3')
fs.rmSync(sqlite, { recursive: true, force: true })
fs.cpSync(path.join(root, 'node_modules', 'better-sqlite3'), sqlite, { recursive: true })
fs.cpSync(path.join(root, '.next', 'static'), path.join(server, '.next', 'static'), { recursive: true })
if (fs.existsSync(path.join(root, 'public'))) fs.cpSync(path.join(root, 'public'), path.join(server, 'public'), { recursive: true })
for (const filename of ['seed.mjs', 'craft.mjs', 'craft-extend.mjs']) {
  fs.mkdirSync(path.join(server, 'scripts'), { recursive: true })
  fs.copyFileSync(path.join(root, 'scripts', filename), path.join(server, 'scripts', filename))
}
fs.mkdirSync(path.join(server, 'src', 'lib'), { recursive: true })
fs.copyFileSync(path.join(root, 'src', 'lib', 'schema.sql'), path.join(server, 'src', 'lib', 'schema.sql'))
fs.cpSync(path.join(root, 'seed'), path.join(server, 'seed'), { recursive: true })
fs.copyFileSync(path.join(root, 'desktop', 'main.cjs'), path.join(stage, 'main.cjs'))
fs.copyFileSync(path.join(root, 'desktop', 'seed.cjs'), path.join(server, 'seed-desktop.cjs'))
const metadata = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
fs.writeFileSync(path.join(stage, 'package.json'), JSON.stringify({ name: 'tenon-desktop', version: metadata.version, description: 'A local workspace for long-form fiction, grounded in real writing practice.', author: metadata.author, license: metadata.license, main: 'main.cjs', private: true }, null, 2))
if (fs.existsSync(path.join(root, 'LICENSE'))) fs.copyFileSync(path.join(root, 'LICENSE'), path.join(stage, 'LICENSE'))
if (fs.existsSync(path.join(root, 'NOTICE'))) fs.copyFileSync(path.join(root, 'NOTICE'), path.join(stage, 'NOTICE'))
await rebuild({ buildPath: server, electronVersion: require('electron/package.json').version, arch: process.arch, onlyModules: ['better-sqlite3'], force: true })
// Keep the rebuilt binding, its JS loader, metadata and license; omit native build intermediates.
for (const filename of ['src', 'deps', 'bin', 'test', 'benchmark']) fs.rmSync(path.join(sqlite, filename), { recursive: true, force: true })
const binding = fs.readFileSync(path.join(sqlite, 'build', 'Release', 'better_sqlite3.node'))
fs.rmSync(path.join(sqlite, 'build'), { recursive: true, force: true })
fs.mkdirSync(path.join(sqlite, 'build', 'Release'), { recursive: true })
fs.writeFileSync(path.join(sqlite, 'build', 'Release', 'better_sqlite3.node'), binding)
// File tracing omits documentation. Preserve the upstream license/notice files for every staged package.
const notices = []
function preserveLicenses(directory) {
  const metadataFile = path.join(directory, 'package.json')
  if (fs.existsSync(metadataFile)) {
    const metadata = JSON.parse(fs.readFileSync(metadataFile, 'utf8'))
    const original = path.join(root, path.relative(server, directory))
    if (fs.existsSync(original)) {
      for (const filename of fs.readdirSync(original)) {
        if (/^(?:licen[sc]e|copying|notice)(?:$|[._-])/i.test(filename) && fs.statSync(path.join(original, filename)).isFile())
          fs.copyFileSync(path.join(original, filename), path.join(directory, filename))
      }
    }
    if (metadata.name) notices.push(`${metadata.name}@${metadata.version ?? 'bundled'}: ${typeof metadata.license === 'string' ? metadata.license : JSON.stringify(metadata.license ?? 'See upstream license files')}`)
  }
  for (const item of fs.readdirSync(directory, { withFileTypes: true }))
    if (item.isDirectory()) preserveLicenses(path.join(directory, item.name))
}
preserveLicenses(path.join(server, 'node_modules'))
fs.writeFileSync(path.join(server, 'THIRD_PARTY_NOTICES.txt'), [...new Set(notices)].sort().join('\n') + '\n')
console.log(`Desktop server prepared for ${process.platform}/${process.arch}.`)
