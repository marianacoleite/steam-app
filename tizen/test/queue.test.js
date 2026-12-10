import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const file = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'js', 'm3u.js')
const sandbox = { module: { exports: {} }, console }
vm.createContext(sandbox)
vm.runInContext(readFileSync(file, 'utf8'), sandbox, { filename: file })
const m3u = sandbox.module.exports

test('próximo capítulo prefere o mesmo grupo e cai no seguinte da lista', () => {
  const items = [
    { group: 'A', name: '1' },
    { group: 'B', name: '2' },
    { group: 'A', name: '3' },
    { group: 'C', name: '4' }
  ]
  assert.equal(m3u.nextItem(items, 0), 2)
  assert.equal(m3u.nextItem(items, 1), 2)
  assert.equal(m3u.nextItem(items, 2), 3)
  assert.equal(m3u.nextItem(items, 3), -1)
  assert.equal(m3u.nextItem([], 0), -1)
  assert.equal(m3u.nextItem(items, -1), -1)
})
