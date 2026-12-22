# View links and comparison (B30, B42)

Branch: `feat/view-links` (merged `--no-ff`). Items 1–3 landed on main before it (merge 799ab26, U49 f770483).
Sequential: each step edits `CHANGELOG.md` and the backlogs, so landing in order avoids re-resolving conflicts. Reviewed round 1 by 3 agents (core API F, adapter UI U, consumer C); nothing contested.

## Items

4. B30: `encodeViewState` public — core main entry, re-exported identically by React, Vue, Solid, vanilla. Link recipe: `` `?${new URLSearchParams({ view: encodeViewState(v) })}` `` (or the app's `paramName`). `decodeViewState` stays internal. Proven by: per adapter, a persistence test that a link built with the adapter's exported `encodeViewState` opens with that view through `useUrlView`/`syncViewToUrl`/`usePersistence`, including a partial link on a table with a non-empty `initialViewState` (default sort kept) [C6]; `dist-types/{react,vue,solid,vanilla}.ts` typed import + `require.mjs` `typeof === 'function'` [F4].
5. B42: public `isSameView(a, b)` in core `view.ts`, re-exported like 4, reusing `sameStringSet`/`sameSorts`/`sameRecord`/`sameFilterMap`/`sameRangeMap` (`view.ts:142-173`). Equal when `setViewState` gives the same result on any table [C4]. Per field: a field `undefined` = absent [F5]; `visibleCols`, `collapsedGroups`, filter/exclude value lists compared as sets [C1, F1]; record key order ignored (`filters`, `excludeFilters`, `filterModes`, `rangeFilters`); empty filter lists and empty ranges ignored inside a present field, but a present field (even empty) ≠ absent; `sorts`, `groupBy`, `columnOrder` ordered; `page`, `pageSize`, `searchQuery` compared too. Malformed input (non-array where an array is expected, from stale localStorage) returns `false`, never throws. Rules in JSDoc. Proven by: core tests, one per rule — `{}`/`{}`, `{ sorts: undefined }`/`{}`, `{}`/`{ sorts: [] }`, `{ filters: { a: [] } }` vs `{ filters: {} }` (equal) and vs `{}` (not), key order per record field, value and `visibleCols` order, sort order differs, malformed input; round trip: after `setViewState(saved)`, `isSameView(getViewState(), saved)` for each showcase saved view [F5, C3].
6. Showcase: logs saved searches become `<a href="?view=…">` links: plain left click → `preventDefault` + `table.setViewState(view)`; Ctrl/Meta/Shift/middle click open normally; `aria-current="true"` replaces `aria-pressed` [C2, U1, U2]. Logs and users drop the `viewKey` JSON hack for `isSameView`; remove `Limit: B30`/`Limit: B42` comments, same commit as item 7's backlog removal (`check-docs.mjs:117`) [U7]. No `{}` saved search becomes a link (`e30` vs deleted param) [F7]. Proven by: `e2e/showcase-logs.spec.ts` rewritten with `getByRole('link')` + `aria-current`; a plain click applies the view without navigating and updates the URL; a step opening a saved search's href directly shows its rows, its link current, the others not; `showcase-users.spec.ts` still green.
7. B30/B42 docs: `docs/view-persistence.md` (which helper is public, link recipe, equality rules incl. comparing against `getViewState()`'s normalized form and that page/collapsed groups count) [C5, C7, F6]; `packages/core/README.md` public list and internal list (`:33`); the four adapter READMEs; remove B30/B42 from `docs/backlog.md`; CHANGELOG Added (two entries, `**Bold lead**:` style). Proven by: `npm run check:docs`; `npm run check:dist-types`.
8. Size: after building, `ls packages/core/dist`; if `view.ts` lands in a chunk outside `dist/logic-*.js`, widen the internal budget's glob so it still counts everything (internal total must not drop) [F2]. Measure with `node scripts/size-diff.mjs`; raise budgets per Decisions below [F3]. Proven by: `npm run size` green; size-diff shows no entry silently shrinking.

## Dropped

- Equality via `encodeViewState(a) === encodeViewState(b)`: key and value order leak into the string.
- Public `decodeViewState`, a `viewUrl(view, paramName?)` helper, an options argument to `isSameView` (e.g. ignore page): no use case; the link is one line (all three reviewers).
- Names `viewStatesEqual` / `areViewsEqual`: suggest deep equality; `isSameView` matches `isViewClearable` (all three reviewers).
- IME guard on the dropdown searches (same gap, `react/DataTableView.tsx:133`, `solid/FilterPane.tsx:299`, `vue/FilterPane.vue:251`): out of scope, recorded as a new U-item in item 3's commit.

## Decisions

- Budgets (user, 2026-12-22): raise the ones `isSameView` and the re-exports push over to measured size + ~100 B; before/after per entry from `node scripts/size-diff.mjs` in the commit body.

## Open questions

(none)
