import { createHash } from 'node:crypto'
import { statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import process from 'node:process'
import console from 'node:console'

const BASE = { react: 58981, vue: 58982, solid: 58983, vanilla: 58984, showcase: 58985 }

/**
 * Demo dev-server ports for the checkout containing `dir`. The main checkout keeps the documented
 * ports; a linked worktree (whose `.git` is a file) gets its own block, derived from its path, so
 * parallel sessions' servers don't collide. Blocks start at 61000, above Linux's default ephemeral
 * range (docs/pitfalls.md, "Port 5898x is already in use").
 *
 * @param {string} dir
 * @returns {Record<keyof typeof BASE, number>}
 */
export function devPorts(dir) {
  // Found from `dir`, not import.meta: Playwright loads this file as CommonJS
  let root = dir
  let git
  while (!(git = statSync(join(root, '.git'), { throwIfNoEntry: false })) && dirname(root) !== root)
    root = dirname(root)
  if (!git?.isFile()) return { ...BASE }
  const slot = createHash('sha1').update(root).digest().readUInt32BE(0) % 450
  const ports = /** @type {Record<keyof typeof BASE, number>} */ ({})
  for (const [name, port] of Object.entries(BASE))
    ports[/** @type {keyof typeof BASE} */ (name)] = 61000 + slot * 10 + port - 58980
  return ports
}

export const DEV_PORTS = devPorts(process.cwd())

if (process.argv[1]?.endsWith('dev-ports.mjs')) console.log(JSON.stringify(DEV_PORTS))
