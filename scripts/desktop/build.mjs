import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { spawnSync } from 'node:child_process'
import { build, Platform, Arch } from 'electron-builder'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
// Signing is opt-in through configured credentials; do not select a personal keychain identity automatically.
process.env.CSC_IDENTITY_AUTO_DISCOVERY ??= 'false'
if (!process.env.npm_execpath) throw new Error('Run this script through npm run desktop:build.')
const testData = fs.mkdtempSync(path.join(os.tmpdir(), 'tenon-desktop-build-'))
try {
  const result = spawnSync(process.execPath, [process.env.npm_execpath, 'run', 'build'], { stdio: 'inherit', env: { ...process.env, TENON_DB: path.join(testData, 'build.db'), NEXT_TELEMETRY_DISABLED: '1' } })
  if (result.error) throw result.error
  if (result.status !== 0) throw new Error(`Next.js build failed (${result.status}).`)
  await import('./prepare.mjs')
  const platform = process.platform === 'darwin' ? Platform.MAC : process.platform === 'win32' ? Platform.WINDOWS : Platform.LINUX
  if (!['arm64', 'x64'].includes(process.arch)) throw new Error(`Unsupported desktop architecture: ${process.arch}`)
  const arch = process.arch === 'arm64' ? Arch.arm64 : Arch.x64
  const targets = process.argv.includes('--dir') ? ['dir'] : undefined
  await build({ targets: platform.createTarget(targets, arch), config: require('../../desktop/builder.cjs'), publish: 'never' })
} finally {
  fs.rmSync(testData, { recursive: true, force: true })
}
