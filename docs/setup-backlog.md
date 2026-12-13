# Setup backlog

Proposals from setup-review runs, so each run builds on the last instead of re-proposing. Effort S/M/L.

Last reviewed: 2026-12-13 · Transcripts read up to: 2026-12-13T15:42:04.060Z.

## Setup review

- Facts: `git branch --no-merged main` — branches drifting from main
- Gate: `npm run (check|e2e|test)\b`

## Goals scorecard

- Safe: 1 call denied by the classifier, 1 rejected by the user, in 2 sessions (last run: none)
- Proven / Correct: 0 "done" claims sent back (last run: none)
- Aligned: 1 correction + 1 interrupt in 2 sessions (a bot PR merged as a local cherry-pick instead of on GitHub) (last run: none)
- Autonomous: 0 questions in 2 sessions; 2 extra round trips where the user only gave a go-ahead after a recommendation (last run: none)
- Frugal: 3.5M tokens in per session, 0 subagents; replies p50 201 words, p90 360, 30% over 250; CLAUDE.md 2376 words loaded every session (last run: none)
- Improvable: repo skills with a regression case 0/4 (repo declares no evals); Claude Code hooks with a test 1/2 (`deny-no-verify.mjs` has none); Watching n/a (last run: none)

## Watching

Applied, with the command that measures it, its baseline and its target. Met → remove; missed → delete what it measures, or move to Open with the evidence for a rework.

- **P1 · skills · S** — ux-fix and release say the pre-commit hook skips e2e; ux-fix runs `npm run e2e` when a fix touches an e2e test. Measure: `grep -c 'full checks' .claude/skills/*/SKILL.md` — 2 → 0.
- **P2 · CLAUDE.md, memory · S** — bot-PR merge rule (`gh pr merge`, then `git pull --ff-only`) moved from memory to CLAUDE.md's Git workflow. Measure: project rules in memory — 2 → 0.
- **P3 · skill, memory · S** — perf-review's Fix section: only fixes that land the same in every adapter with no special case; others recorded as rejected. Measure: project rules in memory — 2 → 0 (with P2).
- **P4 · test · S** — a node:test suite covers `deny-no-verify.mjs`. Measure: Claude Code hooks with a test — 1/2 → 2/2.
- **P5 · skill · S** — empty check-docs-ignore comment deleted from release's skill. Measure: `grep -c 'check-docs-ignore:  -->' .claude/skills/release/SKILL.md` — 1 → 0.
- **P6 · settings.local · S** — `Bash(git checkout *)` allow removed from `.claude/settings.local.json` (untracked). Measure: allow present — 1 → 0.
- **A1 · CLAUDE.md · S** — "what do you recommend?" is an action request for the always-recommended items; undoable setup fixes apply without asking. Measure: go-ahead-only round trips — 2 in 2 sessions → 0.
- **A2 · CLAUDE.md, docs · S** — git hook and check:docs details moved to testing.md's Git hooks and checks section. Measure: `wc -w CLAUDE.md` — 2376 → ~2100.
- **A3 · git · S** — stale branches `feat/column-header-dropdowns` and `feature/aggregate-in-group-header` deleted. Measure: `git branch --no-merged main` — 2 → 0.

## Open

- **E1 · hook · M** — SessionStart hook printing "main is N behind origin", guaranteeing CLAUDE.md's "Before starting work". Speculative: no failure seen.
- **E2 · settings · S** — run `fewer-permission-prompts` after the next ux-review/perf-review: `browser_run_code_unsafe` and `node scripts/perf-*.mjs` aren't allowed, no prompts seen yet.
- **E3 · e2e · M** — parallel worktrees share the e2e demo ports (58983, 58985): on 2026-12-13, 3 of 4 parallel agents found them held by another worktree's dev server and waited, one e2e run failed on it. Derive the ports from an env var (e.g. `E2E_PORT_BASE`, per worktree) in the demo Vite configs, `e2e/playwright.config.ts`, `fixtures.ts` and `global-setup.ts`. Measure: e2e port waits per parallel session — 3 → 0.
- **E4 · briefs · S** — the conformance review of the header Tab stop found 5 new tests that couldn't fail (nodes reused, a moved node keeps its tabindex anyway, a scroll check starting at 0). Ask implementing agents to see each new test fail by breaking the code it covers, as the review-fix agent did. Measure: tests flagged "can't fail" by conformance reviews — 5 → 0.

## Declined

With the user's reason. Not proposed again unless new evidence contradicts it.

(none)

<!-- check-docs-ignore: no-merged ff-only feat column-header-dropdowns aggregate-in-group-header fewer-permission-prompts perf- E2E_PORT_BASE -->
