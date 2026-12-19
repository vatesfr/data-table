# Backlog

<!-- check-docs-ignore: vflow optimize ORDER compareInOrder keepOnly parseFr colgroup Client-only delegateEvents -->

Code health items (simplicity, duplication, maintainability, dev loop) from `vflow:optimize` reviews; UX items live in [improvements](improvements.md). A fix closes its item in one commit naming its `B<n>`, and removes it here. Line counts are reviewer estimates.

Next free ID: **B61** (IDs are never reused; `npm run check:docs` checks it against the file's history).

Impact: **high** (a use case or a common need is blocked or worked around) · **medium** · **low**. Effort: **S** (core or one token) · **M** (every adapter) · **L** (a new structure). Pick high impact, low effort first.

## Open

- **B14 · low · S** — dropdown drag-reorder row lookup (`react/src/hooks/useDropdownReorder.ts`, `vue/src/composables/useDropdownReorder.ts`, `solid/src/dragReorder.ts`) still copied 3×. A core `resolveDropdownDragRow(root, {target, clientY}, attr)` measured core +64 B against adapters −42 to −66 B gzip, so the Vue, Solid and vanilla totals grew. Direction: retry only with a more compact signature, measured with `node scripts/size-diff.mjs`.
- **B24 · low · S** — root `package.json` `test` runs 5 vitest processes in sequence. A root `vitest.config.ts` with `projects: ['packages/*/vitest.config.ts']` ran the test step in 12 s instead of 15–17 s with the same 2,063 tests, but stage 1 of `check.mjs --staged` stayed at 15–17 s, bound by its other parallel steps. Direction: retry once type-check or build gets faster.
- **B58 · low · M** — no supported way to animate rows sliding to their new place when sort, filters or grouping change. A consumer animates it itself, reading the private `data-row-key` (Solid/vanilla only) and listening to every pointerdown/keydown, since nothing fires before a view change re-renders. Direction: an opt-in built-in row-move animation in every adapter (preferred), or a public pre-render hook plus a documented row id → `<tr>` lookup.
- **B59 · medium · M** — the Solid and vanilla bundles can't be imported without a DOM (SSR, prerender, a Node test importing column helpers). In the browser build of solid-js, the compiled bundle's load-time `delegateEvents()` reads `window` (`window is not defined`); under Node's default conditions, solid-js's server build rejects its hoisted `template()` calls (`Client-only API called on the server side`). Consumers load them with DOM globals and the `browser` condition (READMEs' Known limitations). Direction: a `"solid"` export condition shipping the JSX source, compiled by the consumer's vite-plugin-solid for DOM or SSR (the usual Solid library route; check the core sub-path imports resolve), else a second build compiled for SSR. Rejected: compiling with `delegateEvents: false`, which made both load in Node but ran the table's handlers before a Solid consumer's delegated ones (a cell's `stopPropagation()` no longer stopped the row click), kept clicks on its menus from reaching a page's own outside-click listeners on `document`, and may have slowed sorting by 15–20 %.
- **B60 · low · S** — `multiValues` (`core/src/logic.ts`) turns a `null`/`undefined` array element into the literal key `'null'`/`'undefined'`, a visible group and filter checklist value, while a missing scalar becomes `''`. Direction: decide whether such elements map to `''` or are dropped, then apply it in grouping and filtering alike.

## Showcase limits

What `demo/showcase` pages wanted and the public API couldn't give. Each page marks the spot with a `Limit: B<n>` comment: once an item ships, update those spots and remove the item.

- **B28 · medium · M** — no way to hide the toolbar, the header menus and the pager, e.g. for a printed report. Page: ledger.
- **B29 · low · S** — no hook to style group header and aggregate rows (e.g. as report section breaks). Page: ledger (no comment: nothing in the page would change).
- **B30 · medium · S** — no public way to build a share link for a view that isn't applied (`encodeViewState` is internal), so saved searches are buttons, not links. Page: logs.
- **B31 · medium · M** — date grouping stops at the day (`DatePart`); a log viewer wants hour or minute buckets. Page: logs.
- **B36 · medium · M** — a column header can't carry a description or tooltip, which abbreviated headers (GP, G, A) need. Page: sports.
- **B37 · low · M** — groups order only by their key, never by an aggregate (e.g. clubs by total points). Page: sports.
- **B38 · low · S** — `numericRangeGroup`'s unit is only a suffix ("50–100 €", never "€50–€100"). Page: catalog.
- **B39 · low · M** — no public per-value counts under the current search and filters, for an app's own facet chips. Page: catalog.
- **B41 · low · L** — the toolbar can't render without the table body, so a headless view (cards) can't reuse the Sort/Filter controls. Page: catalog.
- **B42 · medium · S** — no public way to compare two views; telling which saved view is active means serializing `getViewState()` with sorted keys. Pages: users, logs.

## Declined

- **B44** — `group.clear()` dropping the sort entries grouping added. Ungrouping keeps them on purpose ([grouped columns](grouped-columns.md)), and nothing tells a grouping sort from one the user set on that column before grouping, so dropping it would lose a user's own sort. Apps leaving a grouped view call `sort.remove` (showcase sports).
- **B18** — splitting React's `DataTableView.tsx` and Vue's `DataTableView.vue` into per-dropdown components like Solid's. Reviewers estimated 30–80 B gzip per component (~150–300 B per adapter, against ~100 B of budget headroom); it moves no logic out, only adds props and a focus-restore effect per component, and the coupled areas (Filter, ActiveBar, TableBody: chip→dropdown focus, Vue's dynamic `cell-*`/`group-*`/`filter-*` slots) would need imperative handles. The duplicated logic it aimed at now lives in core (B8–B14). Revisit if a view becomes hard to change.
