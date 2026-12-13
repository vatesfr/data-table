import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import process from 'node:process'
import { test } from 'node:test'

// Runs the hook as Claude Code does: the tool call as JSON on stdin, a decision (or nothing) on stdout
const runHook = (command) =>
  execFileSync(process.execPath, [join(import.meta.dirname, '..', 'hooks', 'deny-no-verify.mjs')], {
    input: JSON.stringify({ tool_name: 'Bash', tool_input: { command } }),
    encoding: 'utf8',
  })

for (const command of [
  'git commit --no-verify -m x',
  'git commit -n -m x',
  'HUSKY=0 git commit -m x',
  'git push --no-verify',
]) {
  test(`denies: ${command}`, () => {
    const { hookSpecificOutput } = JSON.parse(runHook(command))
    assert.equal(hookSpecificOutput.hookEventName, 'PreToolUse')
    assert.equal(hookSpecificOutput.permissionDecision, 'deny')
  })
}

for (const command of [
  'git commit -m "mention --no-verify"',
  "git commit -F - <<'EOF'\nfix: skip nothing\n\nNever run git push --no-verify.\nEOF",
  'git commit -m x',
]) {
  test(`allows: ${command.split('\n')[0]}`, () => {
    assert.equal(runHook(command), '')
  })
}
