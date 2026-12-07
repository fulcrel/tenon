const { app, BrowserWindow, dialog, shell, utilityProcess } = require('electron')
const fs = require('node:fs')
const path = require('node:path')
const net = require('node:net')

app.setName('Tenon')
app.setPath('userData', process.env.TENON_DESKTOP_DATA_DIR ? path.resolve(process.env.TENON_DESKTOP_DATA_DIR) : path.join(app.getPath('appData'), 'Tenon'))

let backend
let window
let quitting = false
const children = new Set()
const serverRoot = app.isPackaged ? path.join(process.resourcesPath, 'server') : path.join(app.getAppPath(), 'server')

function startChild(script, env) {
  const child = utilityProcess.fork(script, [], { cwd: serverRoot, env, stdio: 'pipe', serviceName: 'Tenon local server' })
  children.add(child)
  child.once('exit', () => children.delete(child))
  const log = path.join(app.getPath('userData'), 'runtime.log')
  for (const stream of [child.stdout, child.stderr]) stream?.on('data', (chunk) => fs.appendFileSync(log, chunk))
  return child
}

async function initializeAssets(env) {
  const stamp = path.join(app.getPath('userData'), 'assets-version')
  if (fs.existsSync(stamp) && fs.readFileSync(stamp, 'utf8') === app.getVersion()) return
  const seed = startChild(path.join(serverRoot, 'seed-desktop.cjs'), env)
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => { seed.kill(); reject(new Error('Asset initialization timed out.')) }, 60_000)
    seed.once('exit', (code) => { clearTimeout(timeout); code === 0 ? resolve() : reject(new Error(`Asset initialization failed (${code}). See runtime.log in the application data folder.`)) })
  })
  fs.writeFileSync(stamp, app.getVersion())
}

function availablePort() {
  return new Promise((resolve, reject) => {
    const socket = net.createServer()
    socket.once('error', reject)
    socket.listen(0, '127.0.0.1', () => { const port = socket.address().port; socket.close((error) => error ? reject(error) : resolve(port)) })
  })
}

async function ready(origin) {
  const deadline = Date.now() + 60_000
  while (Date.now() < deadline) {
    if (!backend?.pid) throw new Error('The local server stopped before startup completed. See runtime.log.')
    try { const response = await fetch(origin, { signal: AbortSignal.timeout(1000) }); await response.body?.cancel(); if (response.ok) return }
    catch { /* The server may still be starting; the enclosing deadline remains in force. */ }
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  throw new Error('The local server did not become ready within 60 seconds. See runtime.log.')
}

function external(url) {
  try { const parsed = new URL(url); if (['http:', 'https:'].includes(parsed.protocol)) return shell.openExternal(parsed.href) }
  catch { /* Ignore links with unsupported URL syntax. */ }
}

async function launch() {
  const userData = app.getPath('userData')
  fs.mkdirSync(userData, { recursive: true, mode: 0o700 })
  const env = {
    ...process.env, NODE_ENV: 'production', NEXT_TELEMETRY_DISABLED: '1', HOSTNAME: '127.0.0.1', TENON_AI_PROVIDER: 'ollama',
    TENON_DB: path.join(userData, 'data', 'tenon.db'), TENON_EXPORT_DIR: path.join(userData, 'export'),
  }
  await initializeAssets(env)
  const port = await availablePort()
  const origin = `http://127.0.0.1:${port}`
  backend = startChild(path.join(serverRoot, 'server.js'), { ...env, PORT: String(port) })
  backend.once('exit', (code) => {
    if (!quitting) {
      if (process.env.TENON_DESKTOP_SMOKE === '1') { console.error(`Tenon local server stopped (${code}).`); app.exit(1) }
      else { dialog.showErrorBox('Tenon', `The local server stopped (${code}). Your books remain in the application data folder.`); app.quit() }
    }
  })
  await new Promise((resolve) => backend.once('spawn', resolve))
  await ready(origin)
  window = new BrowserWindow({ width: 1320, height: 880, minWidth: 720, minHeight: 560, title: 'Tenon', show: false, backgroundColor: '#f2eadc', webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true } })
  window.webContents.setWindowOpenHandler(({ url }) => { external(url); return { action: 'deny' } })
  window.webContents.on('will-navigate', (event, url) => { if (new URL(url).origin !== origin) { event.preventDefault(); external(url) } })
  window.webContents.session.setPermissionRequestHandler((contents, permission, callback) => {
    callback(permission === 'clipboard-sanitized-write' && new URL(contents.getURL()).origin === origin)
  })
  window.webContents.session.setPermissionCheckHandler((_contents, permission, requestingOrigin) => permission === 'clipboard-sanitized-write' && requestingOrigin === origin)
  await window.loadURL(origin)
  window.show()
  // A bounded smoke mode is used only by packaging checks with an isolated data folder.
  if (process.env.TENON_DESKTOP_SMOKE === '1') {
    for (const pathname of ['/craft', '/settings']) {
      const response = await fetch(origin + pathname, { signal: AbortSignal.timeout(10_000) })
      await response.body?.cancel()
      if (!response.ok) throw new Error(`Desktop smoke request failed: ${pathname} (${response.status})`)
    }
    const report = { version: app.getVersion(), origin, userData, databaseExists: fs.existsSync(env.TENON_DB), nativeRuntime: process.versions }
    fs.writeFileSync(path.join(userData, 'smoke-result.json'), JSON.stringify(report, null, 2))
    app.quit()
  }
}

if (!app.requestSingleInstanceLock()) app.quit()
else {
  app.on('second-instance', () => { if (window) { if (window.isMinimized()) window.restore(); window.focus() } })
  app.whenReady().then(launch).catch((error) => {
    if (process.env.TENON_DESKTOP_SMOKE === '1') {
      console.error('Tenon smoke check failed:', error.message)
      for (const child of children) child.kill()
      app.exit(1)
    } else { dialog.showErrorBox('Tenon startup failed', error.message); app.quit() }
  })
}
app.on('window-all-closed', () => app.quit())
app.on('before-quit', () => { quitting = true; for (const child of children) child.kill() })
