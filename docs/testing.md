# Testing

Each package has its own Vitest setup under `src/__tests__/`:

- **`packages/core`** — tests for all pure logic functions (`logic.ts`) and locale pluralization (`locales.ts`).
- **`packages/react`** — tests for `useTableState` via `@testing-library/react`'s `renderHook` + `act`. Runs in jsdom. Important: `vitest.config.ts` must include `resolve.dedupe: ['react', 'react-dom', 'react/jsx-runtime']` to prevent the duplicate-React-instance trap that arises when `react` is also a devDep of the package in a workspace. Behavior that lives in `DataTable.tsx` itself rather than the hook (e.g. `onRowClick`) is tested with `@testing-library/react`'s `render` + `fireEvent` instead.
- **`packages/vue`** — tests for `useTableState` called directly (no component wrapper needed; `ref`/`computed` work outside a component context in Vue 3). Behavior that lives in `DataTable.vue`'s template (e.g. `onRowClick`) is tested by mounting the component with `@vue/test-utils`; this requires `vitest.config.ts` to load the `@vitejs/plugin-vue` plugin and set `environment: 'jsdom'`. Since `vue-tsc` can't carry the SFC's `generic="TRow extends object"` parameter through to an externally-imported component, `mount()` needs the component cast (see `DataTable.test.ts`) rather than typed per-test.
- **`packages/solid`** — tests for `createTableState` directly (`createTableState.test.ts`, called inside `createRoot` the same way `packages/vanilla`'s own factory does) and for individual components rendered via `solid-js/web`'s `render()` against real DOM nodes (jsdom) — `ColumnsDropdown`/`FilterDropdown`/`GroupDropdown`/`SearchBox`/`SortDropdown`/`TableBody`, plus `solidScaffold.test.tsx` (a bare Solid-in-jsdom sanity check, predating the rest of the suite). `vitest.config.ts` needs `conditions: ['browser']` — see the file's own comment for why (Vitest's default node-oriented resolution otherwise picks solid-js's SSR build, which doesn't wire up DOM reactivity).
- **`packages/vanilla`** — a much smaller suite now that the UI/state tests above moved to `packages/solid` with the code they test: `createDataTable.*.test.tsx` (one file per feature area) drives `createDataTable` end-to-end against real DOM nodes (jsdom) via its returned `{ setData, setColumns, destroy }` handle and delegated event dispatch (`click`/`input`/`change`/`keydown`) — this is what actually verifies the wrapper still delegates to `@vates/data-table-solid` correctly, not just that the underlying components work — and `persistence.test.ts` covers `persistViewToLocalStorage`/`syncViewToUrl`, which stayed here since they only ever talk to the imperative `ViewStateApi` shape.

## Built types

- `dist-types/` imports each adapter's main entry and `/theme` the way a consumer does, resolved through `node_modules` to the built `dist/`; `npm run check:dist-types` (after `build`) type-checks it.
- A `@ts-expect-error` on a mistyped prop fails if the types degrade to `any`.
- `dist-types/require.mjs`, also run by `check:dist-types`, `require()`s each adapter's `.` and `/theme` CommonJS entries under jsdom globals and Node's `browser` condition.

## End to end

`e2e/` runs Playwright (`npm run e2e`) against the Solid demo's dev server and the showcase's, which it starts unless already running on their ports (`scripts/dev-ports.mjs`: one block per checkout, so parallel worktrees don't share servers; a server from another checkout still fails the run in `e2e/global-setup.ts`); React and Vue stay covered by their unit tests. Each showcase page has one smoke spec (e.g. `e2e/showcase-infra.spec.ts`, using the `showcase` fixture): its signature interaction, no console errors.

- Two projects: `desktop` (1440×900) and `phone` (390×844, touch). A phone-only spec skips `desktop` with `test.skip(({ isMobile }) => !isMobile)`.
- A test's title starts with what it covers: `UC01.1-7 …` the [use case](use-cases.md) steps it walks (asserting them and **Done when**), `U<n> …` a backlog item's regression, `#<n> …` a GitHub issue's; `npm run check:use-cases` enforces it, a ◇ step included (drop the ◇ in the same commit). `axe.spec.ts`, untagged, scans every table in both color schemes.
- `fixtures.ts`'s `section(id)` opens the demo with cleared storage and returns the table after that section's heading.
- One worker: pages on `#huge-dataset` hold 200k rows ([pitfalls](pitfalls.md)).
- First run on a machine, and after a `@playwright/test` update ("Executable doesn't exist at …/ms-playwright/…"): `npx playwright install chromium`. Failures keep a trace in `.playwright-e2e/` (open one with Playwright's trace viewer).

## Git hooks and checks

- **pre-commit** (husky), in order:
  - `scripts/check-changelog.mjs` fails if the staged `CHANGELOG.md`'s Unreleased section repeats a subsection, uses one outside Keep a Changelog's or has a BREAKING entry without its ⚠️, or if `packages/*/src/` or `demo/*/src/` changed outside `__tests__/` without a `CHANGELOG.md` change. `SKIP_CHANGELOG=1 git commit` skips only the missing-entry check, for a commit that genuinely needs none or an amend whose commit already has its entry (the check only sees the staged diff).
  - lint-staged (`lint-staged.config.mjs`): Prettier, ESLint `--fix`, then `scripts/check.mjs --staged`: `check`'s steps minus lint, format and e2e, or only the doc checks when only `*.md`, `docs/` or `.claude/` is staged; `--hide-all` so they see the commit, not unstaged edits or untracked files.
  - `git diff --cached --check`: whitespace errors, conflict markers.
- **post-merge/post-checkout** run `npm ci` when `package-lock.json` changes; `post-checkout` also in a new worktree, including Claude Code's: a `WorktreeCreate` hook (`scripts/hooks/worktree-create.mjs`) creates them with plain `git worktree add`, since Claude Code's own creation skips git hooks.
- Hooks install via `npm install` (`prepare`); a Claude Code hook (`scripts/hooks/deny-no-verify.mjs`) denies skipping them.
- **`npm run check:docs`** fails when a code span in `docs/*.md`, CLAUDE.md or a skill names something absent from the code, or when those docs or a README link to a missing file or heading, or name a missing `npm run` script or `scripts/` path, or when a backlog ID is reused, an open `B<n>` lacks its impact · effort tag or a showcase `Limit: B<n>` names no open item. List intentional mentions (removed or external names, link targets, paths) in a `<!-- check-docs-ignore: … -->` comment in that doc.
