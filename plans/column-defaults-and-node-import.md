# Plan: answer the three consumer ideas (column defaults, Node import, group keys)

Branch: `column-defaults-and-node-import` (worktree `.claude/worktrees/column-defaults`)

## Problem

A consumer on v0.23.0 sent three ideas:

- (1) `groupable` is off by default while `sortable`/`filterable` are on, and the type definitions don't document those defaults;
- (2) importing `@vates/data-table-solid` in Node throws at load;
- (3) `groupFormat` gets keys as strings (`''` for missing), and nothing says so.

Verified:

- (1) `packages/core/src/types.ts:89-91`. `groupable` gates only the UI: `headerMenu.ts:47` and the Group dropdown. `groupData` ignores it. The React, Vue and vanilla READMEs state the default, but the Solid README doesn't.
- (2) The cause is code that Solid's compiler emits to run at load, not our own `window` reads.
  - Browser condition: `window is not defined` (`delegateEvents`).
  - Node condition: "Client-only API called on the server side" (hoisted `template()`).
  - Vanilla fails with the first error. React and Vue are fine.
- (3) `logic.ts:383-387`, `161-164`. `groupFormat` runs only when `groupValue` is set (`logic.ts:86`).

## Items

1. In `types.ts`, document the defaults:
   - `filterable`: "Default: true".
   - `groupable`: "Default: false (opt-in): grouping a near-unique column makes one group per row; set it on low-cardinality columns, add `groupValue` for continuous ones". Say that it only gates the UI and that a programmatic `groupBy` still groups [U4, F5].

   Proven by: after `npm run build -w packages/core`, a grep of `packages/core/dist/index.d.ts` shows both comments [P5]; type-check and lint pass.

2. Document the grouping keys on `groupFormat`, and point to it from `groupValue`. Add the same to `docs/grouped-columns.md` [F1, F2, F4, U2]:
   - only called when `groupValue` is set;
   - the key is `String(bucket)`, or `''` for a null/undefined scalar;
   - for an array: one group per element, each formatted on its own element; `[]` gets `labels.emptyValue`.

   Proven by: a new core test that runs `groupData` then `groupText` with a spy `groupFormat`. `groupValue` returns `1`, `null`, `[]` and `[2, 3]`; the spy receives `'1'`, `''`, `'(none)'`, `'2'` and `'3'`. A column without `groupValue` never calls the spy [F3, P6].

3. Fix the stale signatures in the react, vue and vanilla READMEs: `groupValue(value, row, col)`, `groupFormat(keyPart, labels)` (`react/README.md:372-373` and the same lines in the others) [F6, U2]. Proven by: a grep shows no old signature left; `npm run check:docs` passes.
4. In the Solid README, add one line under Usage: grouping is opt-in per column. Give the defaults (sortable, filterable and searchable true; groupable false) and link the vanilla README's Grouped columns section [U1]. Proven by: `npm run check:docs` passes (it checks the link).
5. Record the Node import limitation:
   - in `docs/backlog.md` as B59, impact medium (SSR and prerender too) [P4], with the options:
     - for Solid, a `"solid"` export condition shipping JSX source (the usual Solid route) [P3];
     - a server build;
     - `delegateEvents: false` (see the open question);
   - in `docs/pitfalls.md`;
   - in the "Known limitations" sections of the Solid and vanilla READMEs, with both exact error texts and a workaround per package [U3, P1]:
     - Solid: vite-plugin-solid in the Vitest config, or `resolve.conditions: ['browser']` plus `server.deps.inline` for solid-js and the adapter;
     - vanilla: a jsdom environment.

   Proven by: a scratch consumer outside the workspace, installing `npm pack` tarballs, runs one Vitest test in three states: Solid with no workaround fails, Solid with the workaround passes, vanilla with jsdom passes [P1].

6. Record in `docs/backlog.md` as B60 (low): `multiValues` turns a `null` array element into the literal key `'null'`, in grouping and in filter checklists [F1]. Proven by: `npm run check:docs` passes.

## Dropped

- Making `groupable` default to true: a near-unique column gives one group per row, while sorting or filtering any column is harmless; it would also mean auditing every column.
- Lazy `window` access: our code isn't the cause.
- Changelog entry [U5]: README and doc comment fixes only, no behaviour change, and Keep a Changelog has no Docs section (`SKIP_CHANGELOG=1`).

## Open questions

- `delegateEvents: false` (compiles every event as a per-element listener) [P2]. Spike results:
  - vanilla then imports in plain Node (22 exports), and its gzip size drops from 28,363 to 27,999 B;
  - Solid would then work under the browser condition (the reporter's case), but not the Node one.

  Unmeasured: the listener and memory cost on a large page, and any change in event semantics. Option A: backlog only (items as above). Option B: ship it now, as an extra item proven by the full test suite plus e2e and a before/after measurement with `perf-browser`.
