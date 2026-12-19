# Plan: answer the three consumer ideas (column defaults, Node import, group keys)

Branch: `column-defaults-and-node-import` (worktree `.claude/worktrees/column-defaults`)

## Problem

A consumer on v0.23.0 sent three ideas: (1) `groupable` is off by default while `sortable`/`filterable` are on, and the type definitions document none of the three defaults except `sortable`; (2) importing `@vates/data-table-solid` in Node throws at load; (3) `groupFormat` receives keys as strings (`''` for missing) even when `groupValue` returns numbers, and the docs don't say so.

Findings:

- (1) Confirmed: `packages/core/src/types.ts:89-91`. `filterable` and `groupable` have no doc comment, and `headerMenu.ts:47` and the adapters' Group dropdown check `groupable === true`. The adapter READMEs already say grouping is opt-in (`packages/react/README.md:161`).
- (2) Reproduced, but `window` isn't the cause in our code. Solid's compiler emits load-time calls. Browser condition: `window is not defined` from `delegateEvents`. Default Node condition: "Client-only API called on the server side" from a hoisted `template()`. Vanilla fails the same way; React and Vue import fine.
- (3) Confirmed: `logic.ts:383-387` stringifies keys with `String(v ?? '')`.

## Items

1. Document the capability defaults in `packages/core/src/types.ts`: `filterable` "Default: true"; `groupable` "Default: false (opt-in): grouping a near-unique column makes one group per row". Proven by: `npm run type-check` and lint pass, and the built `packages/solid/dist/index.d.ts` shows both comments on `ColumnDef`.
2. Document the group key's form on `groupFormat` (and point to it from `groupValue`) in `types.ts`, plus one sentence in `docs/grouped-columns.md`: the key arrives as `String(value)`, `''` for `null`/`undefined`, one call per part for a multi-value column. Proven by: `npm run check:docs` passes, and an existing or new core test asserts that `groupFormat` receives `'1'` for a numeric bucket and `''` for a missing one.
3. Record the Node import limitation as backlog item B59 in `docs/backlog.md` (both errors and when each appears, the jsdom workaround, the server-build direction), plus a `docs/pitfalls.md` entry starting with the exact error text. Proven by: `npm run check:docs` passes.

## Dropped

- Making `groupable` default to true: grouping by an ID or name column gives one group per row and clutters the Group dropdown, whereas sorting or filtering any column is harmless. It would also mean auditing every demo and consumer column.
- Lazy `window` access: our code reads `window` only inside functions, so it isn't the cause.
- Compiling with `delegateEvents: false`: a spike showed it fixes only the browser condition, at an unmeasured cost of one listener per element instead of one per document.
- A server build under the `node` export condition for Solid and vanilla, done now: two more build entries, size budgets and export maps, for a need (one consumer's unit tests) that a jsdom environment already covers. This goes in the backlog instead (item 3).
- Changelog entry: doc comments only (`SKIP_CHANGELOG=1`).

## Open questions

- None blocking. After merging, the peer session gets one line per idea.
