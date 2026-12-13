import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { devPorts } from '../dev-ports.mjs'

const dir = mkdtempSync(join(tmpdir(), 'dev-ports-'))
after(() => rmSync(dir, { recursive: true, force: true }))
const checkout = (name, linked) => {
  const root = join(dir, name)
  mkdirSync(root)
  if (linked) writeFileSync(join(root, '.git'), 'gitdir: elsewhere\n')
  else mkdirSync(join(root, '.git'))
  return root
}

test('the main checkout keeps the documented ports', () => {
  assert.deepEqual(devPorts(checkout('main', false)), {
    react: 58981,
    vue: 58982,
    solid: 58983,
    vanilla: 58984,
    showcase: 58985,
  })
})

test('linked worktrees get their own stable block above the ephemeral range', () => {
  const ports = devPorts(checkout('wt', true))
  assert.ok(ports.react > 61000 && ports.showcase < 65536, JSON.stringify(ports))
  assert.equal(ports.showcase - ports.react, 4)
  assert.deepEqual(devPorts(join(dir, 'wt')), ports)
  // Vite runs from the demo's directory
  mkdirSync(join(dir, 'wt', 'demo', 'solid'), { recursive: true })
  assert.deepEqual(devPorts(join(dir, 'wt', 'demo', 'solid')), ports)
})
