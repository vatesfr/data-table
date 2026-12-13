# data-table

[![CI](https://github.com/vatesfr/data-table/actions/workflows/ci.yml/badge.svg)](https://github.com/vatesfr/data-table/actions/workflows/ci.yml)
[![node](https://img.shields.io/node/v/@vates/data-table-core)](https://www.npmjs.com/package/@vates/data-table-core)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

A flexible, fully-typed data table for React, Vue 3, Solid, and vanilla JS — with sorting, filtering, column visibility, and row grouping built in.

## Live demo

[React demo](https://vatesfr.github.io/data-table/react/) · [Vue demo](https://vatesfr.github.io/data-table/vue/) · [Solid demo](https://vatesfr.github.io/data-table/solid/) · [Vanilla demo](https://vatesfr.github.io/data-table/vanilla/) · [Showcase](https://vatesfr.github.io/data-table/showcase/): six different apps built with it

## Packages

| Package                                           | Description                                                      |
| ------------------------------------------------- | ---------------------------------------------------------------- |
| [`@vates/data-table-react`](./packages/react)     | React component and hook                                         |
| [`@vates/data-table-vue`](./packages/vue)         | Vue 3 component and composable                                   |
| [`@vates/data-table-vanilla`](./packages/vanilla) | Vanilla JS, no framework required                                |
| [`@vates/data-table-solid`](./packages/solid)     | Solid.js component and primitive (`packages/vanilla` wraps this) |
| [`@vates/data-table-core`](./packages/core)       | Framework-agnostic logic (pure TS)                               |

## Features

- Multi-column sort
- Value checklist filters (with per-column search-to-narrow, select-all, and alphabetical/count sort order); a range filter (2 inputs + a slider) for numeric columns; a range filter above a Year/Month/Day tree filter for date columns (sortable ascending/descending) — the range narrows the tree itself
- Column visibility toggle and reordering (drag headers, or drag/Alt+Arrow keys in the Columns panel)
- Row grouping (grouped column hides from the table automatically; groups start collapsed by default, configurable via `defaultGroupsCollapsed`)
- Row selection with checkboxes — select all (across pages), group selection, indeterminate state
- Client-side pagination
- View persistence & sharing — save sort/filter/group/page/search to `localStorage` or the URL via opt-in helpers
- i18n via a `labels` prop — defaults to English, with built-in locales for FR, ES, DE, PT
- Custom cell rendering via render props (React), scoped slots (Vue), a `render` function returning a DOM node (Solid, vanilla), or `format` string functions (all four)
- Fully typed with TypeScript generics (`TRow extends object`)

## Quick start

### React

```bash
npm install @vates/data-table-react
```

```tsx
import { DataTable, type ColumnDef } from '@vates/data-table-react'

interface User {
  id: number
  name: string
  role: string
  salary: number
}

const COLUMNS: ColumnDef<User>[] = [
  { key: 'name', label: 'Name', type: 'string' },
  { key: 'role', label: 'Role', type: 'string', groupable: true },
  {
    key: 'salary',
    label: 'Salary',
    type: 'number',
    format: (v) => Number(v).toLocaleString() + ' €',
  },
]

export default function App() {
  return <DataTable data={users} columns={COLUMNS} />
}
```

Custom cell rendering with render props:

```tsx
{ key: 'role', label: 'Role', type: 'string',
  render: (value, row) => <Badge label={String(value)} />,
  renderFilterLabel: value => <Badge label={value} /> }
```

### Vue

```bash
npm install @vates/data-table-vue
```

```vue
<script setup lang="ts">
import { DataTable, type ColumnDef } from '@vates/data-table-vue'

interface User {
  id: number
  name: string
  role: string
  salary: number
}

const COLUMNS: ColumnDef<User>[] = [
  { key: 'name', label: 'Name', type: 'string' },
  { key: 'role', label: 'Role', type: 'string', groupable: true },
  {
    key: 'salary',
    label: 'Salary',
    type: 'number',
    format: (v) => Number(v).toLocaleString() + ' €',
  },
]
</script>

<template>
  <DataTable :data="users" :columns="COLUMNS">
    <template #cell-role="{ value }">
      <Badge :label="String(value)" />
    </template>
    <template #filter-role="{ value }">
      <Badge :label="value" />
    </template>
    <template #group-role="{ value }">
      <Badge :label="String(value)" />
    </template>
  </DataTable>
</template>
```

### Vanilla JS

```bash
npm install @vates/data-table-vanilla
```

```ts
import { createDataTable, type ColumnDef } from '@vates/data-table-vanilla'

const COLUMNS: ColumnDef<User>[] = [
  { key: 'name', label: 'Name', type: 'string' },
  { key: 'role', label: 'Role', type: 'string', groupable: true },
  {
    key: 'salary',
    label: 'Salary',
    type: 'number',
    format: (v) => Number(v).toLocaleString() + ' €',
  },
]

const table = createDataTable(document.getElementById('table')!, {
  data: users,
  columns: COLUMNS,
})

// Update later
table.setData(newUsers)
table.destroy()
```

CSS is injected automatically into `<head>`. Cell output is string-only — use `format` to control rendering.

### Solid

Already using Solid? Use [`@vates/data-table-solid`](./packages/solid) directly instead of the vanilla wrapper above, so the table shares your app's own `solid-js` instance rather than a separately-bundled one.

```bash
npm install @vates/data-table-solid solid-js
```

```tsx
import { DataTable, type ColumnDef } from '@vates/data-table-solid'

const COLUMNS: ColumnDef<User>[] = [
  { key: 'name', label: 'Name', type: 'string' },
  { key: 'role', label: 'Role', type: 'string', groupable: true },
  {
    key: 'salary',
    label: 'Salary',
    type: 'number',
    format: (v) => Number(v).toLocaleString() + ' €',
  },
]

export default function App() {
  return <DataTable data={users} columns={COLUMNS} />
}
```

## i18n

All UI strings are in English by default. Use a built-in locale or supply any overrides via the `labels` prop:

```tsx
import { LABELS_FR } from '@vates/data-table-react' // or -vue or -vanilla

<DataTable labels={LABELS_FR} ... />
```

Built-in locales: `LABELS_EN` (default), `LABELS_FR`, `LABELS_ES`, `LABELS_DE`, `LABELS_PT`.

You can also pass a `Partial<DataTableLabels>` to override individual strings — it is shallow-merged over the default English labels.

## Theming

All colors are CSS custom properties (`--color-background-primary`, `--color-text-primary`, etc.). Dark mode activates automatically via `prefers-color-scheme: dark` and can be forced with `data-theme="dark"` or `data-theme="light"` on any ancestor element.

Font sizes and weights are optional custom properties too, in every adapter; each defaults to the value below, so an app defines only the ones its own type scale changes:

| Token             | Default | Token                    | Default |
| ----------------- | ------- | ------------------------ | ------- |
| `--font-size-2xs` | `10px`  | `--font-weight-normal`   | `400`   |
| `--font-size-xs`  | `11px`  | `--font-weight-medium`   | `500`   |
| `--font-size-sm`  | `12px`  | `--font-weight-semibold` | `600`   |
| `--font-size-md`  | `13px`  | `--font-weight-bold`     | `700`   |
| `--font-size-lg`  | `14px`  |                          |         |
| `--font-size-xl`  | `15px`  |                          |         |

Table tokens set density (`--dt-cell-padding`) and the header row (`--dt-header-background`, `--dt-header-color`, `--dt-header-font-weight`, `--dt-header-text-transform`); see the [vanilla README](./packages/vanilla/README.md#theming) for their defaults.

**Vanilla** — tokens and dark-mode rules are injected automatically. No setup required.

**React / Vue** — define the tokens in your own global stylesheet. See the [vanilla README](./packages/vanilla/README.md#theming) for the full token list and default values.

```js
// Force dark / light / follow OS preference
document.documentElement.dataset.theme = 'dark'
document.documentElement.dataset.theme = 'light'
delete document.documentElement.dataset.theme
```

## Column definition

```ts
interface ColumnDefBase<TRow extends object> {
  key: string // unique column id; used for row[key] lookup unless `value` is set
  label: string
  type?: 'string' | 'number' | 'date' // controls filter UI; default: 'string'
  width?: number // minimum width in px; the column may grow, the table scrolls rather than shrink it
  value?: (row: TRow) => unknown // compute the cell value from the whole row (also covers aliasing)
  format?: (value: unknown, row: TRow) => string // plain-string formatter (both adapters)
  sortable?: boolean // default: true
  filterable?: boolean // default: true
  groupable?: boolean // default: false
  keepVisibleWhenGrouped?: boolean // default: false; keep this column's cells visible even while it's grouped
  multiMode?: 'and' | 'or' // match mode for array-valued columns in the filter checklist; default: 'or'
}
```

React extends this with `render?` and `renderFilterLabel?`. Vue uses scoped slots instead.

### Computed columns

A column doesn't need a matching property on `TRow` — set `value` to a function to compute the cell value from the whole row, or to a string to read a different property than `key`. Sorting, filtering, grouping, and aggregation all work off the resolved value, same as a regular column:

```ts
{ key: 'total', label: 'Total Comp', type: 'number', value: (row) => row.salary + row.bonus, aggregate: 'sum' }
```

### Array-valued (multi-value) columns

A column whose cell value is an array — tags, genres, categories — is detected automatically, no
flag required:

- The filter checklist lists each individual item instead of the stringified whole array, and a
  row matches if it contains any selected item (`multiMode: 'or'`, the default) or all of them
  (`multiMode: 'and'`).
- Grouping by an array column fans a row out into one group per item — a row tagged
  `['Action', 'RPG']` appears under both the "Action" and "RPG" groups.
- A row with an empty array (`tags: []`) is bucketed under a labeled placeholder — `(none)` by
  default, customizable via the `emptyValue` label — instead of a blank checklist entry or an
  unlabeled group.
- Cells without a custom `format`/`render` display the array joined with `, `.

```ts
{ key: 'tags', label: 'Tags' } // tags: string[] — no extra config needed
```

## View persistence & sharing

Sort, filters, groups, page, and search can be saved across reloads and reflected in the URL for sharing — both opt-in, via small helper functions rather than baked into the table itself:

```tsx
// React
const table = useTableState(data, columns)
usePersistedView(table, 'my-table-view') // survives reloads
useUrlView(table) // reflected in ?view=... — reload the page or share the link
```

See the exact API for each package: [React](./packages/react#view-persistence--sharing) · [Vue](./packages/vue#view-persistence--sharing) · [Vanilla](./packages/vanilla#view-persistence--sharing) · [Solid](./packages/solid#view-persistence--sharing) (no dedicated helper yet — a couple of lines with `createEffect`).

## Development

See [CONTRIBUTING.md](./CONTRIBUTING.md).

## License

MIT
