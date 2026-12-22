# @vates/data-table-vue

[![npm](https://img.shields.io/npm/v/@vates/data-table-vue)](https://www.npmjs.com/package/@vates/data-table-vue)
[![node](https://img.shields.io/node/v/@vates/data-table-vue)](https://www.npmjs.com/package/@vates/data-table-vue)
[![bundle size](https://img.shields.io/bundlephobia/minzip/@vates/data-table-vue)](https://bundlephobia.com/package/@vates/data-table-vue)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

Vue 3 adapter for [data-table](../../README.md) — a flexible, fully-typed data table with sorting, filtering, column visibility/reordering, and row grouping.

## Install

```bash
npm install @vates/data-table-vue
```

Requires Vue ≥ 3.3.

The table injects its own stylesheet; your app defines the color tokens (see [Theming](#theming)).

## Usage

```vue
<script setup lang="ts">
import { DataTable, type ColumnDef } from '@vates/data-table-vue'

interface Employee {
  id: number
  name: string
  department: string
  salary: number
}

const COLUMNS: ColumnDef<Employee>[] = [
  { key: 'name', label: 'Name', type: 'string' },
  { key: 'department', label: 'Department', type: 'string' },
  {
    key: 'salary',
    label: 'Salary',
    type: 'number',
    format: (v) => Number(v).toLocaleString() + ' €',
  },
]
</script>

<template>
  <DataTable :data="employees" :columns="COLUMNS" />
</template>
```

## Custom rendering

▶ [Try it in the demo](https://vatesfr.github.io/data-table/vue/#full-table)

Use named scoped slots to customize how cells, filter labels, and group headers render. `Badge` below is your own component — this library ships no presentational components of its own, only the table logic/chrome.

```vue
<DataTable :data="employees" :columns="COLUMNS">
  <!-- Custom table cell -->
  <template #cell-department="{ value, row }">
    <Badge :label="String(value)" />
  </template>

  <!-- Custom filter checklist item -->
  <template #filter-department="{ value }">
    <Badge :label="value" />
  </template>

  <!-- Custom group header value (same slot as cell) -->
  <template #group-department="{ value }">
    <Badge :label="String(value)" />
  </template>
</DataTable>
```

Slot naming: `#cell-{key}`, `#filter-{key}`, `#group-{key}`, `#aggregate-{key}` where `{key}` matches the column's `key`.

`#toolbar-end` (no scope) renders your own controls at the right end of the toolbar's action row, in a `.dt-toolbar-end` wrapper — e.g. "Share view"/"Reset view" buttons. No wrapper is rendered without it.

`#group-{key}` applies to group header rows when that column is used for grouping, so values display with the same visual as table cells.

## Multi-value (array) columns

▶ [Try it in the demo](https://vatesfr.github.io/data-table/vue/#full-table)

A column whose cell value is an array — tags, genres, categories — is detected automatically, no flag required:

- The filter checklist lists each individual item instead of the stringified whole array (`"Action,RPG"` becomes separate `"Action"` and `"RPG"` entries), and a row matches if it contains any selected item (`multiMode: 'or'`, the default) or all of them (`multiMode: 'and'`). The checklist also gets a runtime "Any"/"All" segmented control the user can switch at any time, overriding `multiMode`'s own default for that session.
- Grouping by an array column fans a row out into one group per item — a row tagged `['Action', 'RPG']` appears under both the "Action" and "RPG" groups. The `#group-{key}` slot and `format` receive the single item being grouped on, not the whole array.
- A row with an empty array (`tags: []`) is bucketed under a labeled placeholder — `(none)` by default, customizable via the `emptyValue` label — instead of a blank checklist entry or an unlabeled group.
- Cells without a custom `#cell-{key}` slot or `format` display the array joined with `, `.
- Every checklist item (array-valued columns and plain string columns alike) shows how many rows currently match it — helpful for scanning a high-cardinality column like `tags` before picking a value. The count is faceted: it reflects every other active filter, but not the checklist's own column, so selecting a value elsewhere narrows the counts shown here without a value's own selection state affecting its neighbors. A value with a count of 0 is dropped from the checklist entirely — unless it's already selected, in which case it stays listed so it can still be unticked.
- A sort-order button next to the search input cycles the checklist between alphabetical (A→Z / Z→A) and by-count (high→low / low→high) order — default is alphabetical ascending.
- On a multi-value column, each checklist value has a checkbox to include it and a ≠ button to exclude it (`table.filter.cycleValue` cycles neutral → include → exclude programmatically). Include/exclude are kept mutually exclusive per value. Active-bar chips are per-kind — an include-values chip, an exclude-values chip, and a range chip for a column can all appear at once, each independently removable.

```ts
interface Game {
  id: number
  name: string
  tags: string[]
}

const COLUMNS: ColumnDef<Game>[] = [
  { key: 'name', label: 'Name' },
  { key: 'tags', label: 'Tags' }, // no extra config needed
]
```

## Date filter tree

▶ [Try it in the demo](https://vatesfr.github.io/data-table/vue/#full-table)

`type: 'date'` columns get a Year › Month › Day checkbox tree in the filter dropdown instead of a checklist, plus a range filter (2 date inputs + a slider) above it that narrows the tree itself — dates outside the range drop out of the tree, not just the final row set. Check a year or month to select every date under it in one click, or drill into individual days; the search box and per-value row counts work the same as for string columns. The same sort-order button toggles the tree's chronological order (ascending/descending) instead — there's no by-count order for a tree of grouped branches. Values that don't parse as dates are grouped under the `emptyValue` label rather than dropped.

```ts
{ key: 'joined', label: 'Joined', type: 'date' }
```

The `#filter-{key}` slot isn't applied to date columns — a tree branch (a year or month) has no single raw value to hand it, and even a day leaf can bundle more than one.

## Computed columns

▶ [Try it in the demo](https://vatesfr.github.io/data-table/vue/#full-table)

A column doesn't need a matching property on `TRow` — set `value` to a function to compute the cell value from the whole row. Sorting, filtering, grouping, and aggregation all work off the computed value, same as a regular column.

```ts
const COLUMNS: ColumnDef<Employee>[] = [
  { key: 'salary', label: 'Salary', type: 'number' },
  { key: 'bonus', label: 'Bonus', type: 'number' },
  {
    key: 'total',
    label: 'Total Comp',
    type: 'number',
    value: (row) => row.salary + row.bonus,
    aggregate: 'sum',
  },
]
```

`value` also covers simple aliasing, reading a different property than `key`:

```ts
{ key: 'employeeName', label: 'Name', value: (row) => row.name }
```

## Custom sort order

▶ [Try it in the demo](https://vatesfr.github.io/data-table/vue/#full-table)

`compare` overrides the default numeric-or-alphabetical comparison for a column whose natural order is neither, e.g. an enum/tier column:

```ts
import { compareInOrder } from '@vates/data-table-vue'

const TIER_ORDER = ['Bronze', 'Silver', 'Gold', 'Platinum']

{ key: 'tier', label: 'Tier', compare: compareInOrder(TIER_ORDER) } // tiers missing from TIER_ORDER rank after
```

It applies everywhere the column's values are ordered: row sort, group order (for a groupBy column), and the filter checklist's default and explicit ordering.

`compare` also receives a 3rd `dir` argument (the active ascending/descending direction) — ignore it for an ordinary comparator like the one above, since every call site already flips the _return value_'s sign for a descending sort, the same way the default comparison does. It's there for the rarer case of a value that has to stay pinned to one end regardless of which direction is active, e.g. a missing value that should sort last whether ascending or descending — impossible to express as a plain `(a, b) => number` return, since that gets sign-flipped right along with everything else. `compareMissingLast` is a ready-made comparator for exactly this:

```ts
import { compareMissingLast } from '@vates/data-table-vue'

{ key: 'score', label: 'Score', type: 'number', compare: compareMissingLast() } // null/undefined/'' always last, in both directions
```

Its default `isMissing` check is `(v) => v == null || v === ''`; pass your own `compare`/`isMissing` to `compareMissingLast(compare?, isMissing?)` to combine it with a custom order — e.g. `compareMissingLast(compareInOrder(TIER_ORDER), (v) => !TIER_ORDER.includes(v))` sorts by tier rank with an unknown or empty tier always last.

## Grouped columns

▶ [Try it in the demo](https://vatesfr.github.io/data-table/vue/#full-table)

Every column is available in the toolbar's Group dropdown unless it sets `groupable: false` (set it on a near-unique column, such as an id or a name, which would make one group per row); a grouped column disappears from the table header/cells and its rows are bucketed under a header row instead.

```ts
{ key: 'id', label: 'ID', groupable: false }
```

Grouping a column also adds a matching sort for it (ascending by default), so groups have a defined order right away instead of an arbitrary one — the same sort entry shown as a chip in the active bar and a row in the Sort dropdown, reversible or removable like any other sort. Removing that sort later doesn't ungroup the column; it just goes back to an arbitrary group order.

Grouping buckets rows by **exact value** by default — fine for low-cardinality columns (department, status), but a continuous or near-unique column (a percentage, a raw timestamp) would create one group per row. Set `groupValue` to bucket into coarser groups instead — it only affects grouping; sort/filter/aggregate/cell rendering keep reading the column's real value, untouched:

```ts
import { bucketNumericRange, formatNumericRange, bucketDatePart, formatDatePart } from '@vates/data-table-vue'

{
  key: 'salary',
  label: 'Salary',
  type: 'number',
  groupValue: bucketNumericRange(20000), // 47000 -> 40000 (the range's lower bound)
  groupFormat: formatNumericRange(20000, ' USD'), // "40000–60000 USD" in the group header
}

{
  key: 'joined',
  label: 'Joined',
  type: 'date',
  groupValue: bucketDatePart('year'), // any date -> "2019-01-01"
  groupFormat: formatDatePart('year'), // "2019" in the group header
}
```

`groupValue(value, row, col)` returns the bucket key — return a value whose type matches `col.type` (a number for `type: 'number'`, a `parseDate`-parseable string for `type: 'date'`) so groups still sort correctly, the same type-aware comparison a plain groupBy column already gets. `groupFormat(keyPart, labels)`, only called when `groupValue` is set, renders that bucket key for the group header; it gets the key as a string (`String(bucket)`, `''` for `null`/`undefined`; an array bucket makes one group per element, and `[]` gets the table's `emptyValue` label) (`bucketNumericRange`'s lower bound alone, e.g. `40000`, usually isn't fit to display on its own); omit it to show the raw bucket key. A bucketed column's group header bypasses the `#group-{key}` slot entirely (there's no single raw value the slot's scope could meaningfully carry) — `groupFormat` is the only display hook for it. `bucketDatePart`/`formatDatePart` accept `'year' | 'month' | 'day'` granularity. Both bucketers return `null` for a missing (`null`/`undefined`) value rather than miscounting it (e.g. `Number(null) === 0` would otherwise merge "no value" into the real `0` bucket) — `groupFormat` renders that group as the table's `emptyValue` label (`'(none)'` in English) by default, overridable via a 3rd `missingLabel` argument.

For a right-skewed column spanning several orders of magnitude (review counts, hours played, file sizes), where a single linear step is either too coarse for the long tail or too fine for the low end, `bucketLogRange`/`formatLogRange` bucket on a log scale instead:

```ts
import { bucketLogRange, formatLogRange } from '@vates/data-table-vue'

{
  key: 'hoursPlayed',
  label: 'Hours played',
  type: 'number',
  groupValue: bucketLogRange({ divisions: [1, 3] }), // 47 -> 30 (a half-decade "1-3-10" grid)
  groupFormat: formatLogRange({ divisions: [1, 3] }, 'h'), // "30–100h" in the group header
}
```

`divisions` (default `[1]`, plain order-of-magnitude) lists the bucket starts within one power of `base` (default `10`) — `[1, 3]` above gives a half-decade grid, `[1, 2, 5]` the classic "1-2-5" grid; `base: 2` with the default `[1]` buckets by octave/binary doubling instead of decades. `min` (default `1`) collapses everything below it into one low bucket instead of extending the grid toward zero (`log` is undefined at/below `0` regardless) — pass `min: 0` to keep bucketing all the way down to (but not including) zero.

Since `groupValue`/`groupFormat` need the same arguments (`step`/`unit`, `part`, or `options`/`unit`) passed twice, a typo or later edit to just one side silently produces a group header that disagrees with its own bucket's real boundaries. `numericRangeGroup`/`datePartGroup`/`logRangeGroup` remove that risk by bundling both from one call, spreadable directly into a column def:

```ts
import { numericRangeGroup, logRangeGroup } from '@vates/data-table-vue'

{ key: 'salary', label: 'Salary', type: 'number', ...numericRangeGroup(20000, ' USD') }
{ key: 'hoursPlayed', label: 'Hours played', type: 'number', ...logRangeGroup({ divisions: [1, 3] }, 'h') }
```

A grouped column normally disappears from the row cells too, since its value is already shown in the group header — but that's a loss for a bucketed column (the header only shows `"40000–60000 USD"`, not the row's exact `47000`) or a multi-value column (a `["Roguelike", "Deckbuilder"]` row shows up in both groups, and hiding the column removes the only way to see its _other_ tags from within one group). Set `keepVisibleWhenGrouped: true` on such a column to keep it in the row cells even while grouped:

```ts
{ key: 'salary', label: 'Salary', type: 'number', groupValue: bucketNumericRange(20000), keepVisibleWhenGrouped: true }
```

## Aggregation

▶ [Try it in the demo](https://vatesfr.github.io/data-table/vue/#full-table)

Set `aggregate` on a column to show a computed value in a row below each group header — try grouping by Department in the demo. Built-in types: `'sum' | 'count' | 'avg' | 'min' | 'max'`; or supply a function for anything else:

```ts
{ key: 'salary', label: 'Salary', type: 'number', aggregate: 'sum' }
{ key: 'score', label: 'Score', type: 'number', aggregate: (rows) => Math.max(...rows.map((r) => r.score)) }
```

The aggregate row only appears once grouping is active and only shows values for columns that define `aggregate`; it's always visible regardless of a group's collapsed state. It covers the whole group, even one split across pages.

The value shows through the `#aggregate-{key}` slot, with scope `{ value, rows }` (the whole group), else the column's `format`, which gets the group's first row as its row; an empty (`null`/`undefined`) value shows nothing. Set `aggregateFormat(value, rows)` to format it on its own instead, e.g. when `format` reads other fields of its row:

```ts
{ key: 'name', label: 'Player', aggregate: (rows) => topScorer(rows), aggregateFormat: (p) => `★ ${(p as Player).name}` }
```

```vue
<template #aggregate-salary="{ value }">
  <strong>{{ value }}</strong>
</template>
```

## Row selection

▶ [Try it in the demo](https://vatesfr.github.io/data-table/vue/#row-selection)

Pass `:selectable="true"` to show a checkbox column. The header checkbox selects/deselects the full filtered dataset (all pages at once). Group header checkboxes select/deselect all rows in that group. Both support indeterminate state.

```vue
<script setup lang="ts">
const selected = ref<Employee[]>([])
</script>

<template>
  <DataTable
    :data="employees"
    :columns="COLUMNS"
    :selectable="true"
    @selection-change="selected = $event"
  />
  <p v-if="selected.length > 0">{{ selected.length }} rows selected</p>
</template>
```

`selectionChange` receives the array of currently selected rows that are present in the filtered dataset. Selection uses object identity (`Set<TRow>`), so it persists across sort/filter changes as long as row references are stable.

Refetching or re-mapping `data` breaks that assumption — even identical content in a new array of new objects silently drops selection, since a `Set` can only ever match by reference. Pass `:get-row-id` to opt into id-based matching instead, so selection survives a refresh:

```vue
<DataTable
  :data="employees"
  :columns="COLUMNS"
  :selectable="true"
  @selection-change="selected = $event"
  :get-row-id="(employee) => employee.id"
/>
```

With `getRowId` set, a selected id is remapped to its fresh object reference whenever `data` changes, and dropped if the id no longer exists. Omit it to keep the default object-identity behavior exactly as above.

A search or filter can hide selected rows. To let the user review them before a bulk action, call `table.filter.setSelectedOnly(true)` from your own "N selected" bar: it lists only the selected rows (rows unticked meanwhile stay listed), with a "Selected only" chip whose × lists every row again. Any search, filter or view change turns it off. Count and act on `table.selection.all`, which includes hidden rows. Needs `useTableState` + `DataTableView`:

```vue
<button @click="setSelectedOnly(!selectedOnly)">
  {{ selectedOnly ? 'Show all' : 'Show selected' }}
</button>
```

## Row click

▶ [Try it in the demo](https://vatesfr.github.io/data-table/vue/#row-click)

Pass `@row-click` (the `onRowClick` prop) to react to a data row being clicked — it receives the full row object and the native event, no key lookup needed. Group header rows, the aggregate row, and the selection checkbox cell never trigger it. A focused row also fires it on `Enter` (see "Keyboard navigation" above), so the event is `MouseEvent | KeyboardEvent`, not just `MouseEvent`.

```vue
<DataTable
  :data="employees"
  :columns="COLUMNS"
  @row-click="(row, event) => console.log('clicked', row.name)"
/>
```

## Header click sorting

▶ [Try it in the demo](https://vatesfr.github.io/data-table/vue/#full-table)

Clicking a column header is a single-column-sort shortcut, distinct from the Sort dropdown (which stays the tool for a deliberate multi-column sort with explicit priority):

- **Plain click** sorts by that column alone, discarding every other active _non-group_ sort (`table.sort.replace(key)`) — or cycles its direction if it's already the sole active non-group sort. A currently grouped column's own sort entry (which governs group order, not row order — see "Grouped columns" below) is left untouched, since a plain click on some unrelated column shouldn't silently wipe out how the table is grouped.
- **Shift-click** adds the column to the existing multi-sort, or flips its direction in place if it's already part of it (`table.sort.appendOrToggle(key)`) — it never removes a column from the sort; use the active-bar chip's `×` or the Sort dropdown's remove button for that.

The header's own sort-icon index (`1↑`, `2↓`, …) only appears once more than one currently-visible header is sorted.

## Keyboard navigation

Table rows use a **roving tabindex**: exactly one row — a data row or a group header — is a Tab stop at a time, and arrow keys move it:

- `ArrowUp`/`ArrowDown` move focus, crossing page boundaries when paginated.
- `Home`/`End` jump within the current page; `Ctrl`/`Cmd+Home`/`End` jump across all pages.
- `Space` toggles the focused row's/group's selection (when `selectable`).
- `Enter` calls `onRowClick` on a data row, or toggles a group header's collapsed state.
- `Shift+ArrowUp/Down/Home/End` range-selects from the last-clicked/focused anchor, same as shift-click.

The header row is a single Tab stop too: `ArrowLeft`/`ArrowRight` move between its buttons (select-all, each column's sort and ▾), `Home`/`End` to the first/last.

## Column reordering

▶ [Try it in the demo](https://vatesfr.github.io/data-table/vue/#full-table)

Drag a column header to reorder it, or drag a row (or press Alt+ArrowUp/Alt+ArrowDown on it) in the Columns panel — both work out of the box, no extra props required. Order is tracked independently of visibility, so hiding and re-showing a column keeps its place. It's included in `getViewState()`/`setViewState()` (as `columnOrder`) for persistence and sharing.

## `DataTable` props

| Prop                     | Type                                                      | Default | Description                                                                                                                                    |
| ------------------------ | --------------------------------------------------------- | ------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `data`                   | `TRow[]`                                                  | —       | Row data                                                                                                                                       |
| `columns`                | `ColumnDef<TRow>[]`                                       | —       | Column definitions                                                                                                                             |
| `labels`                 | `Partial<DataTableLabels>`                                | English | UI string overrides                                                                                                                            |
| `defaultGroupsCollapsed` | `boolean`                                                 | `true`  | Whether newly-grouped groups start collapsed                                                                                                   |
| `initialViewState`       | `TableViewState`                                          | `{}`    | Construction-time defaults for columns/sort/filters/grouping/page/search — also what `resetView` restores                                      |
| `getRowId`               | `(row: TRow) => string \| number`                         | —       | Opt-in id-based row identity: selection, focus, `currentRow` and the row's DOM key (see "Row selection" above)                                 |
| `selectable`             | `boolean`                                                 | `false` | Show checkbox column for row selection                                                                                                         |
| `currentRow`             | `TRow \| null`                                            | —       | Row to mark as current (e.g. open in a side panel): `aria-current="true"` and the `dt-tr--current` class, unstyled. Matched by object identity |
| `rowClass`               | `(row: TRow) => string \| undefined`                      | —       | Extra classes for a data row, after the built-in `dt-tr*` ones (e.g. to dim an expired row)                                                    |
| `onRowClick`             | `(row: TRow, event: MouseEvent \| KeyboardEvent) => void` | —       | Called when a data row is clicked or activated via Enter; bind it as `@row-click`. Makes rows clickable and focusable                          |
| `page`                   | `number`                                                  | —       | `v-model:page` — the table's current page                                                                                                      |
| `searchQuery`            | `string`                                                  | —       | `v-model:search-query` — the global search box's value                                                                                         |
| `showSearch`             | `boolean`                                                 | `true`  | Shows/hides the toolbar's search box (Sort/Group/Filter already auto-hide when no column qualifies)                                            |
| `showColumns`            | `boolean`                                                 | `true`  | Shows/hides the Columns toolbar button; also auto-hides when `columns.length < 2`                                                              |

All props accept `MaybeRefOrGetter` — you can pass refs, computed values, or plain values.

`page`/`searchQuery` are the two pieces of state `<DataTable>` otherwise has no way to read or set from outside at all (selection already has `selectionChange`/`onSelectionChange` — see "Row selection" above). Bind them with `v-model` for two-way sync — a parent can read the current page/search term, or jump/search programmatically:

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { DataTable } from '@vates/data-table-vue'

const page = ref(1)
const searchQuery = ref('')
</script>

<template>
  <DataTable v-model:page="page" v-model:search-query="searchQuery" :data :columns />
</template>
```

Omit either prop entirely to just let `<DataTable>` manage its own state, as before.

## Events

| Event                | Payload  | Description                                                                                  |
| -------------------- | -------- | -------------------------------------------------------------------------------------------- |
| `selectionChange`    | `TRow[]` | Emitted when selection changes; payload is the selected rows present in the filtered dataset |
| `update:page`        | `number` | Emitted whenever the current page changes — pair with `v-model:page`                         |
| `update:searchQuery` | `string` | Emitted whenever the search query changes — pair with `v-model:search-query`                 |

## Column definition

This is a non-exhaustive illustrative subset — see core's [`ColumnDefBase`](../core/src/types.ts) for the full field list, including `parseDate`, `defaultSortDir`, `defaultValueSort`, and `searchable` below.

```ts
interface ColumnDef<TRow extends object> {
  key: string // unique column id; used for row[key] lookup unless `value` is set
  label: string
  type?: 'string' | 'number' | 'date' // controls filter UI: checklist / range / year-month-day tree; default: 'string'
  parseDate?: (value: string) => number // parses a `type: 'date'` column's raw value for sorting/filtering; default: `(v) => new Date(v).getTime()`
  width?: number // minimum width in px; the column may grow, the table scrolls rather than shrink it
  value?: (row: TRow) => unknown // compute the cell value from the whole row (also covers aliasing)
  format?: (value: unknown, row: TRow) => string
  compare?: (a: unknown, b: unknown, dir: SortDir) => number // custom ordering for row sort, group order, and the filter checklist; see Custom sort order
  defaultSortDir?: SortDir // direction a fresh sort on this column starts at; default: 'asc'; see Header click sorting
  defaultValueSort?: ValueSort // starting sort order for this column's filter checklist/date tree; default: `{ by: 'alpha', dir: 'asc' }`
  rangePresets?: { label: string; min?: number; max?: number }[] // number column: named ranges shown as buttons above its range filter
  sortable?: boolean // default: true
  filterable?: boolean // default: true
  groupable?: boolean // default: true
  searchable?: boolean // excludes this column from global search; default: true
  groupValue?: (value: unknown, row: TRow, col: ColumnDef<TRow>) => unknown // bucket a groupBy value into a coarser group key; see Grouped columns
  groupFormat?: (keyPart: string, labels: DataTableLabels) => string // render a groupValue bucket key, as a string ('' for a missing one), in the group header; only called with groupValue
  keepVisibleWhenGrouped?: boolean // default: false; keep this column's cells visible even while it's grouped
  multiMode?: 'and' | 'or' // match mode for array-valued columns; default: 'or'
  aggregate?: 'sum' | 'count' | 'avg' | 'min' | 'max' | ((rows: TRow[]) => unknown) // see Aggregation
  aggregateFormat?: (value: unknown, rows: TRow[]) => string // see Aggregation
}
```

For custom rendering, provide a `#cell-{key}` slot instead of a `render` function.

## `useTableState` composable

If you need to build a custom layout, use the composable directly:

`useTableState`'s return value is grouped by concern instead of one flat object — `table.sort`, `table.filter`, `table.group`, `table.selection`, `table.pagination`, `table.search`, and `table.columns` each hold their own refs and actions, with a handful of cross-cutting things (`processedData`, `pagedData`, `getViewState`, `clearAll`, etc.) staying top-level:

```ts
import { useTableState } from '@vates/data-table-vue'

const table = useTableState(data, columns, options) // data/columns/options can be refs, computed values, or plain values

const {
  processedData,
  pagedData,
  groupedData,
  labels: L,
  getViewState, // () => TableViewState — snapshot of sort/filter/group/page/etc. (not selection)
  setViewState, // (view: TableViewState) => void — apply a snapshot; fields absent from it reset to default
  clearAll,
} = table

const {
  visible: visibleCols,
  active: activeColumns,
  ordered: orderedColumns, // all columns (visible + hidden) sorted per columnOrder — for a custom columns panel
  toggleVisibility: toggleColVisibility,
  move: moveColumn, // (dragKey: string, targetKey: string) => void — drag-and-drop reordering
  moveBy: moveColumnBy, // (key: string, delta: number) => void — swap with the neighbor delta positions away
} = table.columns

const {
  entries: sorts,
  toggle: toggleSort, // append-or-cycle a column into the multi-sort; used by the Sort dropdown's "add" rows
  replace: replaceSort, // (key: string, dir?: SortDir) => void — sort by this column alone, discarding other sorts; header plain-click; dir applies that direction instead of cycling
  appendOrToggle: appendOrToggleSort, // (key: string) => void — add/flip in place, never removes; header shift-click
  clear: clearSorts,
  icon: getSortIcon,
  index: getSortIndex,
} = table.sort

const {
  include: filters,
  exclude: excludeFilters,
  ranges: rangeFilters,
  activeCount: activeFilterCount,
  toggleAll: toggleFilterAll, // (key: string, values: string[]) => void — select-all/none over a value set
  setValues: setFilterValues, // (key: string, values: string[], selected: boolean) => void — set a column's filter directly, e.g. from UI outside the table
  cycleValue: cycleFilterValue, // (key: string, value: string) => void — neutral → include → exclude → neutral
  clearExcludeValues: clearFilterExcludeValues,
  setRange: setRangeFilter,
  clearColumn: clearColumnFilter,
  clear: clearFilters,
  selectedOnly, // Ref<boolean> — only the selected rows are listed; see Row selection
  setSelectedOnly, // (on: boolean) => void — any other filter, search or view change turns it off
} = table.filter

const {
  by: groupBy,
  collapsed: collapsedGroups,
  toggle: toggleGroup,
  toggleCollapse: toggleGroupCollapse,
  clear: clearGroups,
} = table.group

const {
  all: selection, // ShallowRef<Set<TRow>> — use selection.value.has(row) to check membership
  rows: selectedRows,
  toggle: toggleRowSelection, // (row: TRow) => void
  toggleAll: toggleSelectAll, // (rows: TRow[]) => void — selects all if any unselected, else deselects all
  clear: clearSelection, // () => void
} = table.selection

const { page, pageSize, numPages, setPage, setPageSize } = table.pagination
```

## View persistence & sharing

▶ [Try it in the demo](https://vatesfr.github.io/data-table/vue/#persisted-table)

`getViewState()`/`setViewState()` capture and apply a serializable snapshot of sort, filters, groups, page, etc. — everything except selection, which is identity-based and not meaningful to persist or share. `usePersistence` wires this up to both `localStorage` and the URL from one options object:

```ts
import { useTableState, usePersistence } from '@vates/data-table-vue'

const table = useTableState(data, columns)
const { reset } = usePersistence(table, { storageKey: 'my-table-view', paramName: 'view' })
```

`usePersistence` combines `usePersistedView` (loads on mount, saves on every change) and `useUrlView` (loads from `?view=...` on mount and on back/forward navigation, writes back via `history.replaceState`) — both only act when their source actually has a view to apply, so a plain reload with no `view` param keeps the localStorage-restored view instead of resetting it. Its returned `reset()` puts the table back to its construction-time defaults and clears whatever was persisted:

```vue
<template>
  <button @click="reset">Reset</button>
</template>
```

Use `usePersistedView(table, storageKey)`/`useUrlView(table, { paramName? })`/`resetView(table, { storageKey?, paramName? })` directly instead if you only want one of the two (e.g. URL sharing with no `localStorage`) — pass the same `storageKey`/`paramName` to each, since `usePersistence` is just these three sharing one options object under the hood:

```vue
<script setup>
import { useTableState, usePersistedView, useUrlView, resetView } from '@vates/data-table-vue'

const table = useTableState(data, columns)
useUrlView(table) // reflected in ?view=... — reload the page or share the link
</script>

<template>
  <button @click="resetView(table)">Reset</button>
</template>
```

To persist a view somewhere else (e.g. a backend), call `getViewState()`/`setViewState(view)` directly — these composables work with any object shaped like `{ getViewState(), setViewState(view) }`, so `table` (or anything else with that shape) can be passed in.

For saved views or shared links, `encodeViewState(view)` builds the URL param's value — `` `?view=${encodeViewState(view)}` `` opens that view through `useUrlView` — and `isSameView(saved, table.getViewState())` tells whether the table shows a saved view (key, filter value and column visibility order don't matter; page and collapsed groups do).

`<DataTable>` builds its own `useTableState` internally, so these composables can't reach it — see `DataTableView` below for the built-in UI wired to a `useTableState` instance you own.

## `DataTableView` — the built-in UI, state you own

▶ [Try it in the demo](https://vatesfr.github.io/data-table/vue/#persisted-table)

`<DataTable>` is `useTableState` + a render layer bundled together, with no way to reach the state from outside. `DataTableView` is that same render layer, taking a `useTableState` result as a prop instead of creating its own — so you get the identical built-in UI while keeping full external access to it (persistence, imperative selection control, or anything else `useTableState` returns):

```vue
<script setup lang="ts">
import { useTableState, usePersistence, DataTableView } from '@vates/data-table-vue'

const table = useTableState(employees, COLUMNS, {
  initialViewState: { visibleCols: DEFAULT_VISIBLE, pageSize: 20 },
})
usePersistence(table, { storageKey: 'employee-table-view', paramName: 'view' })
</script>

<template>
  <DataTableView :table="table" :data="employees" :columns="COLUMNS" />
</template>
```

`DataTableView` takes the same props as `<DataTable>` minus `labels`/`defaultGroupsCollapsed`/`initialViewState` (those only make sense at `useTableState` construction time) plus `table`, and supports the same `#cell-{key}`/`#filter-{key}`/`#group-{key}`/`#toolbar-end` slots. In fact, `<DataTable>` is implemented as exactly this — a thin wrapper that calls `useTableState` and renders `<DataTableView :table="table" .../>`, forwarding its own slots straight through.

## i18n

▶ [Try it in the demo](https://vatesfr.github.io/data-table/vue/#i18n)

Use a built-in locale or supply any `Partial<DataTableLabels>` overrides (shallow-merged over English defaults):

```ts
import { LABELS_FR } from '@vates/data-table-vue'
```

```vue
<DataTable :labels="LABELS_FR" ... />
```

Built-in locales: `LABELS_EN` (default), `LABELS_FR`, `LABELS_ES`, `LABELS_DE`, `LABELS_PT`.

## Theming

▶ [Try it in the demo](https://vatesfr.github.io/data-table/vue/#theming)

All colors are CSS custom properties. Define them in your own stylesheet (typically on `:root`). Dark mode activates automatically when the OS preference is dark via `prefers-color-scheme: dark`, and can be forced with a `data-theme` attribute:

```css
/* in your global stylesheet */
:root {
  --color-background-primary: #ffffff;
  --color-background-secondary: #f7f6f3;
  --color-text-primary: #1a1916;
  --color-text-secondary: #666561;
  /* ... other tokens ... */
}
@media (prefers-color-scheme: dark) {
  :root {
    --color-background-primary: #141413;
    --color-text-primary: #e8e7e4;
    /* ... */
  }
}
[data-theme='dark'] {
  /* same dark values */
}
[data-theme='light'] {
  /* same light values */
}
```

```ts
// Force dark / light / follow OS
document.documentElement.dataset.theme = 'dark'
document.documentElement.dataset.theme = 'light'
delete document.documentElement.dataset.theme
```

See the [vanilla README](../vanilla/README.md#theming) for the full token reference table.

The table's rules are injected into `<head>` the first time it mounts (a `<style data-dt-styles>` tag, inserted first so your stylesheets win; under a Content Security Policy it needs `style-src-elem 'unsafe-inline'`). It is injected on the client only, so a server-rendered page shows the table unstyled until hydration. Its elements carry the same `dt-…` classes as the other adapters (`.dt`, `.dt-toolbar`, `.dt-dd`, `.dt-th`, `.dt-td`, …), so your CSS can target them.

`--dt-color-scheme` (`light`/`dark`, in `renderThemeCss()`'s token sets) sets `color-scheme` on the table only, so its checkboxes, selects and scrollbars follow a dark theme without recoloring the rest of the page; unset, the table inherits the page's `color-scheme`.

## License

MIT
