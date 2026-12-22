import {
  DataTable,
  LABELS_FR,
  encodeViewState,
  isSameView,
  type DataTableProps,
} from '@vates/data-table-solid'
import { renderThemeCss } from '@vates/data-table-solid/theme'

type Row = { id: number; name: string }

export const props: DataTableProps<Row> = {
  data: [],
  // `render` takes any JSX, a plain string included, not only a DOM node
  columns: [{ key: 'name', label: 'Name', render: (v) => String(v), renderFilterLabel: (v) => v }],
  labels: LABELS_FR,
}
// @ts-expect-error columns must be typed, not `any`
export const bad: DataTableProps<Row> = { data: [], columns: 'name' }
export const component: unknown = DataTable
export const css: string = renderThemeCss()
export const link: string = `?view=${encodeViewState({ searchQuery: 'a' })}`
export const same: boolean = isSameView({}, { sorts: [] })
