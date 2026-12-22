export { default as DataTable } from './DataTable.vue'
export { default as DataTableView } from './DataTableView.vue'
export { useTableState } from './useTableState'
export type { TableState, UseTableStateOptions } from './useTableState'
export { usePersistedView, useUrlView, resetView, usePersistence } from './persistence'
export type {
  ViewStateApi,
  UseUrlViewOptions,
  ResetViewOptions,
  UsePersistenceOptions,
} from './persistence'
export type { ColumnDef, DataTableProps, DataTableViewProps } from './types'
export type {
  DataTableLabels,
  SortEntry,
  RangeFilter,
  ColumnDefBase,
  ValueSort,
  AggregateType,
  TableViewState,
  GetRowId,
  DatePart,
} from '@vates/data-table-core'
export { DEFAULT_LABELS } from '@vates/data-table-core'
export * from '@vates/data-table-core/locales'
// Ready-made groupValue/groupFormat pairs for bucketing a continuous/high-cardinality column
// (percentages, timestamps) into coarser groups — see `ColumnDefBase.groupValue` in the docs.
export {
  bucketNumericRange,
  formatNumericRange,
  numericRangeGroup,
  bucketDatePart,
  formatDatePart,
  datePartGroup,
  bucketLogRange,
  formatLogRange,
  logRangeGroup,
} from '@vates/data-table-core'
export type { LogRangeOptions } from '@vates/data-table-core'
// Ready-made compare for pinning a value (missing data, by default) last regardless of sort
// direction — see `ColumnDefBase.compare` in the docs.
export { compareMissingLast, compareInOrder } from '@vates/data-table-core'
// Share links to a view (`?view=…`) and matching a saved view — see docs/view-persistence.md.
export { encodeViewState, isSameView } from '@vates/data-table-core'
