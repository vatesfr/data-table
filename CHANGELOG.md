# Changelog

All notable changes to this project will be documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).
This project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- **Build a link to any view**: every adapter exports `encodeViewState(view)`, so `` `?view=${encodeViewState(view)}` `` (or your own `paramName`) opens that view through the URL persistence helpers. Saved searches can be real links, openable in a new tab.
- **Tell which saved view is active**: `isSameView(a, b)` compares two views ignoring key order, filter value order and empty filters, so `isSameView(saved, table.getViewState())` marks the current one.

### Changed

- ⚠️ **BREAKING:** **every column is groupable by default**, like sorting and filtering: a column without `groupable` now appears in the Group dropdown and its header menu. To keep a column out, typically a near-unique one (an id, a name), set `groupable: false`, also on a column whose values are objects (shown through `render`), which would otherwise group every row together; `groupable: true` is no longer needed.
- ⚠️ **BREAKING:** `DataTableLabels` gains a required `removeFilter(column)` label, naming the × of each filter chip and of the Filter dropdown's columns ("Remove filter: Salary"), so a screen reader can tell them apart. A complete custom locale must add it. Partial `labels` overrides still work, but `clearColumnFilter` now only names the header menu's "Clear filter" item: override `removeFilter` too to reword the ×.

### Fixed

- **Grouping no longer empties the table**: the Group dropdown and the header menu don't offer to group by the only column still shown, which would have left the table with no column, unless it has `keepVisibleWhenGrouped`.
- **Esc in the search box clears it**, as in the dropdowns' searches; on an empty box Esc is left to the page (e.g. to close a dialog).
- **A filter on a missing column no longer empties the table**: a shared link or saved view filtering a column the table doesn't have (removed, or absent from this data set) is now ignored instead of hiding every row. The view keeps it, so it applies again once that column is back. A filter on a row field with no column definition still filters on that field's raw value.
- **Filtering on an empty value names it**: a filter chip or checklist entry for rows with no value in a single-value column was blank ("Status: "); it now reads "(none)" (the `emptyValue` label), as for empty arrays. Saved views and links are unaffected. A column's `renderFilterLabel` still receives `''`.
- **React, Vue: the chip of a filter on a field with no column names that field**, as in Solid and vanilla, instead of starting with a bare ":".

## [0.23.0] - 2026-12-13

### Changed

- ⚠️ **BREAKING:** **missing or unparseable numbers and dates sort last in both directions**: on a `type: 'number'` or `'date'` column without a `compare`, empty values and values its `parseDate` can't read (`"TBA"`) now stay at the bottom of a descending sort too, rows and groups alike, instead of coming first. To place them elsewhere, set a `compare`.

### Fixed

- **Group order of a bucketed column with a `compare`**: groups made by `groupValue` (e.g. `datePartGroup('month')`) are now ordered by the column's `compare` applied to their rows' values, so they follow the same order as the rows. Before, `compare` received the bucket keys (ISO dates for date buckets), and a `compare` written for the column's own format misordered the groups.

## [0.22.0] - 2026-12-13

### Added

- **Review selected rows a search or filter hides**: `table.filter.setSelectedOnly(true)` (vanilla `setSelectedOnly`, `isSelectedOnly`, `onSelectedOnlyChange`) lists only the selected rows, for an app's "N selected" bar to call before a bulk action. Rows unticked meanwhile stay listed; a "Selected only" chip's × (named "Show all rows") lists every row again, as does any search, filter or view change and Clear all; search and filters are kept for when it ends. While it's on, `selection.rows` (and vanilla's `onSelectionChange`) includes the selected rows the filters hid, and vanilla's `getProcessedData()` returns the listed rows. Needs the state hook and `DataTableView`.
- **Warning for two tables on one URL parameter**: when a second live table syncs its view to the same `paramName` (default `view`), the console warns that they will overwrite each other.
- **Vanilla: search from outside the table**: `setSearchQuery(query)` sets the global search and keeps the rest of the view, instead of `setViewState({ ...getViewState(), searchQuery })`.
- **Row density and header style tokens**: `--dt-cell-padding` sets cell padding (default `8px 12px`), and `--dt-header-background`, `--dt-header-color`, `--dt-header-font-weight` and `--dt-header-text-transform` style the header row; each defaults to today's look.
- **Set an exact sort in one call**: `table.sort.replace(key, dir)` sorts by `key` alone in that direction, without cycling; a grouped column's direction changes in place.
- **`compareInOrder(order)`**: a ready-made `compare` for an ordinal column (`Bronze < Silver < Gold`), ranking values by their index in `order`; values missing from it rank after.
- **Showcase**: [six apps](https://vatesfr.github.io/data-table/showcase/) built with the library (ops console, French ledger, log viewer, store catalog, sports stats, user admin), each with its own data, interactions and style, and its source.
- **Style one toolbar clear button**: the Group, Sort and Filter × buttons carry `dt-btn-clear--groups`, `dt-btn-clear--sorts` and `dt-btn-clear--filters`, so CSS can target one without matching its translated label.
- **Format a group total on its own**: a column's `aggregateFormat(value, rows)` formats its group header aggregate instead of the cell's `render`/`format`, which get the group's first row as their row and so could decorate the total as that row's value.
- **Vue: render a group total with a slot**: `#aggregate-{key}`, with scope `{ value, rows }` (the whole group).

### Changed

- ⚠️ **BREAKING:** `DataTableLabels` gains required `selectedOnly` and `showAllRows` labels (the selected-only chip and its ×), so a complete custom locale must add them; partial `labels` overrides are unaffected.
- ⚠️ **BREAKING (Solid, React, Vue):** in `table.groupedData`, a group's `rows` is now the whole group on every page, and the new `pageRows` holds the part rendered on this page (`[]` when collapsed); `sampleRow` is removed. Iterate `pageRows` to render a page's rows, and read `rows[0]` instead of `sampleRow`.
- ⚠️ **BREAKING:** **date group bucketers read the column's `parseDate`**: `bucketDatePart(part)` and `datePartGroup(part, missingLabel?)` no longer take a `parseDate` argument, so a custom date format is declared once, on the column. Drop the argument: `bucketDatePart('month', parseFr)` becomes `bucketDatePart('month')`, `datePartGroup('month', parseFr, 'None')` becomes `datePartGroup('month', 'None')`. A `groupValue` now also receives the column as its third argument. A custom `groupValue` on a date column must return ISO `YYYY-MM-DD` keys, whatever the column's `parseDate`: other keys no longer sort as dates.
- ⚠️ **BREAKING (React):** a column's `render` now also draws its group totals, as in Solid and vanilla. Set `aggregateFormat` to keep a plain-text total.
- ⚠️ **BREAKING:** **a group header row is one cell**: its checkbox, arrow and label sit in a `.dt-group-label` inside a single `.dt-group-td` (as `.dt-group-check`, `.dt-group-arrow` and `.dt-group-text`), a grouped table no longer adds an empty first column to its rows, and its keyboard focus is on its `.dt-group-toggle` button instead of the row. Update CSS or queries that targeted the header's separate cells or the focused group row.
- ⚠️ **BREAKING:** `DataTableLabels` gains a required `formatCount` label, so a complete custom locale must add it; partial `labels` overrides are unaffected.
- ⚠️ **BREAKING:** `DataTableLabels` gains a required `formatDate(date, options)` label (e.g. `(d, o) => d.toLocaleDateString('fr', o)`), so a complete custom locale must add it; partial `labels` overrides are unaffected.
- **The header row is one Tab stop**: Tab reaches the first column's sort button, then the rows, instead of stopping on every sort and ▾ button (19 Tabs to the rows of a 9-column table). ←/→ move between the header's buttons, select-all included, and Home/End to the first/last.
- **A column's `width` is now a minimum**: it was only a hint, so when the columns didn't fit, a 160 px column could render ~98 px and wrap. A column now never renders narrower than its `width` (the table scrolls sideways instead) and may still grow with its content; lower a `width` that was set wider than wanted.
- **A group's checkbox and Space select the whole group**, also when it's split across pages.
- **Solid, vanilla: an empty group total shows nothing**: `render` is no longer called with a `null`/`undefined` aggregate, as in React and Vue.

### Removed

- ⚠️ **BREAKING:** **`rowKey` is gone; `getRowId` keys the rows**: the row id that matches selection, focus and `currentRow` is now also each row's DOM key, so the same identity is no longer declared twice. Migrate `rowKey="id"` (vanilla `rowKey: 'id'`) to `getRowId: (row) => row.id` on the table state or `DataTable`, and drop vanilla's `setRowKey`. Without `getRowId`, rows are keyed by position, including in Vue, which used to key by an `id` property by default.
- **UMD builds**: no adapter ships a UMD file any more. They needed a `DataTableCore` browser global that no package provides, so they never worked from a `<script>` tag. `require()` now loads a plain CommonJS build and keeps working.

### Fixed

- **The group count covers every page**: "· N groups" beside the row count counted only the current page's groups, so 4 pools paged 1 at a time read "1 group". It now counts all groups, like the row count.
- **Month names follow the table's language**: `datePartGroup`/`formatDatePart` group headers and the date filter's months were named in the browser's language, so a French table in an English browser read "May 2024". They now use the table's `formatDate` label; a column's `groupFormat` receives the labels as its second argument to do the same.
- **The header ▾ button's hover reads on a colored header**: its hover and open background was a fixed light tint, so on a dark or brand-colored `--dt-header-background` the white icon disappeared. It is now a tint of the header's own text color (slightly darker than before on the default light header).
- **The "no value" group of a bucketed column follows the table's language**: `datePartGroup`, `numericRangeGroup` and `logRangeGroup` (and their `format*` halves) named it "(none)" whatever the labels; without a `missingLabel` they now use the table's `emptyValue` label ("(aucun)" in French).
- **"All" match mode no longer empties a single-value column's filter**: with `multiMode: 'and'` (or a saved "all" mode) on a column holding one value per row, including two values showed no rows, and its chip read "A & B". Such a column now always matches any of its included values.
- **A plain column's filter checklist shows "only these values"**: an include filter on a single-value column, set by `initialViewState`, `setViewState` or `filter.setValues`, narrowed the rows while the checklist showed every value ticked. The checklist now ticks only the included values and edits that filter, so an app's own "show only" control can write `filter.setValues(key, values, true)` instead of excluding every other value; values that arrive later stay hidden. Once no value is included, the checklist is back to all ticked.
- **Counts are digit-grouped**: the row count, group counts, the pager's page numbers and the filter checklist's per-value counts now read `10,010` (in each locale's own style) instead of `10010`. A new `formatCount` label sets the checklist's format; a custom `rowCount` label formats its own numbers.
- **Dark tables get dark native controls**: under a dark theme (OS preference or `data-theme="dark"`), checkboxes, selects, scrollbars and date-input icons were drawn light; the theme now sets `color-scheme` on the table only, through a new `--dt-color-scheme` token, leaving the host page's as it is. In Solid and vanilla, a page that darkens the table with its own token overrides sets `--dt-color-scheme: dark` too.
- **Solid: `render` and `renderFilterLabel` take any JSX**: they were typed `Node`, so every JSX cell needed `as HTMLElement`; a string or fragment now type-checks too.
- **Group headers pass accessibility checks**: a group's expand/collapse is now a button named after the group, carrying its expanded state and its keyboard focus, instead of an `aria-expanded` the table row isn't allowed to have. Keyboard behavior is unchanged.
- **Clear all returns to the initial view**: with an `initialViewState` sort (or filter, group, search), Clear all now restores it instead of emptying it, no longer shows on first load, and leaves no `?view=e30` in the URL. Removing an initial sort by hand now survives a reload.
- **Focus and current row survive a data refresh with `getRowId`**: after a refetch the focused row keeps keyboard focus (in Solid and vanilla it dropped on every update) and the tab stop, and `currentRow` still marks a row passed from before the refresh.
- **Shift-click range selection survives a data refresh with `getRowId`**: after a refetch, shift-clicking a row selected only that row; it now selects the range from the last plain click.
- **Date groups sort chronologically with a custom `parseDate`**: month or year groups of a column with a non-ISO date format (e.g. `DD/MM/YYYY`) were left unordered when sorted by that column.
- **Group header details pass contrast checks on any theme**: a group's column name, row count and "continued" note use the `--color-text-secondary` token instead of a faded text color, whose contrast depended on the theme's background.
- **A group header stays in view on a sideways-scrolled table**: on a narrow screen, its checkbox, arrow and label stick to the left edge like a pinned column, and a long label wraps within the visible width instead of running off it.
- **A group split across pages shows its whole total and row count**: its aggregates and "n rows" no longer cover only the current page's rows, so expanding a group doesn't change its numbers.
- **Date range filters keep rows dated on a bound in every time zone**: a min or max date now covers that whole local day, so "Released ≤ today" no longer drops today's rows west of UTC (nor min east of UTC). The range inputs and slider show the right day east of UTC, a `YYYY-MM-DD` value sits on its own day in the date filter tree, and a month group reads its own month west of UTC. A custom `parseDate` should return local time to match. (#46)

## [0.21.0] - 2026-10-31

### Added

- **Screen readers hear the results**: after a search, a filter or a page change, a polite status region announces the row count and page, or that no row matches.

### Changed

- ⚠️ **BREAKING (Vue):** `onRowClick` is now a prop of `<DataTable>` and `<DataTableView>` instead of a `rowClick` emit. `@row-click` keeps working; a test reading `wrapper.emitted('rowClick')` no longer sees calls: pass `onRowClick: vi.fn()` instead.
- ⚠️ **BREAKING (Solid, React, Vue):** `table.filter.clearColumn(key)` without a kind now clears the column's include, exclude and range filters at once; it cleared only the include set. Pass `'include'` to keep the old behavior.
- ⚠️ **BREAKING (Solid, React, Vue):** `table.filter.valueMap` is removed, with no replacement: the filter pane computes its column's values itself, only while open.
- **Sorting covers every row**: a sort or data change now sorts all rows, not just the filtered ones, so a column's `value`, `parseDate` or `compare` also runs on rows the filters drop, and a sort click under a narrow filter is slower (~16 ms → ~140–185 ms on 200,000 rows). In exchange, changing a filter or the search no longer re-sorts.
- **Faster search, filters, sorting and grouping**, on 200,000 rows: a search keystroke ~190 → ~120 ms (the first, which indexes the rows, stays ~300 ms); a sort click without a filter ~20–30% faster; a filter click while searching no longer re-runs the search; picking a group-by column in Solid and vanilla ~470 → ~370 ms.
- **Filter value rows show a hover background**, like the column rows in the left pane.
- **Smaller Solid package** (Solid, vanilla): `@vates/data-table-solid` no longer bundles its own copy of `solid-js/web` and uses the app's, ~2 KB gzip lighter; vanilla is ~0.2 KB lighter.
- **The Filter panel's shown column stands out**: on desktop, its row in the left pane is tinted with the theme's info colors instead of the hover gray, so it no longer looks like a hovered row.

### Fixed

- **Header menus open on a half-hidden column**: opening a column's menu when its ▾ button was partly scrolled out of the table closed the menu at once, as the table scrolled the button into view; it now closes only when a scroll actually moves the button.
- **Empty number and date cells stay empty**: `null`, `undefined` and `''` were read inconsistently, `null` and `''` as 0 (a date `null` as 1970) and `undefined` as missing. They now all count as missing: a range filter with any bound set excludes them, they sort together after every value (before, when descending), and they no longer stretch the range slider down to 0 or 1970. `numericRangeGroup` and `logRangeGroup` put `''` in the "no value" group instead of the 0 bucket.
- **Dropdowns fit a short viewport**: opened near the bottom of a window too short for it on either side, a dropdown flipped up past the top edge, hiding its search box; it now opens on the side with more room, capped to that room, and scrolls.
- **Aggregates ignore empty cells**: `avg`/`min`/`max` counted a `null`, `undefined` or `''` cell as 0 (10, empty, 20 averaged 10 instead of 15), and `min`/`max` threw "Maximum call stack size exceeded" on a group of ~200,000 rows.
- **Keyboard edge cases**, now consistent across adapters:
  - In a non-selectable table (only `onRowClick` set), Shift+↑/↓/Home/End move focus without selecting rows (Solid, vanilla).
  - A key with nowhere to go is no longer swallowed, so the page can scroll: ↑/↓/Home/End on rows (Solid, vanilla), Ctrl/Cmd+Home/End (React, Vue), Alt+↑/↓ on the first or last active sort.
  - Shift+Home/End (Solid, vanilla) or Shift+Ctrl/Cmd+Home/End (React, Vue) on the row already at that end no longer toggles its selection.
  - Shift+↓/↑ from a group header selects the row it lands on (Solid, vanilla).
  - In the Filter value list, Alt+↑/↓/Home/End (Solid, vanilla) and Alt+←/→ (Solid, Vue, vanilla) are left to the browser, and Vue's ↑/↓ skip the "Others" row.
- **Columns search keeps definition order** (Vue): matching hidden columns were listed alphabetically; they now keep the table's column order, as in Solid, React and vanilla.
- **Dropdowns stay on screen when they resize**: an open dropdown whose size changed without a DOM change (a stylesheet, an animated `min-width`) kept its old position and could end past the right edge on a phone; it now re-clamps on every resize.
- **Clicking an open submenu keeps it open**: the header menu's "Filter ▸" and the category submenus open on hover, so the click that usually follows closed them again; a click now only opens.
- **One open dropdown at a time** (React, Vue): opening a toolbar dropdown from the keyboard while another was still open (focus had left it with Tab) left both open, overlapping; the first now closes, as in Solid and vanilla.
- **→ from a Filter column lands on the value search** (React, Vue): it focused the "Select all" checkbox, where ↓/↑ did nothing and Space toggled every value; it now matches Solid and vanilla.
- **Removing a chip keeps your place**: its × moves focus to the next chip, else the previous one, else the search box, instead of dropping it to the page.
- **No storage writes on unrelated renders** (React): `usePersistedView`/`useUrlView` wrote `localStorage` and the URL on every render, e.g. each focus move or selection click; they now write only when the view changes.
- **No lag on data updates** (Solid, React, vanilla): changing `data` no longer rebuilds every filterable column's checklist values while no filter pane is open; with 1,200 rows and 16 string columns held in a Solid store, that was ~140 ms per update.

## [0.20.0] - 2026-10-23

### Added

- **`rowClass`**: `(row) => string | undefined` adds an app's own classes to each data row, e.g. to dim an expired row without matching cell content (which broke once that column was hidden); vanilla adds `setRowClass`.
- **Row focus ring**: a row or group header moved to with the keyboard shows an inset outline, drawn over pinned cells too; a mouse click draws none.
- **`--dt-stripe-background`**: the odd-row stripe colour, layered over pinned cells' background too, so `transparent` turns striping off everywhere in one setting.

### Changed

- ⚠️ **BREAKING:** number columns right-align by default: `type: 'number'` defaults to `align: 'end'`. Set `align: 'start'` to keep one left-aligned (e.g. a number column whose cells render text).

### Fixed

- **Centred Filter panel on a phone**: the narrow Filter panel (and a wide header menu) sits with equal side gutters instead of 30 px left and 8 px right on a 390 px screen.
- **No empty toolbar**: a table with no toolbar control to show (no sortable, filterable or groupable column, one column, `showSearch: false`) renders no toolbar strip instead of an empty one with a lone divider; the divider only shows between controls on both sides.
- **The Filter pane names its column**: on open, the shown column's category is expanded and the column search cleared, so a visible row always says which column the pane filters; with nothing picked, a column with an active filter is shown first.

## [0.19.0] - 2026-10-23

### Added

- **`data-col-key` on every column cell**: body and aggregate cells, and React's and Vue's header cells, carry their column's key, a stable hook for app CSS (#45).
- **Pinned column**: `pinned: true` on a column keeps it at the table's left edge while the table scrolls sideways, e.g. a name column on a phone; its background follows the row's state and `--dt-pinned-background` (#45).

### Changed

- **Header ▾ button easier to spot**: it shows a 14 px SVG chevron, drawn like the filtered funnel, instead of a `▾` character a few pixels wide.

### Fixed

- **A wrongly typed view field no longer crashes the table**: a hand-edited or stale `?view=` link, a stored view, or a `setViewState`/`initialViewState` value of the wrong type (e.g. `filters: { name: 5 }`) is ignored instead of throwing on mount; the view's other fields still apply (#44).

## [0.18.0] - 2026-10-19

### Added

- **"No matching columns"**: a Columns, Group, Sort or Filter column search that matches nothing says so instead of leaving the list blank. New `noMatchingColumns` label in every locale.
- **Column alignment**: `align: 'end'` on a column right-aligns its header, cells and aggregate cells, so a number column's digits line up. The demos right-align their number columns.
- **Font tokens**: font sizes and weights go through `--font-size-2xs`…`--font-size-xl` and `--font-weight-normal`…`--font-weight-bold`, defaulting to today's values, so an app can bring the table onto its own type scale. See the README's Theming section.

### Changed

- ⚠️ **BREAKING:** `removeSort` and `removeGroup` labels are functions of the column label ("Remove sort: Salary"), so a screen reader can tell each chip's and dropdown row's × apart. New `groupedBy` names a group chip ("Grouped by Department"); new `ungroupColumn` holds the header menu's "Remove group" text.
- **Separate group and sort chips**: a column both grouped and sorted shows a `⊞ Department ×` group chip and a `↑ Department ×` sort chip, instead of one chip with two identical × removing different things.
- ⚠️ **BREAKING:** the `openGroupDropdown` label is removed, along with the merged chip's ⊞ button it named.
- **One dropdown panel class**: every Columns, Sort, Group and Filter panel carries `dt-dd`, so app CSS can target it in any adapter; Vue's panel loses its `dropdown__menu` class. Solid's panels take the 220 px minimum width and 4 px top and bottom padding React and Vue already had, so their search box no longer touches the panel's top border.
- ⚠️ **BREAKING (Vue):** class names take Solid's `dt-` prefix instead of `dt__` (`dt__td` → `dt-td`, `dt__tr--current` → `dt-tr--current`, …), so app CSS targets the same classes in every adapter. Renamed to Solid's names: `toolbar-btn`/`--active`/`--grouped` → `dt-btn`/`dt-btn--active`/`dt-btn--grouped`, `dropdown` → `dt-dd-wrap`, `dt__tr--stripe` → `dt-tr--odd`, `dt__dd-item--clickable` → `dt-dd-item--click`, `dt__th-sort-icon`/`--sorted` → `dt-sort-icon`/`dt-sort-icon--active`, `dt__chip--info`/`--danger` → `dt-chip--filter`/`dt-chip--exclude`, `dt__chip-remove` → `dt-chip-x`, `dt__group-key-label` → `dt-group-colname`, `dt__rows-per-page-label` → `dt-rows-per-page`, `dt__th-menu-back` → `dt-filter-back`, `dt__th--drag-over` → `dt-dd-item--drag-over`. Dropped: `dt__dd-item--dragging`, `dt__th--dragging`, `dt__th--cb`, `dt__th-menu-label`, `dt__th-menu-arrow`, `dt__dd-category-label`, `dt__filter-col-label`, `dt__filter-select-all`, `dt__range`, `dt__range-inputs`, `dt__range-input--date`.
- **One stylesheet for Vue and Solid** (Vue): the Vue table is styled by the same injected stylesheet as Solid and vanilla instead of its own scoped styles, so the two look alike: toolbar buttons are 2 px shorter and no longer tinted while their dropdown is merely open, "Clear all" takes the toolbar button look, header sort arrows are larger, and filter values no longer tint on hover. The stylesheet is injected at runtime: under a Content Security Policy it needs `style-src-elem 'unsafe-inline'`, and a server-rendered page shows the table unstyled until hydration.
- **React renders the documented `dt-` classes** (React): every element of the table carries the same `dt-…` classes as Solid and vanilla, styled by one shared stylesheet injected into `<head>` (`<style data-dt-styles>`) instead of inline styles, so app CSS can target them. Under a Content Security Policy, the injected tag needs `style-src-elem 'unsafe-inline'`, and a server-rendered page shows the table unstyled until hydration. Small visual changes, matching Solid: toolbar buttons are 2 px shorter and "Clear all" uses the regular button look; the Columns button no longer stays highlighted while open; dragged dropdown rows are no longer dimmed; a Group dropdown row shows its drag handle before its position number; dropdown hover highlights and category flyouts have Solid's spacing; header sort arrows are Solid's size and show on keyboard focus only, not mouse focus; a dragged header is no longer dimmed and its drop target shows a line along its top; checkboxes keep the browser's default margin; Filter date-tree rows are 4 px shorter and checklist rows keep the default cursor.
- **A pager only when it helps**: the page buttons and "Page 1 of 1" hide when every row fits on one page, and the whole pager hides when even the smallest rows-per-page choice would fit them all (#41). The table's starting page size stays among the choices.

### Fixed

- **Vue styles without a broken import** (Vue): the documented `@vates/data-table-vue/style.css` import pointed at a file the build never emitted. The table now injects its own styles, and the `./style.css` export is gone; drop the import.
- **Clickable rows in a bare `DataTableView`** (Vue): a `<DataTableView>` given `@row-click` directly shows its rows as clickable (pointer cursor, hover) and lets Enter click them, as `<DataTable>` already did.
- **Toolbar button edges** (React): the Columns, Group, Sort and Filter buttons no longer show a dark, thick right edge.
- **The phone Filter pane names its column**: its back button reads "‹ Columns · Tenure (yrs)" instead of "‹ Columns", so the pane says which column it filters.
- **No empty section headings in the Columns search**: searching the Columns dropdown hides the "Visible columns" or "Available columns" heading when none of its columns match.
- **Open-ended range chips**: a range filter with only a minimum or a maximum reads `Played (h): ≥ 5.0` or `≤ 20.0` instead of the cut-off-looking `5.0–`.
- **No unasked keyboard on a phone**: on a touch screen, opening the Columns, Sort, Group or Filter dropdown focuses its first row instead of its search box, so the on-screen keyboard only appears when you tap the search box.
- **Filter dropdown column list**: the column list no longer scrolls sideways or clips its search box. It widens to fit column names, up to 240 px.
- **No page freeze from an animated dropdown**: a Columns, Sort, Group or Filter dropdown whose `transform` has a CSS transition (a reduced-motion reset is enough) no longer freezes the page when its content changes while it's open near the viewport's edge (#43).
- **A selected row stays tinted on hover** (Solid, vanilla): hovering a selected clickable row keeps its selected background instead of the hover one, as in React and Vue.
- **Selection checkboxes are easier to hit**: clicking or tapping anywhere in a row's, group header's or the select-all checkbox's cell now toggles it, Shift+click range selection included, instead of only the 13 px box.

## [0.17.0] - 2026-10-07

### Added

- **Range filter presets**: `rangePresets` on a number column (`{ label, min?, max? }[]`, e.g. `{ label: 'never played', max: 0 }`) adds buttons above its range filter. Picking one sets the range, and the filter chip shows the preset's label ("Played (h): never played") instead of the bounds. Fixes #30.
- **Current row**: `currentRow` on `DataTableView`/`DataTable` (vanilla: the option plus `setCurrentRow(row)`) marks a row, e.g. the one open in a side panel, with `aria-current="true"` and a `dt-tr--current` class (Vue: `dt__tr--current`), so it can be exposed and styled through sorting, paging and data updates. Fixes #40.

### Changed

- **Excluding a value from a multi-value filter**: each value in a multi-value column's checklist now has a ≠ button that excludes it, and its checkbox only includes. This replaces the hidden "click again to exclude" cycle. An excluded value is struck through in the exclusion colour, like its chip, instead of showing a "partly selected" checkbox. ←/→ move between a checkbox and its ≠ button. Fixes #34.
- **Range filter inputs**: a number range's inputs stay empty until a bound is set, showing the column's bounds through its `format` as placeholders ("$0" – "$180,000") instead of raw prefilled numbers. The inputs and slider thumbs are named after the column ("Salary Min", "Salary Max") instead of a bare "Min"/"Max".
- ⚠️ **BREAKING:** the `filterValueTitle` and `filterExcludedTitle` labels are removed; the new `excludeValue(value)` label names the ≠ button. `table.filter.cycleValue` is unchanged.

### Fixed

- **Toolbar end slot on a phone**: on screens up to 479 px wide, `toolbarEnd` (Vue: `#toolbar-end`) ends the toolbar's first line, after Columns/Group/Sort, instead of wrapping onto a line of its own after the search box. Fixes #39.
- **Dropdowns stay on screen while open**: a panel whose trigger moves while it's open — checking a filter value adds a count to the Filter button — is clamped to the viewport again, instead of keeping the offset measured at open and sliding past the right edge on a phone.
- **Types for the `/theme` sub-path**: `@vates/data-table-{react,vue,solid,vanilla}/theme` now ships the `dist/theme.d.ts` its `exports` point at, so TypeScript no longer reports the import as untyped.

## [0.16.0] - 2026-10-04

### Added

- **Remove group from the column menu**: a grouped column that stays visible (`keepVisibleWhenGrouped`) offers "Remove group" in its ▾ menu where "Group by this column" was.
- **Toolbar end slot**: `toolbarEnd` (`JSXElement`/`ReactNode`) on `DataTableViewProps`/`DataTableProps`, Vue's `#toolbar-end` slot, and vanilla's `toolbarEnd` option + `setToolbarEnd(node)` render consumer controls (e.g. "Share view"/"Reset view") at the right end of the toolbar's action row, in a `.dt-toolbar-end` (Vue: `.dt__toolbar-end`) wrapper — instead of a separate row above the table, or DOM appended into the toolbar's internal markup.
- **Clear filter from the column menu**: a filtered column's ▾ menu offers "Clear filter" right after Filter, dropping that column's filter in one step.

### Changed

- **Filter values as the column shows them**: checklist values, filter chips and range bounds go through the column's `format` ("Salary: $60,000–$100,000" instead of "60000–100000").
- ⚠️ **BREAKING:** `ColumnDef.format`'s `row` argument is now optional (`format(value, row?)`): filter displays call it without a row, so a `format` reading `row` must handle it being absent.
- **Header sort arrows**: an unsorted column's muted ↕ now appears only on hover or keyboard focus, and never on a column that can't be sorted; sorted columns keep ↑/↓.

### Fixed

- **Filter chip opens its column**: clicking a filter chip shows its column's values and focuses it in the Filter dropdown even when the column search or a collapsed category hid it — the search is cleared and the category expanded — instead of leaving another column's pane showing (Solid) or focus lost on a hidden button (React, Vue).
- **Secondary text contrast**: `--color-text-secondary` is darker in light mode (`#666561`, was `#6b6a66`) and lighter in dark mode (`#a6a5a1`, was `#9b9a96`), so header labels meet WCAG AA's 4.5:1 on the header background in both, instead of 4.45:1 and 4.17:1.
- **Rows-per-page name**: the rows-per-page `<select>` is labelled by its visible "Rows per page:" text, instead of a screen reader announcing only "combo box, 10".
- **Solid** (and vanilla): `<DataTable columns={[...cols, extra]}>` written inline no longer overflows the stack ("Maximum call stack size exceeded").
- **Column menu Filter on a phone**: below 480 px, Filter replaces the ▾ menu's items with the filter pane under a "‹ Genres" back row, within the screen width, instead of a flyout running past the right edge and covering the menu; it no longer raises the on-screen keyboard on open.
- **Column menu accessibility**: the ▾ menu is now a dialog named after its column ("Genres options") with its Filter controls in a group named "Filter", instead of a nameless menu wrapping controls a menu can't contain; Tab moves through all of it (it skipped Hide column) and closes it once focus leaves.
- **All-mode filter chip**: a checklist filter matching all of its values joins them with " & " ("Genres: Action & RPG"), so its chip no longer reads the same as Any mode's "Genres: Action, RPG".
- **Row checkbox name**: taken from the first column with text, so a leading picture or icon column no longer leaves every row named "Select row ".
- **Header ▾ button size**: it keeps its 24 × 24 px target in a column whose label wraps, instead of shrinking to a few pixels.

## [0.15.0] - 2026-10-04

### Added

- **Accessible checkbox names**: the select-all, group and row checkboxes are now named "Select all", "Select group Engineering" and "Select row Alice Martin" (the row's first visible cell), instead of a bare "checkbox". New labels `selectGroup(group)`/`selectRow(row)` in all 5 locales.
- **Sorted headers expose `aria-sort`**: each sorted column header reports "ascending" or "descending" to screen readers, instead of the direction living only in the ↑/↓ glyph.
- **Named, larger pagination buttons**: «, ‹, › and » are named "First page", "Previous page", "Next page" and "Last page" for screen readers, and grow from 23 to 25 px tall to meet the 24 px minimum touch target. New labels `firstPage`/`previousPage`/`nextPage`/`lastPage` in all 5 locales.
- **Empty table message**: a search or filter matching nothing now shows "No matching rows" in the table body with a "Clear search and filters" button (sorts and groups are kept; focus moves to the search box); a table with no data says "No rows". New labels `noRows`/`noMatchingRows`/`clearSearchAndFilters` in all 5 locales.
- **Header menu**: each header's label is now a button (Enter sorts, Shift+Enter adds a sort), and a ▾ button at the header's end opens a menu to filter that column from a flyout, group by it, or hide it. A filtered column's ▾ becomes a blue funnel, named "…, filtered" for screen readers. New labels `groupByColumn`/`columnMenu(column, filtered)` in all 5 locales.
- **Demos**: a Delete button in the Row selection section's "N selected" bar removes the selected rows, to exercise the table when its data changes.

### Changed

- ⚠️ **BREAKING:** `DataTableLabels` gains required labels — `selectGroup`, `selectRow`, `firstPage`, `previousPage`, `nextPage`, `lastPage`, `noRows`, `noMatchingRows`, `clearSearchAndFilters`, `groupByColumn`, `columnMenu` — so a complete custom locale must add them; partial `labels` overrides are unaffected.
- **Filter chips**: narrowing a single-value column to a few values now reads as those values ("Department: Engineering") instead of a red list of everything hidden ("Department: ≠ Design, HR, Product, +1 more").
- **Filter dropdown**: a column's value search and value order now reset when switching to another column, since that pane is now shared with the header menu's Filter flyout.
- **React**: `table.focus.consumeDomFocus` now keeps a stable identity across renders, so `DataTableView`'s scroll/focus effect lists it as a dependency (clears a `react-hooks/exhaustive-deps` lint warning).

### Fixed

- **Chip touch targets**: an active-bar chip's × and ⊞ grow from 20×23 to at least 24×24 px.
- **Escape in the filter checklist** (Solid, Vue, vanilla): clearing the value search with Escape while on the "Others" row now keeps focus on the search box; focus used to drop to the page, leaving the menu or dropdown stuck open.
- **React filter checklist**: the "Others" checkbox now follows its state when clicked (it used to stay checked while the filter applied), and React no longer logs console warnings for it or for the header menu's ▾ button.
- **Filter dropdown on phones**: below 480 px it shows the column list, then the chosen column's values with a "‹ Columns" way back, instead of a two-pane panel running off the screen. Opening any dropdown near the screen's edge no longer scrolls the page sideways (Solid, vanilla), and dropdowns and menus now account for a desktop scrollbar when keeping themselves on screen.
- **Vue filter checklist**: hiding a value of a single-value column (or toggling "Others") now unchecks its checkbox; it used to stay checked while the filter applied.
- **Category submenus on narrow screens**: a submenu that fits on neither side of its row now stays on screen, overlapping the row, instead of opening past the left edge.
- **Focus after clearing**: "Clear all" and (Solid, vanilla) the search box's × no longer drop keyboard focus to the page once they disappear; it moves to the search box, or the first toolbar button when search is hidden.

## [0.14.0] - 2026-09-14

### Added

- **External row focus API** (core, Solid, React, Vue, vanilla): a new `focus` namespace on `TableState` (`target`/`row`/`setTarget`/`moveTo`) lifts the roving-tabindex "current row" out of each adapter's render layer so external code — e.g. a lightbox with its own prev/next navigation — can read and drive it without reaching into internal DOM classes/attributes. `moveTo(row)` force-expands any collapsed group the row belongs to, jumps to its page, and sets it as the focus target, without stealing real DOM focus. Vanilla exposes this as a flat `focusRow(row)` method. Built on new core primitive `resolveFocusTarget` (#24).
- **Vue**: ported the checked-by-default, exclude-only checklist model for non-multi-value filter columns (`filter.setExcludeValues`/`toggleExcludeAll`, the "Others" row, model-aware tooltips), completing the port to all four adapters (Solid/vanilla/React already had it).
- Toolbar: the Sort button now auto-hides when every column has `sortable: false`, matching Group/Filter's existing "nothing to act on" convention.
- **`showSearch?: boolean`** (default `true`) on `DataTableViewProps`/`DataTableProps` (React/Vue/Solid) and `DataTableOptions`/`setShowSearch` (vanilla) — opts out of the toolbar search box, e.g. when a page already has its own search elsewhere (#25).

### Fixed

- **Solid, React, Vue**: `CategorySubmenu` (the Columns/Sort/Group dropdowns' category flyout) no longer portals to `document.body`/root. The portal prevented container-scoped theme CSS custom properties from reaching the submenu, so it silently fell back to default colors; `position: fixed` alone already avoids the clipping the portal was added for, since a fixed element's containing block is the viewport regardless of a scrolling ancestor (#23).

### Docs

- React/Vue: documented `filter.setValues`/`toggleAll`/`exclude`/`clearExcludeValues` in the `TableState` destructuring example (#26).

## [0.13.0] - 2026-08-28

### Added

- **Column categories** (core, Solid, React, Vue): opt-in `ColumnDefBase.category?: string` groups columns for discoverability in the Columns/Sort/Group/Filter dropdowns' column lists instead of one long flat run of rows. `groupColumnsByCategory`/`columnMatchesSearch`/`categorizedAlphabetizedByLabel` (core) are the shared building blocks. Sort/Group render a category as a hover-intent flyout submenu (`CategorySubmenu`, portaled to `document.body`/root to escape the panel's own scroll clipping); the Filter dropdown's left pane instead renders a category as an inline collapsible section (submenus aren't an option there — `ArrowRight` is already taken for left-pane→detail-pane crossing), collapsed by default except a category holding an active filter at the moment the dropdown opens. Each dropdown's search box now also matches a column's category name, not just its own label. See [docs/columns.md](docs/columns.md#column-categories) for full detail.
- **Columns dropdown redesign** (Solid, React, Vue): replaces the single flat all-columns-with-a-checkbox list with a "Visible columns" section (every shown column, draggable/Alt+↑↓-reorderable) above an "Available columns" section (hidden columns, click to show; a categorized one collapses into a `CategorySubmenu`). New core helper `moveVisibleColumnBy` (Alt+↑/↓ within Visible skips over hidden columns, unlike the plain `moveColumnBy`). New locale key `availableColumnsSection` (all 5 languages); `columnsSection`'s text changed from "Display" to "Visible columns".
- **Delete/Backspace-to-remove + hover/focus background on active rows** (Solid, React, Vue): a focused/hovered Sort active-sort/"Group order" row, Group active row, or Columns Visible row now gets a background tint (not just the native focus outline), and Delete/Backspace removes/hides it — the keyboard equivalent of clicking that row's own `×` — matching the Filter dropdown's pre-existing equivalents.
- Vanilla: `getProcessedData()` on `DataTableInstance` — the current search+filter+sort row order (pre-grouping/pagination), mirroring React/Vue/Solid's `TableState.processedData`, so a consumer no longer has to reach into `@vates/data-table-core/internal` directly (#22).
- Vanilla: `clearAll()` on `DataTableInstance` — resets search/filters/sort/group/page to true empty defaults, distinct from `setViewState({})` (which restores `initialViewState`'s own defaults).

### Fixed

- Solid/React/Vue: a dropdown's non-draggable "Group order" row no longer shows the same hover highlight as a draggable row (it cancels just the hover cue, keeping the focus one, since the row is still clickable).
- Solid/Vue: the Filter dropdown's Escape-clear-search-term shortcut could clear the wrong column's value search — it checked only whether the currently _selected_ column had a non-empty search term, not whether focus was actually inside the detail pane. Scoped to focus location. (React's equivalent handler is bound directly to that exact input, so it was never affected.)

## [0.12.0] - 2026-08-28

### Changed

- ⚠️ **BREAKING (all four adapters):** `defaultVisibleColumns`/`defaultPageSize` construction options replaced by a single `initialViewState?: TableViewState` option, covering every view concern (visible columns, column order, sort, filters, grouping, page/pageSize, search) uniformly. `resetView`/`setViewState({})` now restore this value instead of clearing to empty — closing a gap where a construction-time sort/filter/group default had no equivalent option and was silently lost on every reset (#20). Grouping a column via `initialViewState.groupBy` with no matching `sorts` entry auto-inserts one (mirroring what interactive `group.toggle` already does), unless `view.groupBy` is passed explicitly to `setViewState` (which respects that view's own `sorts`, or lack of one, as given). `getViewState()`'s own default-omission check now compares every field against what a reset would actually restore, instead of an independent "is this field non-empty" rule — this also fixes a latent bug where `visibleCols` was compared against every column rather than the real construction default.

## [0.11.0] - 2026-08-21

### Added

- Grouping a column now auto-inserts a matching sort entry for it (ascending by default), so groups have a defined order right away instead of an arbitrary one (#17). The entry is an ordinary, user-removable/reversible sort — not tracked state — positioned after any earlier grouped columns' entries and before everything else, so multi-level nesting priority matches `groupBy`'s own order. Ungrouping does _not_ remove it (a deliberate scope cut); reordering an active group re-syncs its sort priority to match. `insertGroupSort`/`reorderGroupSorts` (core, internal — wired automatically by each adapter's `group.toggle`/`group.move`/`group.moveBy` actions, same as `toggleGroupBy`) are the two new primitives behind this.
- The Sort dropdown's active list now splits into a "Group order" section (entries matching a grouped column, in `groupBy`'s own order, not draggable — nesting there is never governed by drag position) above the pre-existing "Active sorts" section (now only non-group, tie-break entries, still fully draggable). Two new labels, `groupOrderSection`/`groupOrderHint`, added to `DataTableLabels` and all five built-in locales.
- The active bar merges a grouped-and-sorted column's sort chip and group chip into one pill (`[icon+label, toggles direction] [× removes sort] [⊞ opens Group dropdown] [× removes group]`) instead of showing two identically-labeled chips for the same column.
- `bucketLogRange(options?)`/`formatLogRange(options?, unit?, missingLabel?)` (core, re-exported from every adapter) — a ready-made `groupValue`/`groupFormat` pair for bucketing a `type: 'number'` column on a logarithmic scale, for a right-skewed column spanning several orders of magnitude (review counts, hours played, file sizes) where any single linear `bucketNumericRange` step is either too coarse for the long tail or too fine for the low end. `LogRangeOptions` (`{ base?, divisions?, min? }`) generalizes to a plain order-of-magnitude scale (`base: 10`, default `divisions: [1]`), octaves/binary doublings (`base: 2`), a half-decade "1-3-10" grid (`divisions: [1, 3]`), or any other per-`base`-cycle split (#18)
- `numericRangeGroup(step, unit?, missingLabel?)`/`datePartGroup(part, parseDate?, missingLabel?)`/`logRangeGroup(options?, unit?, missingLabel?)` (core, re-exported from every adapter) — each bundles a bucketer with its matching formatter into one `{ groupValue, groupFormat }` pair from a single set of arguments, spreadable directly into a column def (`{ key: 'hoursPlayed', ...logRangeGroup({ divisions: [1, 3] }) }`), removing the config-divergence risk of passing the same `step`/`unit`/`part`/`options` to both halves separately (#18)

### Changed

- The toolbar's **Group** button now sits before **Sort** (was after) — grouping is the structural, primary concern and tie-break sorting is secondary, matching the Sort dropdown's/active bar's own group-before-sort ordering above.

### Fixed

- `groupData` (core) now accumulates into a `Map` instead of a plain object — a plain `Record`'s own keys silently enumerate any canonical non-negative integer string (a `numericRangeGroup` bucket key, or a raw integer groupBy value) in ascending numeric order regardless of insertion order, which made an unsorted numeric-bucketed group column look permanently pre-sorted for a reason unrelated to `sorts`/`groupBy` (#17).
- `sortWithinGroups` (core) now derives multi-level group nesting order from `groupBy`'s own order instead of the relative order group-matching entries happened to have within `sorts` — previously, reordering two grouped columns' sort entries via the Sort dropdown could nest groups in an order that visually contradicted what the Group dropdown displayed (#17).
- `replaceSort` (core) no longer duplicates a grouped column's own sort entry when that column is clicked via its header (reachable only through `keepVisibleWhenGrouped`, which keeps a grouped column's header clickable) — it now cycles that entry's direction in place instead (#17).
- `bucketNumericRange`/`bucketDatePart` now return `null` for a missing (`null`/`undefined`) value instead of silently coercing it — `bucketNumericRange` previously read `Number(null) === 0`, merging "no value" into the same group as a real, confirmed `0`; `bucketDatePart` previously read `String(null) === "null"`, surfacing the literal text `"null"` as a group header. `bucketNumericRange` also now returns `null` (rather than `NaN`) for a non-numeric value, since `NaN` previously flowed through to a group key that stringified to the literal visible text `"NaN"`. `formatNumericRange`/`formatDatePart` each gained a 3rd `missingLabel = '(none)'` parameter rendered for that group (#18)
- Solid/Vue: the merged group+sort active-bar pill rendered as two visually disconnected chips instead of one seamless pill — the sort-remove ×'s border-square-off relied on a `:first-of-type` selector that never matched, since `:first-of-type` counts by tag name and the pill's chip-body segment is itself a `<button>` and its actual first child. Replaced with an adjacent-sibling selector that targets the sort-remove × unambiguously. React was unaffected, since it applies the equivalent override as an inline style on that element directly rather than through a CSS selector.

## [0.10.0] - 2026-08-21

### Added

- **New package: `@vates/data-table-solid`** — the Solid.js implementation (`createTableState`/`DataTableView` and all toolbar/dropdown components) that used to live entirely inside `@vates/data-table-vanilla` is now its own standalone adapter package, for projects already using Solid. `solid-js` is a `peerDependency` there (never bundled), so it shares the consuming app's own Solid instance instead of a second, non-interoperable copy — Solid's reactivity tracking is module-scoped, so two separate bundled copies of `solid-js` wouldn't just cost bytes, a signal from one copy is invisible to a computation running in the other. `@vates/data-table-vanilla`'s public API (`createDataTable(container, options)`) is unchanged; it's now a thin wrapper around `@vates/data-table-solid`, still bundling both `solid-js` and `@vates/data-table-solid` internally so non-Solid consumers never install either. Comes with its own demo app (`demo/solid`).
- `@vates/data-table-solid`: a `<DataTable>` convenience component, matching React's/Vue's own — builds a `createTableState` internally and renders `DataTableView`, for the common case that doesn't need view persistence or an imperative selection API.
- `@vates/data-table-solid`: `createTableState`'s `data`/`columns` parameters now also accept a Solid `Accessor` (mirroring Vue's `useTableState`, which already accepts `MaybeRefOrGetter`) — tracked reactively for the table's whole lifetime, with no `createEffect` to write by hand. `<DataTable>` is built on this.
- `@vates/data-table-solid`: `usePersistedView`/`useUrlView`/`resetView`/`usePersistence` — the view-persistence helpers React/Vue/vanilla already had, promoted from a hand-rolled equivalent that used to live only in the demo.
- All adapters: `getRowId?: (row: TRow) => string | number` construction option — an opt-in escape hatch for row selection, which normally tracks rows by object identity (a `Set<TRow>`). With `getRowId` set, selection matches and survives by id instead, so a refetch/re-map of `data` that produces new-but-equivalent row objects no longer silently drops the current selection. Purely additive; behavior is unchanged for anyone who doesn't set it. Known limitation: shift-click range selection still matches its anchor/target by reference, so a data refresh between a plain click and a later shift-click can fall back to selecting just the target.
- React/Vue/vanilla: `usePersistence`/`persistView` — a combined persistence helper wiring `localStorage` + URL sync from one `{ storageKey?, paramName? }` object instead of passing the same values separately to the storage/URL/reset helpers (previously a typo'd or forgotten key at one of those call sites was a silent bug).
- Vue: `<DataTable>` gained `v-model:page` and `v-model:search-query`, syncing `table.pagination.page`/`table.search.query` two-way — Vue was the one adapter with no `v-model` anywhere despite it being the idiomatic pattern for this. No `v-model:selection`: `selectionChange`/`onSelectionChange` already covers observing it, and "set it from outside" is an awkward fit for a `Set<TRow>`-by-object-identity model.
- Vanilla: `onSelectionChange(cb): () => void` subscribe/unsubscribe API on `DataTableInstance`, mirroring `onViewChange` — a listener can now be attached after construction, not just passed to the constructor.
- Vanilla: `setRowKey`/`setSelectable`/`setOnRowClick`/`setLabels`/`setDefaultGroupsCollapsed`/`setGetRowId` post-construction setters on `DataTableInstance` — all six of these options used to be frozen at construction time.
- Solid/vanilla: `ColumnDef.renderFilterLabel?: (value: string) => Node` — the Filter dropdown checklist can now render a custom node (e.g. a colored badge) per value, matching React's `renderFilterLabel`/Vue's `#filter-{key}` slot.
- Core: `countActiveSorts`/`countActiveGroups`, alongside the existing `countActiveFilters`, for a toolbar/active-bar badge count that reads the same way for all three concerns.

### Changed

- ⚠️ **BREAKING (React, Vue, Solid):** `useTableState`/`createTableState`'s returned `TableState` is now namespaced by concern instead of one flat ~45-field object — `table.columns`, `table.sort`, `table.filter`, `table.group`, `table.selection`, `table.pagination`, `table.search`, each holding that area's own state/actions with the redundant prefix dropped (e.g. `toggleSort` → `sort.toggle`, `moveGroupBy` → `group.moveBy`). `processedData`/`pagedData`/`groupedData`/`visibleItems`/`labels`/`getViewState`/`setViewState`/`clearAll` stay top-level. See [docs/table-state.md](docs/table-state.md#namespaced-tablestate) for the full field mapping. No compatibility shim — pre-1.0, so this ships as a hard cut. `@vates/data-table-vanilla` is unaffected, since it always exposed its own distinct `DataTableInstance` method names rather than `TableState` directly.
- ⚠️ **BREAKING (Solid):** `TableState.labels` is now an `Accessor` (call it as `table.labels()`), not a plain object, since it must itself react to a changed `labels` option now that `labels`/`defaultGroupsCollapsed`/`getRowId` are live options on `createTableState` (previously frozen at construction — the one adapter where they were, unlike React/Vue).
- ⚠️ **BREAKING (core):** `calcTotalPages` renamed to `computeTotalPages`, and `selectedRowsOf` renamed to `getSelectedRows` — naming-consistency fixes (`calc*` was the only outlier among `compute*`-prefixed helpers; `selectedRowsOf` broke the verb-first convention its siblings use). Pure renames, same signature and behavior.
- ⚠️ **BREAKING (core):** `columns` is now a required parameter of `processData`, `groupData`, and `sortWithinGroups` (previously optional, defaulting to `[]`) — for consistency with sibling functions that already required it, and because silently treating a missing `columns` as "no columns known" was a footgun that dropped computed/`value`/`groupValue` column support with no error. Every adapter already passes `columns` at every call site, so this only affects direct core callers relying on the old default.
- Vue: internal state (`visibleCols`, `columnOrder`, `sorts`, `filters`, `excludeFilters`, `rangeFilters`, `groupBy`, `collapsedGroups`) switched from `ref` to `shallowRef`, matching `selection`'s existing usage — these are always replaced wholesale, never mutated in place, so the deep-reactive Proxy wrapping `ref` added was pure overhead. No behavior change.

### Fixed

- All four adapters: `visibleCols` was never reconciled against a replaced column set — Solid/vanilla via `setColumns`/`table.setColumns` (the imperative "change the schema without rebuilding the table" API), React/Vue via the `columns` argument itself changing across renders (no explicit setter needed there to hit it). Swapping to a fully disjoint set of column keys (e.g. switching to a different object type while reusing the same table instance/component) made every column filter out as "not visible" and the table silently render with none at all. A column that already existed keeps whatever visibility it had; a genuinely new column now starts visible by default. Fixed via a new shared core function, `reconcileVisibleColumns`, used identically by all three adapters that needed it (vanilla gets it for free through Solid).
- Vanilla: the filter checklist/date-tree checkbox could silently fail to visually update on a real (trusted) mouse click, though the underlying filter state changed correctly — the click-revert-correction relied on a microtask, but a genuine trusted click's native checkbox revert can itself land after that microtask, undoing the correction
- Vanilla: the filter dropdown's left column pane could scroll a column button on top of its own sticky search box (missing `z-index`, unlike the equivalent Sort/Group/Columns search row)
- Vanilla: the filter dropdown's checklist/date-tree pane couldn't scroll — it had no bounded height to scroll within, so overflow content was silently clipped by the panel instead
- Vanilla: `render()`'s own mounted subtree leaked a listener on every `destroy()` — `solid-js/web`'s `render()` creates its own nested `createRoot` never registered in the outer root's `.owned`, so the outer `dispose()` never reached it, leaving each `Dropdown`'s document-level `click` listener (and its closure over the disposed table's state) registered forever. `destroy()` now also disposes `render()`'s own returned disposer.
- React/Vue/vanilla: `usePersistedView`/`persistViewToLocalStorage` always wrote to `localStorage` even once the view was back at its construction-time defaults, unlike `useUrlView`/`syncViewToUrl`, which already removes its query param in that case — in React specifically this meant `resetView`'s own `localStorage.removeItem` could be immediately undone by the next save effect. Now matches the URL helpers' existing empty-view handling.
- Vue: `DataTable`/`DataTableView`'s clickable-row styling (from self-detecting an `onRowClick` listener) was frozen at whatever was true on first render — attaching or removing the listener later never updated it. Now re-derived after every re-render.
- Vue: pagination rendered above the table instead of below, unlike React/Solid/vanilla.
- Fix various stale/incorrect documentation across every package's README and `CLAUDE.md`/`docs/*.md` (missing exports, stale types, stale Solid/vanilla attribution left over from the Solid extraction, a broken example) — no code changes.

## [0.9.0] - 2026-08-18

### Changed

- **Internal:** `@vates/data-table-vanilla` is now implemented with [Solid](https://www.solidjs.com/) + TSX instead of a hand-rolled `innerHTML`-string-rebuilding renderer. `solid-js` is bundled (not a published dependency — never installed by consumers). The public API (`createDataTable(container, options)`, its options, and its returned instance shape) is unchanged; bundle size grew from ~16.3 kB to ~24 kB gzip (still well under a React/Vue-based alternative's ~40 kB+), in exchange for structurally eliminating a class of bugs the old renderer's manual DOM-diffing bookkeeping was prone to (see Fixed below)

### Fixed

- Vanilla: the numeric/date range filter's min/max inputs reversed digit order while typing (e.g. typing "8" then "5" produced "58" instead of "85") — a `type="number"` input doesn't support the selection APIs the old focus-restore mechanism relied on; fixed (ahead of the Solid rewrite) by switching to `type="text" inputmode="decimal"`
- Vanilla: an array (multi-value) column's cell rendered via a bare comma-join ("Action,RPG") instead of ", "-joined, unlike React/Vue
- Vanilla: a custom `col.render` on an aggregate column was silently ignored (fell back to `format`/stringify) — `render` now applies uniformly to data, group-header, and aggregate cells, matching React/Vue
- Vanilla: Home/End keyboard navigation on table rows and group headers was entirely unimplemented
- Vanilla: Shift+ArrowUp/Down didn't extend row selection to the target the way Shift+click already did
- Vanilla: collapsing/expanding a group via Enter could drop keyboard focus to the page body
- Vanilla: opening one toolbar dropdown while another was already open could spuriously close the open one
- Vanilla: the header and per-group "select all" checkboxes could visually get stuck showing "checked" immediately after clearing a partial selection to zero
- Vanilla: shift-range **deselection** in the filter checklist/date-tree could clear an unrelated exclude flag on a value swept by the range
- Vanilla: the Filter dropdown's left column pane had no search box and wasn't alphabetized, unlike the Sort/Group dropdowns' equivalent lists
- Vanilla: the Filter dropdown's date-column detail pane was missing its select-all checkbox and value-search box entirely
- Vanilla: a date filter tree's month/day nodes rendered a raw zero-padded key ("05") instead of a localized month name ("May")
- Vanilla: the date range filter's min/max inputs didn't default to the column's actual data bounds, unlike the numeric range filter's equivalent inputs

## [0.8.0] - 2026-08-15

### Added

- Columns/Sort/Group/Filter dropdowns gained a search box to narrow long column lists, roving Up/Down/Home/End keyboard navigation in visual order, Escape-to-clear-then-close, and focus-follows-open. The Filter dropdown's left column pane and right detail pane are now keyboard-navigable together (Left/Right crosses between them), and its column list behaves like a listbox (focus alone selects, no separate activation step)
- Active-bar chips (sort/group/filter) are now actionable, not just removable: a sort chip toggles direction in place, a group chip opens the Group dropdown focused on that entry, and a filter chip opens the Filter dropdown focused on that column
- Numeric/date range filter's min/max inputs now default to the column's actual data bounds instead of sitting blank, matching the adjacent slider's own default
- Exclude filters: a checklist value for a multi-value column (tags) can now mean "rows without this", not just "rows with this" — click cycles a value neutral → include → exclude → neutral, rendered as a native tri-state checkbox. `TableViewState.excludeFilters` persists/shares alongside `filters`
- `ColumnDefBase.defaultSortDir` — a column can opt into descending as the starting direction for a fresh sort (e.g. a "last modified" date or a score column), instead of always starting ascending
- `ColumnDefBase.defaultValueSort` — a column's filter checklist/date-tree can default to a sort order other than alpha-ascending (e.g. most-common-first for a tag column, most-recent-first for a date column's tree)
- Vanilla: `DataTableInstance.getSelection()`/`setSelection()`/`clearSelection()` give imperative access to selection, matching what React/Vue already exposed reactively via `table.selection`/`table.clearSelection()`

### Fixed

- `calcTotalPages`/`paginateData` (core) now guard against a non-finite `page`/`pageSize` (e.g. an unvalidated input forwarded to `setPageSize`), which previously collapsed the table to a silently empty page instead of falling back sanely; React/Vue's `setPage`/`setPageSize` also now no-op on non-finite input rather than storing it
- `@vates/data-table-core`'s main entry no longer re-exports vanilla-only theme internals (`LIGHT_THEME`/`DARK_THEME`/`renderThemeCss`) that had no relevance to React/Vue consumers — still reachable via the `@vates/data-table-core/theme` sub-path, same pattern as `/locales`

### Removed

- ⚠️ **BREAKING:** `Badge`/`ScoreBar` (React/Vue) and `createScoreBar`/`ScoreBarOptions` (vanilla) are no longer exported from the published packages — they were demo-only presentational components with no theming/accessibility contract. Copy the component from `demo/*/src/components` if you were using it
- ⚠️ **BREAKING:** `toggleFilter` (core export, and `TableState.toggleFilter` in React/Vue) is removed — it was dead in every adapter's own UI code and unsafe to call directly (it never kept the `excludeFilters` invariant in sync). Use `cycleFilterValue` instead

### Changed

- ⚠️ **BREAKING:** `useTableState` in `@vates/data-table-react` now takes a 3rd `options` object (`{ defaultVisibleColumns?, labels?, defaultPageSize?, defaultGroupsCollapsed? }`) instead of 4 trailing positional parameters, matching Vue's existing shape. Replace `useTableState(data, columns, visible, labels, pageSize, collapsed)` with `useTableState(data, columns, { defaultVisibleColumns: visible, labels, defaultPageSize: pageSize, defaultGroupsCollapsed: collapsed })`
- ⚠️ **BREAKING:** core's `setSort` export (and `TableState.setSort` in React/Vue) is renamed `replaceSort` for clarity, since `setSort`/`toggleSort`/`appendOrToggleSort` sounded like near-synonyms despite very different effects. Same signature and behavior, pure rename
- `rowKey` (React/Vue/vanilla) is now documented as a rendering-identity hint only (React `key`/Vue `:key`/vanilla DOM key), not a selection identifier — selection has always been tracked by object identity regardless of `rowKey`. Docs only, no behavior change

## [0.7.0] - 2026-08-14

### Added

- `ColumnDefBase.compare` — a custom `(a, b, dir) => number` comparator for a column whose natural order is neither numeric nor alphabetical (e.g. an enum/tier column). Applied everywhere a column's values are ordered: row sort, group order (for a groupBy column), and the filter checklist's default and explicit (`sortFilterValues`) ordering. The 3rd `dir` argument only matters for a value that must stay pinned to one end regardless of direction (impossible to express as a plain return value, since that gets sign-flipped for `desc` the same way the default comparison does) — ignore it for an ordinary comparator (#15)
- `compareMissingLast(compare?, isMissing?)` (core, re-exported from all three adapters) — a ready-made `compare` built on the `dir` argument above, pinning a value (missing data, by default) last regardless of sort direction (#15)

## [0.6.0] - 2026-08-13

### Added

- `ColumnDefBase.groupValue`/`groupFormat` let a column bucket into a coarser group key instead of grouping on its exact value — useful for a continuous or high-cardinality column (a percentage, price, or raw timestamp) where exact-value grouping puts every row in its own group. `bucketNumericRange`/`formatNumericRange` and `bucketDatePart`/`formatDatePart` (core, re-exported from all three adapters) are ready-made pairs for numeric-range and date-part bucketing
- Numeric and date range filters gained a slider (two overlapping thumbs sharing one track) alongside their existing min/max inputs. For date columns, the range now also narrows the Year › Month › Day tree itself (and its facet counts), the same way the search box already does, instead of only being ANDed onto the final row set

### Fixed

- The filter checklist/date-tree now fills the detail pane's actual height instead of a hardcoded 260px, which used to leave dead space below a short checklist (vanilla) or let the date tree overflow past the panel onto the page entirely (all three adapters) whenever the column list was taller than the old default (#13, #14)
- The filter column list's active-filter dot only checked `rangeFilters` for `type: 'number'`, so a date column's own range filter never lit it; unified to check the checklist size OR the range bounds for every column type
- The active state bar never rendered a chip for a range filter at all; it now does, and the chip's `×` clears the range too

## [0.5.0] - 2026-08-11

### Added

- Sort and Group toolbar dropdowns redesigned: an "Active" section lists current entries, each draggable or reorderable with Alt+ArrowUp/Alt+ArrowDown; a Sort entry's direction toggles by clicking (or Enter/Space) the row itself, and a single `×` removes it. An "add" section below lists the remaining columns as real, keyboard-reachable buttons
- Columns panel rows get the same drag-and-drop + Alt+ArrowUp/Alt+ArrowDown reordering, replacing the old ▲▼ buttons
- The search input gained an inline `×` button that clears just the query and returns focus to the input
- `moveSortBy`/`reorderSort` core primitives, and `reorderColumn`/`reorderSort` gained an `after` param for drag-and-drop reordering
- Toolbar reorganized into two clusters — Columns/Sort/Group ("shape" the view) and Search/Filter ("narrow" it) — separated by a divider, with "Clear all" pinned alone at the far right
- An always-visible active state bar below the toolbar shows one removable chip per active sort entry, group column, and filter column, plus the row/group-count stats — replacing the old bare count badges on the Sort/Filter/Group toolbar buttons
- Each Sort/Group/Filter toolbar button grew an adjoining `×` button (shown only when that state is non-empty) that clears it without opening the dropdown, replacing the dropdowns' old in-panel "Clear sorts"/"Clear groups"/"Clear filters" footer row

### Fixed

- Dropdown panels (Columns/Sort/Filter/Group) now clamp themselves to stay within the viewport instead of rendering partly or fully off-screen near an edge
- Dragging a row to the very end of the Sort/Group/Columns dropdown lists now works — previously a drop past the last row, or onto its bottom half, was silently rejected or could only ever insert before it
- Removed a redundant "× " prefix baked into the `clearSorts`/`clearGroups`/`clearFilters` labels, left over from when they were visible footer text rather than tooltip/aria-label-only text next to a button that already shows its own `×` glyph

## [0.4.0] - 2026-08-04

### Added

- `ColumnDefBase.searchable` flag (defaults to `true`) excludes a column from global search — useful for a column whose underlying value isn't user-facing text (e.g. an image URL rendered via `render`)

### Fixed

- Vanilla: table scroll position no longer resets to the top on every re-render (sort, filter, page change, `setData`) — preserved the same way focus already was
- Sorting and grouping by the same multi-value column (e.g. tags) now sorts correctly: a secondary sort key applies within each group instead of being starved by an incidental whole-array comparison, and the groups themselves are ordered by their own value instead of an arbitrary order

## [0.3.0] - 2026-08-04

### Added

- Full keyboard navigation for table rows and group headers: a roving tabindex moves one row (or group header) at a time with arrow keys, crosses page boundaries at the edges, Home/End jump to the current page's ends (Ctrl/Cmd+Home/End jump across all pages), Space toggles selection (Shift+Arrow/Home/End extends the range), and Enter fires row click or toggles a group's collapsed state
- `defaultGroupsCollapsed` option (defaults to `true`) — groups now start collapsed unless overridden
- `ColumnDefBase.parseDate` override for `type: 'date'` columns, so a column can plug in its own date parser when `new Date(v)` guesses an ambiguous format wrong
- Filter checklist virtualized (windowed rendering) — columns with thousands of distinct values no longer mount one row per value regardless of scroll position
- `resetView` helper (React/Vue/vanilla) puts a table back to its construction-time defaults and clears any persisted localStorage/URL state in one call

### Fixed

- `type: 'date'` and numeric-string `type: 'number'` columns now sort chronologically/numerically instead of falling back to alphabetical string comparison
- Pagination counts group header rows toward `pageSize`, so a page never renders more rows than configured; the "Rows per page" dropdown now shows the correct value even when `pageSize` isn't one of the hardcoded options
- Vanilla: an open toolbar dropdown no longer stays visibly open after clicking a row
- Visual hierarchy improved between the table header, group header rows, and the odd-row stripe (header gets a stronger anchor, group rows read as bold section dividers, stripes are more subtle)
- Global search and the filter checklist search are now diacritic-insensitive (e.g. "ooo" matches "Öoo")

### Changed

- Select-all checkboxes (header, group headers, filter checklist) now clear the selection when clicked in an indeterminate or fully-checked state, and only select all when nothing is selected — matching Gmail's convention instead of always escalating to select-all

### Internal

- Filter facet-count computation scoped to only the currently open column (was every filterable column on every change) — ~15-17x faster at 500k rows/7 columns; date-column sort now precomputes comparable values once instead of per comparison — ~4x faster
- Added a Vitest benchmark suite (`npm run bench -w packages/core`) for core logic at 10k/100k/500k rows
- Demo apps: added a 200k-row "Huge dataset" showcase section (realistic e-commerce data, two groupable columns), extended view persistence/sharing to every table, fixed a dark-mode button contrast bug and a GitHub Pages duplicate-React bundling bug
- Bumped CI actions to v5 and the Vite toolchain to fix an esbuild vulnerability

## [0.2.0] - 2026-07-14

### Added

- Filter dropdown redesigned as a searchable master-detail panel — left pane lists all filterable columns, right pane shows the selected column's controls — replacing the old single stacked checklist that didn't scale to high-cardinality columns
- Per-value row counts shown in filter checklists, computed as facets over every other active filter
- Year › Month › Day filter tree for date columns, replacing a min/max range
- Filter checklist value sorting (alphabetical/count, ascending/descending)
- Column reordering via drag-and-drop on headers and ▲▼ buttons in the Columns panel
- Shift-click range selection for table rows, filter checklist values, and the date filter tree — extends or shrinks the selection between the last-clicked item and the shift-clicked one
- `DataTableView` (React/Vue): render layer split out from `DataTable` so external code (e.g. `usePersistedView`/`useUrlView`, or a fully custom layout) can access the underlying `useTableState` value directly

### Fixed

- Dark theme contrast improved across the vanilla, React, and Vue adapters
- Vue: aggregate row no longer renders when no grouping is active

### Changed

- Theme palette single-sourced in core and shared by vanilla, React, and Vue

### Internal

- npm publish switched to trusted publishing (OIDC)
- Demo docs cross-linked and reorganized (sticky nav, Row click/Aggregation docs, locale switcher fix)

## [0.1.0] - 2026-07-09

### Added

- `@vates/data-table-core` — framework-agnostic pure-TypeScript logic: sorting, filtering, grouping, pagination, aggregation, global search, column visibility, i18n
- `@vates/data-table-react` — React adapter with `<DataTable>` component and `useTableState` hook; render props for custom cells and filter labels
- `@vates/data-table-vue` — Vue 3 adapter with `<DataTable>` component and `useTableState` composable; scoped slots for custom cells, filter labels, and group headers
- `@vates/data-table-vanilla` — framework-free adapter (`createDataTable`) for use without React or Vue
- i18n via a `labels` prop/option (defaults to English); built-in locales for English, French, Spanish, German, and Portuguese, all overridable
- Client-side pagination (`defaultPageSize`, `page`, `pageSize`, `numPages`, `setPage`, `setPageSize`)
- Row selection: opt-in checkbox column with header and group select-all (including indeterminate state), `onSelectionChange`/`selectionChange`/`selection` for headless usage
- Row click callback (`onRowClick`/`rowClick`) with hover highlighting, skipping group headers, the aggregate row, and the selection checkbox
- Global text search across all columns
- Group header aggregation (`sum`, `count`, `avg`, `min`, `max`, or a custom function) rendered in a secondary row below each group header
- Array-valued (multi) columns for filtering, grouping, and display
- Computed columns via a `value` accessor function, decoupling a column's cell value from its `key`
- Grouped columns automatically hide from the table header and reappear when grouping is cleared
- View persistence and sharing: `getViewState`/`setViewState` snapshot sort/filter/group/page/search state; `usePersistedView`/`persistViewToLocalStorage` and `useUrlView`/`syncViewToUrl` helpers for localStorage and shareable-URL persistence

[Unreleased]: https://github.com/vatesfr/data-table/compare/v0.23.0...HEAD
[0.23.0]: https://github.com/vatesfr/data-table/compare/v0.22.0...v0.23.0
[0.22.0]: https://github.com/vatesfr/data-table/compare/v0.21.0...v0.22.0
[0.21.0]: https://github.com/vatesfr/data-table/compare/v0.20.0...v0.21.0
[0.20.0]: https://github.com/vatesfr/data-table/compare/v0.19.0...v0.20.0
[0.19.0]: https://github.com/vatesfr/data-table/compare/v0.18.0...v0.19.0
[0.18.0]: https://github.com/vatesfr/data-table/compare/v0.17.0...v0.18.0
[0.17.0]: https://github.com/vatesfr/data-table/compare/v0.16.0...v0.17.0
[0.16.0]: https://github.com/vatesfr/data-table/compare/v0.15.0...v0.16.0
[0.15.0]: https://github.com/vatesfr/data-table/compare/v0.14.0...v0.15.0
[0.14.0]: https://github.com/vatesfr/data-table/compare/v0.13.0...v0.14.0
[0.13.0]: https://github.com/vatesfr/data-table/compare/v0.12.0...v0.13.0
[0.12.0]: https://github.com/vatesfr/data-table/compare/v0.11.0...v0.12.0
[0.11.0]: https://github.com/vatesfr/data-table/compare/v0.10.0...v0.11.0
[0.10.0]: https://github.com/vatesfr/data-table/compare/v0.9.0...v0.10.0
[0.9.0]: https://github.com/vatesfr/data-table/compare/v0.8.0...v0.9.0
[0.8.0]: https://github.com/vatesfr/data-table/compare/v0.7.0...v0.8.0
[0.7.0]: https://github.com/vatesfr/data-table/compare/v0.6.0...v0.7.0
[0.6.0]: https://github.com/vatesfr/data-table/compare/v0.5.0...v0.6.0
[0.5.0]: https://github.com/vatesfr/data-table/compare/v0.4.0...v0.5.0
[0.4.0]: https://github.com/vatesfr/data-table/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/vatesfr/data-table/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/vatesfr/data-table/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/vatesfr/data-table/releases/tag/v0.1.0
