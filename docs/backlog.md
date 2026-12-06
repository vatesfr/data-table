# Backlog

<!-- check-docs-ignore: vflow optimize ORDER compareInOrder keepOnly parseFr colgroup -->

Code health items (simplicity, duplication, maintainability, dev loop) from `vflow:optimize` reviews; UX items live in [improvements](improvements.md). A fix closes its item in one commit naming its `B<n>`, and removes it here. Line counts are reviewer estimates.

Next free ID: **B58** (IDs are never reused; `npm run check:docs` checks it against the file's history).

Impact: **high** (a use case or a common need is blocked or worked around) · **medium** · **low**. Effort: **S** (core or one token) · **M** (every adapter) · **L** (a new structure). Pick high impact, low effort first.

## Open

- **B14 · low · S** — dropdown drag-reorder row lookup (`react/src/hooks/useDropdownReorder.ts`, `vue/src/composables/useDropdownReorder.ts`, `solid/src/dragReorder.ts`) still copied 3×. A core `resolveDropdownDragRow(root, {target, clientY}, attr)` measured core +64 B against adapters −42 to −66 B gzip, so the Vue, Solid and vanilla totals grew. Direction: retry only with a more compact signature, measured with `node scripts/size-diff.mjs`.
- **B24 · low · S** — root `package.json` `test` runs 5 vitest processes in sequence. A root `vitest.config.ts` with `projects: ['packages/*/vitest.config.ts']` ran the test step in 12 s instead of 15–17 s with the same 2,063 tests, but stage 1 of `check.mjs --staged` stayed at 15–17 s, bound by its other parallel steps. Direction: retry once type-check or build gets faster.

- **B46 · medium · S** — vanilla has no single-field setters: an outside search box calls `setViewState({ ...getViewState(), searchQuery })`, since `setViewState` resets every field the view leaves out.
- **B48 · medium · S** — two tables persisted to the URL with the same `paramName` (default `view`) overwrite each other silently; nothing warns.

## Showcase limits

What `demo/showcase` pages wanted and the public API couldn't give. Each page marks the spot with a `Limit: B<n>` comment: once an item ships, update those spots and remove the item.

- **B26 · high · S** — no token for cell padding or row height: a console or log viewer wants dense rows, a catalog airy ones. Pages: infra, logs, catalog.
- **B27 · medium · S** — no token for the header row (background, text color, weight, case): it shares `--color-background-tertiary` and `--font-weight-medium` with the rest of the table. Pages: catalog, sports.
- **B28 · medium · M** — no way to hide the toolbar, the header menus and the pager, e.g. for a printed report. Page: ledger.
- **B29 · low · S** — no hook to style group header and aggregate rows (e.g. as report section breaks). Page: ledger (no comment: nothing in the page would change).
- **B30 · medium · S** — no public way to build a share link for a view that isn't applied (`encodeViewState` is internal), so saved searches are buttons, not links. Page: logs.
- **B31 · medium · M** — date grouping stops at the day (`DatePart`); a log viewer wants hour or minute buckets. Page: logs.
- **B33 · high · M** — `datePartGroup('month')` and the date filter tree name months in the browser's locale, not the table's labels; a French table in an English browser mixes languages. Page: ledger.
- **B36 · medium · M** — a column header can't carry a description or tooltip, which abbreviated headers (GP, G, A) need. Page: sports.
- **B37 · low · M** — groups order only by their key, never by an aggregate (e.g. clubs by total points). Page: sports.
- **B38 · low · S** — `numericRangeGroup`'s unit is only a suffix ("50–100 €", never "€50–€100"). Page: catalog.
- **B39 · low · M** — no public per-value counts under the current search and filters, for an app's own facet chips. Page: catalog.
- **B41 · low · L** — the toolbar can't render without the table body, so a headless view (cards) can't reuse the Sort/Filter controls. Page: catalog.
- **B42 · medium · S** — no public way to compare two views; telling which saved view is active means serializing `getViewState()` with sorted keys. Pages: users, logs.
- **B43 · high · M** — each column header is two Tab stops (sort, menu): from the search box, 19 Tabs reach the first row of a 9-column table. Page: users (a "Jump to rows" link with `focus.moveTo`).
- **B49 · medium · M** — a column `width` is only set on its `<th>` under automatic table layout, so it's a hint: a 190 px Name column renders ~99 px and wraps (the Solid demo's 160 px Name renders ~98 px). Make it hold (`<colgroup>`, or a minimum width) or document it as a hint. Page: infra (one-line cell renders).

## Declined

- **B44** — `group.clear()` dropping the sort entries grouping added. Ungrouping keeps them on purpose ([grouped columns](grouped-columns.md)), and nothing tells a grouping sort from one the user set on that column before grouping, so dropping it would lose a user's own sort. Apps leaving a grouped view call `sort.remove` (showcase sports).
- **B18** — splitting React's `DataTableView.tsx` and Vue's `DataTableView.vue` into per-dropdown components like Solid's. Reviewers estimated 30–80 B gzip per component (~150–300 B per adapter, against ~100 B of budget headroom); it moves no logic out, only adds props and a focus-restore effect per component, and the coupled areas (Filter, ActiveBar, TableBody: chip→dropdown focus, Vue's dynamic `cell-*`/`group-*`/`filter-*` slots) would need imperative handles. The duplicated logic it aimed at now lives in core (B8–B14). Revisit if a view becomes hard to change.
