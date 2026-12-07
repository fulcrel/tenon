import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'

const files = fs.readdirSync('tests').filter((name) => name.endsWith('.test.ts')).sort().map((name) => path.resolve('tests', name))
const result = spawnSync(process.execPath, ['--import', 'tsx', '--test', ...files], { stdio: 'inherit' })
if (result.error) throw result.error
process.exit(result.status ?? 1)
