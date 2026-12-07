import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { spawn } from 'node:child_process'

const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'tenon-desktop-smoke-'))
const executable = process.platform === 'darwin'
  ? path.resolve(`dist/mac${process.arch === 'arm64' ? '-arm64' : ''}/Tenon.app/Contents/MacOS/Tenon`)
  : process.platform === 'win32' ? path.resolve('dist/win-unpacked/Tenon.exe') : path.resolve('dist/linux-unpacked/tenon')
if (!fs.existsSync(executable)) throw new Error(`Packaged application not found: ${executable}`)
// Run outside the checkout so a missing bundled dependency cannot resolve from the developer's node_modules.
const appSource = process.platform === 'darwin' ? path.resolve(executable, '..', '..', '..') : path.dirname(executable)
const appCopy = path.join(directory, 'application', path.basename(appSource))
fs.cpSync(appSource, appCopy, { recursive: true, verbatimSymlinks: true, mode: fs.constants.COPYFILE_FICLONE })
const copiedExecutable = path.join(appCopy, path.relative(appSource, executable))
const child = spawn(copiedExecutable, [], { cwd: directory, stdio: 'inherit', env: { ...process.env, TENON_DESKTOP_DATA_DIR: path.join(directory, 'user-data'), TENON_DESKTOP_SMOKE: '1' } })
const code = await new Promise((resolve, reject) => {
  const deadline = setTimeout(() => { child.kill('SIGKILL'); reject(new Error(`Desktop smoke check timed out. Logs: ${directory}`)) }, 90_000)
  child.once('error', (error) => { clearTimeout(deadline); reject(error) })
  child.once('exit', (status) => { clearTimeout(deadline); resolve(status) })
})
if (code !== 0) throw new Error(`Desktop smoke check failed (${code}). Logs: ${directory}`)
const report = JSON.parse(fs.readFileSync(path.join(directory, 'user-data', 'smoke-result.json'), 'utf8'))
if (!report.databaseExists || !report.origin.startsWith('http://127.0.0.1:')) throw new Error('Desktop runtime did not meet its local data/server contract.')
console.log(JSON.stringify({ status: 'passed', version: report.version, electron: report.nativeRuntime.electron, dataDirectory: directory }))
