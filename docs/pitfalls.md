# Pitfalls

Symptom first, then cause and fix. Delete entries once obsolete.

<!-- check-docs-ignore: exceeded journalctl Killed chromium-browse Failed oom-kill _vts invoker Cannot uptime python3 curl ENOSPC ENOENT fatal unable TS2307 determine semantic Module EnterWorktree Port ERR_CONNECTION_REFUSED ipv4 ip_local_port_range TIME-WAIT Kiritimati Pago_Pago delegateEvents template -->

## Date tests pass here and fail in another time zone

- Symptom: a date filter, tree or bound test passes locally but fails for a contributor or user elsewhere, often off by one day.
- Cause: tests run in the machine's time zone, and `new Date('YYYY-MM-DD')` or a `...Z` timestamp is UTC while other date formats are local.
- Fix: write expectations with local constructors (`new Date(y, m, d)`, `'2023-05-14T18:00'`); for zone-dependent logic, `vi.stubEnv('TZ', …)` per `describe` (see the "date-only values in %s" block in core's `logic.test.ts`); check with `TZ=Pacific/Kiritimati npx vitest run` and `TZ=Pacific/Pago_Pago npx vitest run`.

## Unit tests time out on a busy machine

- Symptom: `Error: Test timed out in 5000ms.` in a test that passes alone, then a cascade of `Cannot read properties of null` in the same file (seen in React's and Solid's `HeaderMenu.test.tsx`, vanilla's `createDataTable.groupingAndViewState.test.tsx`).
- Cause: CPU contention from other work (another project's Playwright suite, a perf run): `npm run check` runs its steps in parallel and the first test of a file pays the cold start.
- Fix: check `uptime`, rerun the file alone, then rerun `check` once the load drops; don't raise the timeout.

## Odd pinned cells turn see-through

- Symptom: on odd rows, scrolled cells show through the pinned column.
- Cause: striping turned off with `none`. `--dt-stripe-background: none` isn't a colour, so the pinned stripe's `linear-gradient` is invalid and drops the whole declaration; an app rule `.dt-tr--odd .dt-td { background: none }` also matches pinned cells and wins the cascade.
- Fix: `--dt-stripe-background: transparent`, and no app background rule for odd rows.

## `git merge -F -` fails

- Symptom: `error: could not read file '-'`; nothing is merged.
- Cause: unlike `git commit`, `git merge -F` doesn't read the message from stdin.
- Fix: write the message to a file and pass its path to `-F`.

## Empty `dist/index.d.ts` after a dependency bump

- Symptom: `packages/{react,vue,solid,vanilla}/dist/index.d.ts` is empty; `build` still exits 0; `check:dist-types` catches it.
- Cause: TypeScript 6 defaults `rootDir` to the tsconfig's directory instead of the common root of the sources, so declarations land in `dist/src/` (adapters: `dist/<pkg>/src/`, as they compile core's source through `paths`) while `vite-plugin-dts` writes entry stubs expecting them one level up. Also, `/// <reference lib="dom" />` is dropped from emitted `.d.ts` unless marked `preserve="true"`, and API Extractor then fails with `Unable to follow symbol for "HTMLElement"`.
- Fix: explicit `rootDir` in each package's `tsconfig.json` (core: `src`, adapters: `..`); `preserve="true"` on `dropdownDomUtils.ts`'s lib reference. Root `package.json`'s `typescript` override keeps a single TypeScript version (API Extractor pins its own) — keep it. After touching `typescript`, `typescript-eslint`, `vue-tsc` or `vite-plugin-dts`, run `npm run check:dist-types`.

## `vite-plugin-dts` 5: adapter `.d.ts` bundling fails or inlines core

- Symptom: `Internal Error: Unable to determine semantic information for declaration: …/packages/core/src/logic.ts:522:11`; mapping `paths` to core's `dist/` instead builds, but `dist/index.d.ts` triples in size with core's types inlined.
- Cause: API Extractor reads the tsconfig `paths` itself, so it follows them into core's source, and treats anything path-mapped as local rather than an external package. `overrideTsconfig` is deep-merged over the plugin's options, so `paths: {}` changes nothing.
- Fix: `overrideTsconfig: { compilerOptions: { paths: null } }` in each adapter's `bundleTypes`, so core resolves as a package and stays an external import.

## Adapters' `/theme` sub-path has no types, or clobbers `index.d.ts`

- Symptom: up to 0.16.0, `dist/theme.d.ts` was missing from the adapters though `exports["./theme"].types` points at it; with `vite-plugin-dts` 5 and `insertTypesEntry`, the theme pass overwrites `dist/index.d.ts` with the theme re-export.
- Cause: `insertTypesEntry` names the entry `index.d.ts`, so a separate `/theme` build pass overwrote it; emitted unbundled, the declaration lands under `dist/<pkg>/src/` (`rootDir` is `..`).
- Fix: build `/theme` as a second `lib.entry` of the adapter's own config, with the main entry named `index` (not the package name) so the bundled types stay `dist/index.d.ts` next to `dist/theme.d.ts`.

## Checkbox stays checked in the browser, test passes in jsdom

- Symptom: clicking a filter checkbox applies the filter but the box keeps its old state; the adapter's test of the same click passes.
- Cause: a click handler calling `preventDefault()` makes the browser revert `.checked` after the click — after React's or Vue's DOM update, so the stale value sticks. jsdom never reverts, so tests can't see it.
- Fix: don't cancel the click when the binding can follow it (React: `readOnly`, no `preventDefault`), or re-apply the state after the revert with core's `deferCheckboxCorrection` (Solid, Vue). Tests simulate the revert: set `.checked` back after the framework's update, then assert after a macrotask. jsdom also lacks `matchMedia`: use core's test helper `stubMatchMedia`.

## Vue test: a key event on a just-opened menu does nothing, sometimes

- Symptom: a Vue test dispatching `keydown` right after opening a menu fails now and then (focus didn't move); the handler never runs.
- Cause: Vue stamps an event with `Date.now()` at the first handler it reaches, and any later handler attached at or after that stamp drops it (`e._vts <= invoker.attached`). The menu's handler gets re-attached a few ms after opening, so a key sent then is lost: 0 ms failed 6/80 runs, 2 ms 22/80, 5 ms none. Real key presses come much later.
- Fix: wait 10 ms before dispatching (the Vue tests' `tick` helpers do).

## Session dies during browser checks: OOM-killed Chromium

- Symptom: the terminal running Claude Code closes mid-task; `journalctl -k` shows `Out of memory: Killed process … (chromium-browse)` and the terminal's scope `Failed with result 'oom-kill'`.
- Cause: pages opened by `browser_run_code_unsafe` scripts and never closed (a step threw before `close()`) piled up to ~12 GB of Chromium; each held `#huge-dataset`'s 200k rows, which the demos now build only once that section scrolls into view.
- Fix: close pages in `try/finally` (`scripts/ux-measure.mjs` and `scripts/ux-step.mjs` do), reuse one page, and don't run several browser-driving agents at once.

## Demo type-check: "has no exported member" from a workspace sub-path

- Symptom: `npm run type-check` fails in `demo/*` with `Module '"@vates/data-table-…"' has no exported member …` for a new export, while every package type-checks.
- Cause: a `tsconfig.json` `paths` entry was missing, so the import resolved through that package's stale built `dist/`. Demos map core sub-paths through a `@vates/data-table-core/*` wildcard; adapter entries (`@vates/data-table-solid`, the `/theme` sub-paths) and the packages' core entries are listed one by one.
- Fix: map the missing specifier to source. Don't give the packages the wildcard: their declaration emit then names inferred core types by file (`import { PagedGroup } from '@vates/data-table-core/logic'`), which the published `exports` reject, and `check:dist-types` fails with `TS2307`.

## Pre-commit `size` passes locally, fails in CI

- Cause: an incrementally updated `node_modules` drifts from `package-lock.json` (different hoisting than `npm ci`).
- Fix: `.husky/post-merge`/`post-checkout` run `npm ci` when the lockfile changes; run `npm ci` manually if in doubt.

## A new label fails pre-commit `size` (vue, solid, vanilla)

- Symptom: `Package size limit has exceeded by N B` after adding a `DataTableLabels` key.
- Cause: each adapter's main entry re-exports every locale (`export * from '@vates/data-table-core/locales'`), so a label costs its string in all 5 locales; consumers tree-shake the unused ones, `size-limit` doesn't.
- Fix: budget about 5× the string per label; raising a limit needs approval.

## Vue boolean prop silently `false` when omitted

- Cause: Vue casts an absent boolean prop with no `withDefaults` default to `false`, not `undefined`.
- Fix: spell out the default in `withDefaults` in both `DataTable.vue` and `DataTableView.vue` (e.g. `showSearch: true`, `defaultGroupsCollapsed`). A function prop (`onRowClick`) stays `undefined` when absent.

## Vue test: `focus.moveTo(row)` or `selection.toggle(row)` matches no rendered row

- Symptom: a test passing a row from its fixture array to a table action sees nothing happen, though the same test with a plain array works.
- Cause: `ref(rows)` deep-wraps each row in a reactive proxy, so the table holds proxies and the fixture's raw row is a different object.
- Fix: feed reactive data through `shallowRef(rows)`, as a consumer with plain row objects would.

## Vue demo: "Property … was accessed during render but is not defined on instance"

- Symptom: a prop just added to `packages/vue/src/types.ts` is ignored in the running Vue demo, with that warning in the dev-server log; unit tests pass.
- Cause: `defineProps<T>()` resolves imported types at SFC compile time, and Vite doesn't recompile the SFC when only the imported type file changes.
- Fix: restart the dev server (`npm run dev:vue`).

## React test grabs the wrong search box

- Cause: global search and the Filter dropdown's search share the `'Search…'` placeholder; global search comes first in DOM order.
- Fix: take the last `getAllByPlaceholderText('Search…')` match for the filter's box.

## Solid: `stopPropagation()` in an `onKeyDown` doesn't stop a `document` listener

- Symptom: a test's `document` keydown spy still fires after a Solid handler called `e.stopPropagation()` (React and Vue stop it).
- Cause: Solid delegates `onKeyDown`/`onClick`… to one listener on `document`, so the handler runs there, alongside the page's own `document` listeners.
- Fix: a native `on:keydown` listener where a key must not reach the page (`components/SearchBox.tsx`).

## Solid/vanilla tests: no DOM reactivity under Vitest

- Cause: Vitest's node-oriented resolution picks solid-js's SSR build.
- Fix: `conditions: ['browser']` in `vitest.config.ts` (see its comment).

## React tests: duplicate React instance / invalid hook call

- Cause: `react` is also a devDep of the package in the workspace.
- Fix: `resolve.dedupe: ['react', 'react-dom', 'react/jsx-runtime']` in `packages/react/vitest.config.ts`.

## E2E test hangs until "Test timeout of 30000ms exceeded"

- Symptom: a Playwright test stalls on a read like `getAttribute` or `innerText`, then fails at the test timeout, often reported on a later line.
- Cause: locator reads wait for the element to exist; a selector matching nothing waits the whole test timeout, even inside `.catch()`.
- Fix: check `isVisible()` or `count()` first (they don't wait), or pass `{ timeout }` to the read.

## E2E or a UX script fails with "Outdated Vite deps"

- Symptom: `npm run e2e` fails every test, or a `scripts/ux-step.mjs`/`scripts/ux-measure.mjs` script throws, with "Outdated Vite deps: restart the dev server" (before that check, each timed out finding the table). The browser got "504 (Outdated Optimize Dep)" for `node_modules/.vite/deps/…`.
- Cause: a demo dev server left running (E2E reuses the Solid demo's) whose Vite dependency cache predates an `npm ci` (or a lockfile change).
- Fix: restart that dev server (`npm run dev:<demo>`, as the error names).

## E2E run fails with ENOENT on a file under `.playwright-e2e/`

- Symptom: a `npx playwright test -c e2e …` run, started while another one runs (parallel agents checking their own specs), fails with an `ENOENT` on a trace or attachment under `.playwright-e2e/`.
- Cause: every run shares `outputDir` (`e2e/playwright.config.ts`) and empties it at start, deleting the other run's files.
- Fix: give each concurrent run its own `--output=<dir>` (e.g. in the session's scratch directory).

## A demo still behaves like the old code, while its unit test passes

- Symptom: a browser check on a running demo dev server shows the bug a fix just closed (the unit test for it passes); no error, and the Vite log shows `hmr update` lines for the file.
- Cause: the dev server's file watcher missed the edit and kept serving its cached transform, so the page still ran the old module. Seen twice in one session from a long-running server in a worktree: after a script rewrote a file in place, and after a plain edit of `packages/core/src/styles.ts`; no `ENOSPC` in its log.
- Fix: check what the server serves, e.g. `curl -s localhost:58981/@fs/<absolute path to the .tsx> | grep -c <new identifier>`, and restart that dev server when it lacks the change.

## A demo renders a blank page: "does not provide an export named …"

- Symptom: a `scripts/ux-step.mjs` script times out finding the table; the page's console shows "The requested module '/@fs/…/packages/core/src/locales.ts?t=…' does not provide an export named 'LABELS_EN'", though the file exports it.
- Cause: a demo dev server left running while core sources were edited serves a stale module graph (seen on React after editing `locales.ts` and `types.ts`; exact Vite trigger not pinned down).
- Also silent: after a second edit to `styles.ts`, the Solid demo kept injecting the previous `DT_STYLES` (no error, just old CSS); `scripts/ux-measure.mjs` now stops with "Stale core styles" when the page's CSS differs from the source.
- Fix: restart that dev server.

## E2E geometry check passes locally, fails in CI

- Symptom: a phone E2E check like `expect(box.x + box.width).toBeLessThanOrEqual(width)` fails only in CI ("Received: 390.625"), on retry too.
- Cause: CI's Linux fonts give different text widths, so controls shift differently; a layout bug that local metrics happen to hide (here: a dropdown's clamp measured once at open, then its trigger moved) shows up there.
- Fix: find the layout dependency rather than loosening the check; probing positions step by step locally shows what moves.

## Unit tests fail in CI with "webidl.util.markAsUncloneable is not a function"

- Cause: jsdom 30 and 31 need Node `^22.22.2 || ^24.15.0 || >=26` (its undici, `>=22.19.0`); CI ran an older Node.
- Fix: workflows take Node from the root `package.json`'s `engines.node` (`node-version-file`); keep that range in line with jsdom's.

## Pre-commit: "fatal: unable to read e69de29…", stray files in the index

- Symptom: `lint-staged failed due to a git error`, then `git status` fails with `fatal: unable to read <sha>`; `git ls-files` lists files from a test's scratch repo.
- Cause: git hooks export `GIT_INDEX_FILE`; a `scripts/__tests__` test running `git` in a temp repo inherits it and writes the commit's index.
- Fix: such a test deletes the `GIT_*` variables from `process.env` first (see `check-docs.test.mjs`); repair with `git rm --cached` on the stray paths.

## React tests or build: "Cannot find package '@vitejs/plugin-react'" in a new worktree

- Symptom: in a worktree made by Claude Code's `EnterWorktree`, `npm run check` fails `test` and `build` with `Cannot find package '@vitejs/plugin-react'`, while core tests pass.
- Cause: that tool creates the worktree without running git hooks, so `post-checkout`'s `npm ci` never runs and the worktree has no `node_modules`; Node then resolves packages from the main checkout's root `node_modules` (the worktree sits inside it), which lacks the adapters' own nested deps. A plain `git worktree add` runs the hook.
- Fix: `.claude/settings.json`'s `WorktreeCreate` hook (`scripts/hooks/worktree-create.mjs`) now creates them with `git worktree add`; in a session started before it, or if its log `~/.claude/logs/worktree-create.jsonl` shows `depsInstalled: false`, run `npm ci` in the worktree.

## Importing the built Solid or vanilla adapter in Node: "window is not defined" or "Client-only API called on the server side"

- Cause: the bundles are compiled for the DOM: Solid's load-time `delegateEvents()` reads `window`, and under Node's default conditions solid-js's server build rejects the hoisted `template()` calls (B59).
- Fix: provide DOM globals and run with `--conditions=browser`, as `dist-types/require.mjs` does.

## Demo server: "Port 5898x is already in use", but nothing listens on it

- Symptom: `npm run dev:vue` (or another demo) fails with `Error: Port 58982 is already in use`, `ss -ltn` shows no listener and the browser gets `ERR_CONNECTION_REFUSED`.
- Cause: the demo ports fall in Linux's ephemeral range (`/proc/sys/net/ipv4/ip_local_port_range`, 32768–60999 by default): an outgoing connection that used the port lingers in `TIME-WAIT` (`ss -tan | grep 58982`).
- Fix: wait for it to clear (about a minute), then start the server again.
