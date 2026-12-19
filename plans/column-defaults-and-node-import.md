# Plan: answer the three consumer ideas (column defaults, Node import, group keys)

Branch: `column-defaults-and-node-import` (worktree `.claude/worktrees/column-defaults`)

## Problem

A consumer on v0.23.0 sent three ideas:

- (1) `groupable` is off by default while `sortable` and `filterable` are on, and the type definitions don't document those defaults.
- (2) Importing `@vates/data-table-solid` in Node throws at load.
- (3) `groupFormat` gets keys as strings (`''` for missing) without any documentation saying so.

Verified:

- (1) `packages/core/src/types.ts:89-91`. `groupable` only gates the UI: `headerMenu.ts:47` and each adapter's `groupableCols` filter. `groupData` ignores it.
- (2) The cause is code Solid's compiler emits to run at load, not our own `window` reads.
  - Browser condition: `window is not defined` (from `delegateEvents`).
  - Node condition: "Client-only API called on the server side" (from a hoisted `template()`).
  - Vanilla fails with the first error. React and Vue are fine.
- (3) `logic.ts:383-387` and `161-164`. `groupFormat` runs only when `groupValue` is set (`logic.ts:86`).

User decisions:

- Breaking the API is fine when it makes it better.
- Grouping becomes on by default.
- Event delegation is turned off now, measured.

## Items

1. ~~Document `groupable` as opt-in~~. Superseded by item 7 (the user chose on by default).
2. Document the grouping keys on `groupFormat`, point to it from `groupValue`, and add the same to `docs/grouped-columns.md` [F1, F2, F4, U2]:
   - `groupFormat` is only called when `groupValue` is set;
   - the key is `String(bucket)`, or `''` for a null/undefined scalar;
   - for an array: one group per element, each formatted on its own element, and `[]` gets `labels.emptyValue`.

   Proven by: a new core test runs `groupData` then `groupText` with a spy `groupFormat`, with `groupValue` returning `1`, `null`, `[]` and `[2, 3]`. The spy receives `'1'`, `''`, `'(none)'`, `'2'` and `'3'`. A column without `groupValue` never calls it [F3, P6].

3. Fix the stale README signatures in react, vue and vanilla: `groupValue(value, row, col)` and `groupFormat(keyPart, labels)` (`react/README.md:372-373` and the same lines in the other two) [F6, U2]. Proven by: grep finds no old signature; `npm run check:docs` passes.
4. Solid README: one line under Usage giving the defaults (sortable, filterable, searchable and groupable all true; `false` opts out), linking to the vanilla README's Grouped columns section [U1]. Proven by: `npm run check:docs` passes.
5. Record the remaining Node limitation: Solid under the default Node condition (SSR, plain Node tests).
   - B59 in `docs/backlog.md`, impact medium [P4]. Direction: a `"solid"` export condition shipping JSX source (the usual Solid route) [P3], or a server build.
   - A `docs/pitfalls.md` entry.
   - The Solid README's Known limitations: both exact error texts. Workaround: vite-plugin-solid in the Vitest config, or `resolve.conditions: ['browser']` plus `server.deps.inline` for solid-js and the adapter [U3, P1].

   Proven by: a scratch consumer outside the workspace that installs the `npm pack` tarballs and runs one Vitest test. Solid with no workaround fails; Solid with the workaround passes [P1].

6. B60 (low) in `docs/backlog.md`: `multiValues` turns a `null` array element into the literal key `'null'`, in grouping and in filter checklists [F1]. Proven by: `npm run check:docs` passes.
7. ⚠️ BREAKING: `groupable` defaults to true.
   - Code: `headerMenu.ts:47` and every adapter's `groupableCols` use `!== false`.
   - Doc comments on all four flags in `types.ts`: each defaults to true, and `false` only hides that column's UI (a programmatic `groupBy` still groups) [U4, F5].
   - Demos and showcase: drop the 70 redundant `groupable: true`, and add `groupable: false` on near-unique columns (IDs, names, free text, raw timestamps without `groupValue`).
   - Docs: `sorting.md:15`, `columns.md:68`, `toolbar.md:41,47`, adapter READMEs.
   - Changelog: a BREAKING entry with the migration ("add `groupable: false` to columns that shouldn't be grouped by").

   Proven by: in core and in each adapter (React, Vue, Solid, vanilla via Solid), a test where a column without `groupable` is offered in the Group dropdown and the header menu, and `groupable: false` hides it. Existing tests that relied on the old default get an explicit `groupable: false`, never a weakened assertion. Also `npm run check`, e2e included, and a grep that core's `dist/index.d.ts` shows the comments [P5].

8. Compile Solid and vanilla without event delegation (`delegateEvents: false` in both `vite.config.ts` files), with a comment giving the why [P2].
   - Effect: vanilla imports in plain Node; Solid imports under the browser condition.
   - Docs: `docs/solid-package.md`, a vanilla README note, and a changelog entry under Fixed.
   - Update the size budgets if they move (spike: vanilla went from 28,363 to 27,999 B gzipped).

   Proven by:
   - a test that loads the built vanilla bundle in a plain Node child process without error (fails before the change);
   - `npm run check`, e2e included;
   - before and after numbers from `perf-browser` on the huge dataset, plus a listener count. If they regress noticeably, the item is dropped and the regression is reported.

## Dropped

- Lazy `window` access: our code isn't the cause.
- Keeping `groupable` opt-in: the user chose consistency, `false` opts out like `sortable` and `filterable`.
