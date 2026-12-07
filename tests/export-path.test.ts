import assert from 'node:assert/strict'
import path from 'node:path'
import os from 'node:os'
import { test } from 'node:test'
import { exportDirectory } from '../src/lib/export-path'

const root = path.join(os.tmpdir(), 'tenon-export-test')
test('dot-only titles cannot make export cleanup remove the root or its parent', () => {
  for (const title of ['.', '..', '...', '.. ', '   ']) assert.throws(() => exportDirectory(root, title))
})
test('path separators and Windows reserved names stay within a portable child directory', () => {
  for (const title of ['../test', '/test', 'test\\book', 'CON', 'NUL.txt', 'test. ']) {
    const directory = exportDirectory(root, title)
    assert.equal(path.dirname(directory), path.resolve(root))
    assert.notEqual(directory, path.resolve(root))
  }
  assert.equal(path.basename(exportDirectory(root, 'CON')), '_CON')
})
