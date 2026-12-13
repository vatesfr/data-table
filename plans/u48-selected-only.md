# U48: "selected only" view

Branch: `u48-selected-only`

## Problem

A filter or search can hide selected rows, and nothing shows them: before a bulk action the user can't review what it will hit (`selection.all` keeps hidden rows, `selection.rows` drops them). Decided design (docs/improvements.md U48): a "selected only" state next to the filters, set by an action the app calls from its own "N selected" bar (no built-in toolbar button), shown as a chip in the active bar, cleared by "Clear filters"/`clearAll`; rows unticked while it's on stay listed until it's turned off; not part of `TableViewState`; all adapters. API name decided with the user: `table.filter.selectedOnly` / `table.filter.setSelectedOnly(on)`.

Behaviour:

- Turning it on snapshots the selection. Listed rows: rows of `sortedData` in the snapshot or currently selected (sorted as usual). Search and filters are skipped while on, their state kept, so turning it off restores the view. Page goes to 1. No-op when no selected row is in the data (empty selection, or stale rows without `getRowId`) or when already on (no callback either).
- Selection changes never turn it off: unticking a listed row (one by one, header select-all, `selection.clear()`, vanilla `setSelection([])`) keeps it listed; a row ticked from outside is added. (Review U7, F4: one rule instead of exceptions.)
- Turned off by: `setSelectedOnly(false)`, the chip's ×, every `filter.*` mutator (`filter.clear()` included), `search.setQuery` (so typing, the search ×, Esc in the search box), `setViewState(...)` (so `clearAll`, saved views, URL popstate). Esc in a non-empty search both turns it off and clears the search: accepted, documented (U8).
- The listed set becoming empty after a data change (no `getRowId`, or every snapshot id deleted) turns it off, so the body never shows a misleading "No matching rows" and the user's filters aren't lost to its button (U3).
- `selection.rows` stays "selected rows in the current view", so while on it includes rows the filters hid, and vanilla `onSelectionChange` fires on toggle. Documented; demos and showcase act on `selection.all` (U1, F2). Vanilla `getProcessedData()` returns the listed rows while on (U6).
- Pagination pages over the listed rows; grouping groups them, collapsed state untouched (pinned by a test).
- With `getRowId`, a data refresh remaps the snapshot like the selection (`reconcileSelection`); deleted ids drop out.
- Clear all shows when `isViewClearable(getViewState()) || filter.selectedOnly`. `filter.activeCount` and the Filter button's × unchanged.
- Needs the state hook (`useTableState`/`createTableState`) + `DataTableView`; `<DataTable>` users can't reach it (documented, like `focus.moveTo`) (U6).

## Items

1. Core: `selectedOnlyRows(sortedRows, snapshot, selection, getRowId?)` in `packages/core/src/logic.ts` ("Selection identity"), exported from `internal.ts`, as `getSelectedRows(sortedRows, new Set([...snapshot, ...selection]), getRowId)` (F6). Labels in `types.ts` and all 5 locales: `selectedOnly` (EN "Selected only", FR "Sélection uniquement", ES "Solo seleccionadas", DE "Nur Auswahl", PT "Apenas selecionadas") (U5) and `showAllRows` for the chip × (EN "Show all rows", FR "Afficher toutes les lignes", ES "Mostrar todas las filas", DE "Alle Zeilen anzeigen", PT "Mostrar todas as linhas") (U4).
   Proven by: core `logic.test.ts` (keeps unticked snapshot rows; adds newly selected; keeps sorted order; id matching with `getRowId`; `[]` for gone objects without `getRowId`; empty snapshot and selection → `[]`); the existing locale parity test; `npm run check:dist-types` (F7).
2. Solid state (`packages/solid/src/createTableState.ts`, vanilla inherits): snapshot signal `Set<TRow> | null`; remap in `setData`, set `null` when the listed set comes out empty; `processedData` branches, reading `selection()` only when on; exit through one wrapper `exitAnd(fn) => batch(() => { setSnap(null); fn() })` around every `filter.*` mutator (`:311-384`), `search.setQuery`, `setViewState` (`:528-541`) (F1); `filter.selectedOnly` / `filter.setSelectedOnly(on)`.
   Proven by: `createTableState.test.ts`: filter hiding 2 of 5 selected → on lists 5, filter state unchanged; untick keeps row, off restores filtered view; empty selection no-op; already-on no-op; table-driven over every function in `table.filter` except `setSelectedOnly`, each turns it off and its own edit applies (T-U48-2, F5); `search.setQuery`, `clearAll`, `setViewState` turn it off; table-driven paths that must NOT turn it off: `sort.toggle`, `group.toggle`, `pagination.setPage`/`setPageSize`, column move/hide, `selection.toggle`/`toggleAll`/`setAll`/`clear`, `setData` with `getRowId`; started on page 2, `getViewState()` after on and after off equals the earlier one with `page: 1` (T-U48-1); `getRowId` refresh keeps rows, deleted id drops, all ids deleted → off; without `getRowId` a refresh → off; shift-click range and header select-all while on keep rows listed; grouping groups listed rows, `group.collapsed()` unchanged; `recompute.test.ts` with named spies: off, a tick calls neither `filterData` nor `selectedOnlyRows`; on, a tick calls `selectedOnlyRows` once and not `sortData`; on, one filter edit runs `filterData` once (F1, T-U48-4).
3. Solid view: chip in `components/ActiveBar.tsx` (`dt-chip dt-chip--filter dt-chip--selected-only`, rendered outside the `activeCount() > 0` guard; body a plain span since it has no action, unlike the other chips' dropdown buttons, documented; × named `showAllRows`, calls `focusChipNeighbor` + `setSelectedOnly(false)`); `canClearAll` in `DataTableView.tsx`.
   Proven by: `ActiveBar.test.tsx`/`TableBody.test.tsx`: localized chip and × name (FR); × turns off and moves focus to the neighbour chip, or to `.dt-search-input` when it was the only chip (T-U48-5); Clear all appears with only selected-only on and clears it.
4. React (`useTableState.ts`, `DataTableView.tsx`): same as 2 and 3; `useState` snapshot, remap in the `data !== prevData` block, `processedData` memo with deps `[snap, selection, sortedData, narrowedData, getRowId]` next to the existing memo (`:170-181`), returning `narrowedData` itself while off so a tick recomputes nothing downstream (F3). Amended: the conditional `snap ? selection : null` dep bought nothing (the memo already returns the same array), and the remap block reading `snap` outside a state updater made the React Compiler lint (`preserve-manual-memoization`) skip the hook, so the remap uses an updater.
   Proven by: the same cases in `useTableState.test.ts`, `DataTableView.test.tsx`, `recompute.test.ts`.
5. Vue (`useTableState.ts`, `DataTableView.vue`): same; `shallowRef` snapshot, remap in `watch(data)`, branching computed.
   Proven by: the same cases in `useTableState.test.ts`, `DataTableView.test.ts`, `recompute.test.ts`.
6. Vanilla (`src/index.tsx`, `src/types.ts`): `setSelectedOnly(on)`, `isSelectedOnly()`, `onSelectedOnlyChange(cb): () => void` (deferred `createEffect(on(...))` like `onSelectionChange`).
   Proven by: `createDataTable.selectionAndKeyboardNav.test.tsx`, API wiring only (T dup): lists hidden selected rows; `isSelectedOnly` reflects state; callback fires `true` on, `false` after the chip's × and after `clearAll()`, not on the no-ops; unsubscribe stops it; what `onSelectionChange` receives on toggle (F2).
7. Demos: React/Vue/Solid `#row-selection` move from `<DataTable>` to the state hook + `DataTableView`; the "N selected" bar counts `selection.all` and stays shown while `selectedOnly` is on, with a toggle whose label changes "Show selected"/"Show all" (no `aria-pressed`, ui-guidelines:31) (U2, U7); bulk actions act on `selection.all`; vanilla the same with instance methods; showcase users: bulk bar counts and acts on `selection.all`, gets a "Review" toggle. Step 5 added to `docs/use-cases.md` UC03 in the same commit as the e2e (T-U48-3).
   Proven by: e2e `e2e/uc03-selected-only.spec.ts` (`UC03.5 …`, Solid demo, desktop and phone, filtering through search or uc01's `pick`): select 3, filter hiding 2 → "Show selected" → 3 rows and chip, toggle reads "Show all"; untick one → still 3; chip × → filtered view; filter hiding all 3 → bar still shown, toggle works; `npm run check:use-cases`; `npm run type-check`.
8. Docs: new "Selected only" section in `docs/selection-and-row-click.md` (behaviour, `selection.rows` meaning while on, needs the hook, not persisted, Esc in search); `docs/table-state.md` filter namespace; `docs/toolbar.md` chip (span body, why) and Clear all rule; `docs/packages.md` vanilla methods and `getProcessedData`; U48 removed from `docs/improvements.md`; CHANGELOG Added (both labels).
   Proven by: `npm run check:docs`.

## Dropped

- Applying search/filter edits silently while on: the list would no longer match the toolbar once turned off.
- Clearing search and filters when turning it on: loses the user's view.
- `selection.only`/`selection.setOnly` namespace: the user chose `filter.*`, with what clears it.
- A built-in toolbar button: the backlog design leaves the trigger to the app's own selection bar.
- `selection.clear()` turning it off: made vanilla `setSelection([])` and header untick-all inconsistent with it (F4); selection changes never exit.
- Computing `selection.rows` from the filtered view while on: it would no longer match the rows shown.
- Chip × reusing "Clear filter": it doesn't clear a filter (UC09.6).
- Relying on the empty-body "Clear search and filters" button to leave the mode: it drops the user's filters.

## Open questions

- Grouping with `defaultGroupsCollapsed: true` leaves listed rows one click away; expand groups holding listed rows only if the UX re-check finds it a problem.
- Size budgets: measure with `node scripts/size-diff.mjs` once item 2 lands and ask for any raise then, with numbers.
