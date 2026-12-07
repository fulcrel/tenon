const path = require('node:path')
const { pathToFileURL } = require('node:url')

// utilityProcess 的父端口会保持事件循环；资产事务完成后需明确结束这个一次性子进程。
import(pathToFileURL(path.join(__dirname, 'scripts', 'seed.mjs')).href)
  .then(() => process.exit(0))
  .catch((error) => { console.error('Tenon asset initialization failed:', error.message); process.exit(1) })
