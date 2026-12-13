import { describe, it, expect, vi } from 'vitest'
import { createRoot } from 'solid-js'
import { render } from 'solid-js/web'
import { createTableState } from '../createTableState'
import { TableBody } from '../components/TableBody'
import type { ColumnDef } from '../types'
import { LABELS_FR, type DataTableLabels, type TableViewState } from '@vates/data-table-core'

interface Row {
  id: number
  name: string
  dept: string
  score: number
}

const COLS: ColumnDef<Row>[] = [
  { key: 'name', label: 'Name' },
  { key: 'dept', label: 'Dept', groupable: true },
  { key: 'score', label: 'Score', type: 'number', aggregate: 'avg', align: 'end' },
]
const ROWS: Row[] = [
  { id: 1, name: 'Alice', dept: 'Eng', score: 90 },
  { id: 2, name: 'Bob', dept: 'HR', score: 60 },
  { id: 3, name: 'Clara', dept: 'Eng', score: 80 },
]

function stubRects(container: HTMLElement, selector: string): void {
  const els = [...container.querySelectorAll<HTMLElement>(selector)]
  els.forEach((el, i) => {
    el.getBoundingClientRect = () =>
      ({ top: 0, bottom: 30, left: i * 80, right: i * 80 + 80, height: 30, width: 80 }) as DOMRect
  })
}

function mount(
  opts: {
    selectable?: boolean
    onRowClick?: (r: Row, e: unknown) => void
    defaultGroupsCollapsed?: boolean
    initialViewState?: TableViewState
    columns?: ColumnDef<Row>[]
    getRowId?: (r: Row) => string | number
    currentRow?: () => Row | null
    rows?: Row[]
    labels?: Partial<DataTableLabels>
  } = {},
) {
  const container = document.createElement('div')
  document.body.appendChild(container)
  let table!: ReturnType<typeof createTableState<Row>>
  const dispose = createRoot((d) => {
    table = createTableState(opts.rows ?? ROWS, opts.columns ?? COLS, {
      defaultGroupsCollapsed: opts.defaultGroupsCollapsed,
      initialViewState: opts.initialViewState,
      getRowId: opts.getRowId ?? ((r) => r.id),
      labels: opts.labels,
    })
    render(
      () => (
        <TableBody
          table={table}
          columns={opts.columns ?? COLS}
          selectable={opts.selectable}
          onRowClick={opts.onRowClick}
          currentRow={opts.currentRow?.()}
        />
      ),
      container,
    )
    return d
  })
  return { container, table, dispose }
}

describe('TableBody — rendering', () => {
  it('renders one row per data row, with a cell per active column', () => {
    const { container, dispose } = mount()
    const rows = container.querySelectorAll('tbody tr.dt-tr')
    expect(rows).toHaveLength(3)
    expect(rows[0].querySelectorAll('td')).toHaveLength(3)
    dispose()
  })

  it('respects col.format for cell display', () => {
    const container = document.createElement('div')
    document.body.appendChild(container)
    const cols: ColumnDef<Row>[] = [{ key: 'score', label: 'Score', format: (v) => `${v}%` }]
    createRoot((d) => {
      const table = createTableState(ROWS, cols)
      render(() => <TableBody table={table} columns={cols} />, container)
      d()
    })
    expect(container.textContent).toContain('90%')
  })
})

describe('TableBody — empty states', () => {
  it('says no rows match, with a way out clearing search and filters', () => {
    const { container, table, dispose } = mount()
    table.sort.toggle('name')
    table.filter.setValues('dept', ['Eng'], true)
    table.search.setQuery('zzz')
    expect(container.querySelector('tbody')?.textContent).toContain('No matching rows')
    const btn = [...container.querySelectorAll<HTMLButtonElement>('tbody button')].find(
      (b) => b.textContent === 'Clear search and filters',
    )!
    btn.click()
    expect(table.search.query()).toBe('')
    expect(table.filter.activeCount()).toBe(0)
    expect(table.sort.entries()).toHaveLength(1)
    expect(container.querySelectorAll('tbody tr.dt-tr')).toHaveLength(3)
    dispose()
  })

  it('says "No rows", with no button, when there is no data at all', () => {
    const container = document.createElement('div')
    document.body.appendChild(container)
    const dispose = createRoot((d) => {
      const table = createTableState<Row>([], COLS)
      render(() => <TableBody table={table} columns={COLS} />, container)
      return d
    })
    expect(container.querySelector('tbody')?.textContent).toBe('No rows')
    expect(container.querySelector('tbody button')).toBeNull()
    dispose()
  })
})

describe('TableBody — header sorting', () => {
  it('plain click replaces the whole sort with this column ascending', () => {
    const { container, table, dispose } = mount()
    const scoreHeader = [...container.querySelectorAll('th')].find((th) =>
      th.textContent?.includes('Score'),
    )!
    table.sort.toggle('name')
    scoreHeader.click()
    expect(table.sort.entries()).toEqual([{ key: 'score', dir: 'asc' }])
    dispose()
  })

  it('shift-click appends to the existing multi-sort', () => {
    const { container, table, dispose } = mount()
    const scoreHeader = [...container.querySelectorAll('th')].find((th) =>
      th.textContent?.includes('Score'),
    )!
    table.sort.toggle('name')
    scoreHeader.dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey: true }))
    expect(table.sort.entries().map((s) => s.key)).toEqual(['name', 'score'])
    dispose()
  })

  it('exposes each sorted header direction as aria-sort', () => {
    const { container, table, dispose } = mount()
    const header = (label: string) =>
      [...container.querySelectorAll('th')].find((th) => th.textContent?.includes(label))!
    table.setViewState({
      sorts: [
        { key: 'score', dir: 'desc' },
        { key: 'name', dir: 'asc' },
      ],
    })
    expect(header('Score').getAttribute('aria-sort')).toBe('descending')
    expect(header('Name').getAttribute('aria-sort')).toBe('ascending')
    expect(header('Dept').hasAttribute('aria-sort')).toBe(false)
    dispose()
  })

  it('sortable: false makes a header click/shift-click a no-op', () => {
    const cols: ColumnDef<Row>[] = [
      { key: 'name', label: 'Name', sortable: false },
      { key: 'score', label: 'Score', type: 'number' },
    ]
    const container = document.createElement('div')
    document.body.appendChild(container)
    let table!: ReturnType<typeof createTableState<Row>>
    const dispose = createRoot((d) => {
      table = createTableState(ROWS, cols)
      render(() => <TableBody table={table} columns={cols} />, container)
      return d
    })
    const nameHeader = [...container.querySelectorAll('th')].find((th) =>
      th.textContent?.includes('Name'),
    )!
    nameHeader.click()
    nameHeader.dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey: true }))
    expect(table.sort.entries()).toEqual([])
    dispose()
  })

  it('drag-and-drop on headers reorders columns', () => {
    const { container, table, dispose } = mount()
    stubRects(container, 'th[data-col-key]')
    const nameHeader = container.querySelector<HTMLElement>('th[data-col-key="name"]')!
    nameHeader.dispatchEvent(new MouseEvent('dragstart', { bubbles: true }))
    const scoreHeader = container.querySelector<HTMLElement>('th[data-col-key="score"]')!
    scoreHeader.dispatchEvent(new MouseEvent('dragover', { bubbles: true, clientX: 170 }))
    scoreHeader.dispatchEvent(new MouseEvent('drop', { bubbles: true, clientX: 170 }))
    // Header drag always inserts *before* the drop target (a deliberate simplification, see
    // docs/column-reordering.md's "Column reordering") — dropping "name" onto "score" places it immediately
    // before "score", not after.
    expect(table.columns.active().map((c) => c.key)).toEqual(['dept', 'name', 'score'])
    dispose()
  })
})

describe('TableBody — bucketed group label', () => {
  it("hands groupFormat the table's labels", () => {
    const { container, dispose } = mount({
      columns: [
        {
          key: 'name',
          label: 'Name',
          groupable: true,
          groupValue: (v) => v,
          groupFormat: (k, L) => L.formatDate(new Date(2024, 4, 1), { month: 'long' }) + k,
        },
      ],
      labels: LABELS_FR,
      initialViewState: { groupBy: ['name'] },
    })
    expect(container.querySelector('.dt-group-text')!.textContent).toContain('mai')
    dispose()
  })
})

describe('TableBody — selection', () => {
  it('names the select-all, group and row checkboxes', () => {
    const { container, dispose } = mount({
      selectable: true,
      initialViewState: { groupBy: ['dept'] },
      defaultGroupsCollapsed: false,
    })
    const names = [...container.querySelectorAll('input[type="checkbox"]')].map((c) =>
      c.getAttribute('aria-label'),
    )
    expect(names).toEqual([
      'Select all',
      'Select group Eng',
      'Select row Alice',
      'Select row Clara',
      'Select group HR',
      'Select row Bob',
    ])
    dispose()
  })

  it('clicking a row checkbox toggles selection', () => {
    const { container, table, dispose } = mount({ selectable: true })
    const cb = container.querySelector<HTMLInputElement>(
      'tbody tr[data-row-key="1"] input[type="checkbox"]',
    )!
    cb.click()
    expect(table.selection.rows()).toEqual([ROWS[0]])
    dispose()
  })

  it('the header select-all checkbox toggles every row', () => {
    const { container, table, dispose } = mount({ selectable: true })
    const headerCb = container.querySelector<HTMLInputElement>('thead input[type="checkbox"]')!
    headerCb.click()
    expect(table.selection.rows()).toHaveLength(3)
    headerCb.click()
    expect(table.selection.rows()).toHaveLength(0)
    dispose()
  })

  it('clearing a partial selection via the header checkbox leaves it unchecked, not stuck checked', () => {
    // Regression test: allSelected() is false both before and after this click (1-of-3 selected
    // -> 0-of-3 selected), so Solid's compiled `checked` setter — which only writes when the
    // *tracked value* changes — never touches the DOM property here. But the checkbox's own
    // native pre-click activation flips `.checked` to true regardless, since the browser has no
    // idea the intended result is "deselect everything". Without an unconditional rewrite (see
    // checkboxSync.ts's applyCheckboxState), the header checkbox would falsely show "all
    // selected" immediately after clearing the selection to zero.
    const { container, table, dispose } = mount({ selectable: true })
    table.selection.toggle(ROWS[0])
    const headerCb = container.querySelector<HTMLInputElement>('thead input[type="checkbox"]')!
    headerCb.click()
    expect(table.selection.rows()).toHaveLength(0)
    expect(headerCb.checked).toBe(false)
    expect(headerCb.indeterminate).toBe(false)
    dispose()
  })

  it('clicking the checkbox does not also trigger onRowClick', () => {
    const onRowClick = vi.fn()
    const { container, dispose } = mount({ selectable: true, onRowClick })
    const cb = container.querySelector<HTMLInputElement>(
      'tbody tr[data-row-key="1"] input[type="checkbox"]',
    )!
    cb.click()
    expect(onRowClick).not.toHaveBeenCalled()
    dispose()
  })
})

describe('TableBody — row click', () => {
  it('clicking a data row (not the checkbox) fires onRowClick with the row', () => {
    const onRowClick = vi.fn()
    const { container, dispose } = mount({ onRowClick })
    const row = container.querySelector<HTMLElement>('tbody tr[data-row-key="1"]')!
    row.click()
    expect(onRowClick).toHaveBeenCalledTimes(1)
    expect(onRowClick.mock.calls[0][0]).toEqual(ROWS[0])
    dispose()
  })

  it('Enter on a focused row also fires onRowClick', () => {
    const onRowClick = vi.fn()
    const { container, dispose } = mount({ onRowClick })
    const row = container.querySelector<HTMLElement>('tbody tr[data-row-key="1"]')!
    row.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }),
    )
    expect(onRowClick).toHaveBeenCalledTimes(1)
    dispose()
  })
})

describe('TableBody — grouping and aggregation', () => {
  it('grouping by a column renders a group header row per value and hides that column', () => {
    const { container, table, dispose } = mount({ defaultGroupsCollapsed: false })
    table.group.toggle('dept')
    const groupRows = container.querySelectorAll('.dt-group-row')
    expect(groupRows).toHaveLength(2) // Eng, HR
    expect(container.textContent).toContain('Dept:')
    dispose()
  })

  it('collapsing a group hides its rows but keeps the aggregate row', () => {
    const { container, table, dispose } = mount({ defaultGroupsCollapsed: false })
    table.group.toggle('dept')
    const groupRow = [...container.querySelectorAll<HTMLElement>('.dt-group-row')].find((el) =>
      el.textContent?.includes('Eng'),
    )!
    expect(container.querySelectorAll('tbody tr.dt-tr')).toHaveLength(3)
    groupRow.click()
    expect(container.querySelectorAll('tbody tr.dt-tr')).toHaveLength(1) // only HR's row left visible
    expect(container.querySelector('.dt-agg-row')).not.toBeNull()
    dispose()
  })

  it("aligns a column's header, cells and aggregate cells with `align`", () => {
    const { container, table, dispose } = mount({ defaultGroupsCollapsed: false })
    const th = container.querySelector<HTMLElement>('th[data-col-key="score"]')!
    expect(th.querySelector('.dt-th-inner')!.firstElementChild!.classList).toContain('dt-th-spacer')
    expect(container.querySelector('th[data-col-key="name"] .dt-th-spacer')).toBeNull()
    const lastCells = () =>
      [...container.querySelectorAll<HTMLElement>('tbody tr')].map(
        (tr) => tr.lastElementChild as HTMLElement,
      )
    expect(lastCells().map((td) => td.style.textAlign)).toEqual(['end', 'end', 'end'])
    table.group.toggle('dept')
    const aggCells = [...container.querySelectorAll<HTMLElement>('.dt-agg-row td:last-child')]
    expect(aggCells.map((td) => td.style.textAlign)).toEqual(['end', 'end'])
    const nameCell = container.querySelector<HTMLElement>(
      'tbody tr:not(.dt-agg-row) td:nth-last-child(2)',
    )!
    expect(nameCell.style.textAlign).toBe('')
    dispose()
  })

  it("right-aligns a number column by default, unless `align: 'start'`", () => {
    const columns: ColumnDef<Row>[] = [
      ...COLS.map((c) => (c.key === 'score' ? { ...c, align: undefined } : c)),
      { key: 'id', label: 'ID', type: 'number', align: 'start' },
    ]
    const { container, dispose } = mount({ columns })
    expect(container.querySelector('th[data-col-key="score"] .dt-th-spacer')).not.toBeNull()
    expect(container.querySelectorAll('.dt-th-spacer')).toHaveLength(1)
    const align = (key: string) =>
      [...container.querySelectorAll<HTMLElement>(`td[data-col-key="${key}"]`)].map(
        (td) => td.style.textAlign,
      )
    expect(align('score')).toEqual(['end', 'end', 'end'])
    expect(align('id')).toEqual(['', '', ''])
    dispose()
  })

  it("marks a column's cells and aggregate cells with `data-col-key`", () => {
    const { container, table, dispose } = mount({ defaultGroupsCollapsed: false })
    table.group.toggle('dept')
    const lastCells = [...container.querySelectorAll('tbody tr:not(.dt-group-row)')].map(
      (tr) => tr.lastElementChild,
    )
    expect(lastCells).toHaveLength(5)
    expect([...container.querySelectorAll('td[data-col-key="score"]')]).toEqual(lastCells)
    dispose()
  })

  it("marks a pinned column's header, cells and aggregate cells, and only those", () => {
    const columns = COLS.map((c) => (c.key === 'score' ? { ...c, pinned: true } : c))
    const { container, table, dispose } = mount({ defaultGroupsCollapsed: false, columns })
    table.group.toggle('dept')
    const pinned = [...container.querySelectorAll('.dt-pinned')]
    expect(pinned).toHaveLength(6) // header + 3 rows + 2 aggregates
    expect(pinned.every((el) => el.getAttribute('data-col-key') === 'score')).toBe(true)
    dispose()
  })

  it('the aggregate row reflects computeAggregate for the group', () => {
    const { container, table, dispose } = mount({ defaultGroupsCollapsed: false })
    table.group.toggle('dept')
    const aggRows = container.querySelectorAll('.dt-agg-row')
    // Eng group: Alice(90) + Clara(80) -> avg 85
    expect(aggRows[0].textContent).toContain('85')
    dispose()
  })

  it('respects a custom col.render on an aggregate column, same as data/group-header cells', () => {
    const container = document.createElement('div')
    document.body.appendChild(container)
    const cols: ColumnDef<Row>[] = [
      { key: 'dept', label: 'Dept', groupable: true },
      {
        key: 'score',
        label: 'Score',
        type: 'number',
        aggregate: 'avg',
        render: (v) => {
          const span = document.createElement('span')
          span.className = 'custom-agg'
          span.textContent = `~${v}~`
          return span
        },
      },
    ]
    createRoot((d) => {
      const table = createTableState(ROWS, cols, { defaultGroupsCollapsed: false })
      table.group.toggle('dept')
      render(() => <TableBody table={table} columns={cols} />, container)
      d()
    })
    expect(container.querySelector('.dt-agg-row .custom-agg')?.textContent).toBe('~85~')
  })

  describe('a group split across pages', () => {
    // One group of 5, split over pages of 3 items (header + 2 rows, then 3 rows)
    const SPLIT: Row[] = [1, 2, 3, 4, 5].map((id) => ({ id, name: `N${id}`, dept: 'A', score: 10 }))
    const SUM_COLS: ColumnDef<Row>[] = [
      { key: 'dept', label: 'Dept', groupable: true },
      { key: 'score', label: 'Score', type: 'number', aggregate: 'sum' },
    ]
    const mountSplit = (columns = SUM_COLS) => {
      const mounted = mount({
        rows: SPLIT,
        columns,
        selectable: true,
        defaultGroupsCollapsed: false,
        initialViewState: { groupBy: ['dept'], pageSize: 3 },
      })
      const aggText = () =>
        mounted.container.querySelector('.dt-agg-row [data-col-key="score"]')!.textContent
      const countText = () => mounted.container.querySelector('.dt-group-count')!.textContent
      return { ...mounted, aggText, countText }
    }

    it("shows the group's whole total and row count on every page", () => {
      const { table, aggText, countText, dispose } = mountSplit()
      expect([aggText(), countText()]).toEqual(['50', '5 rows'])
      table.pagination.setPage(2)
      expect([aggText(), countText()]).toEqual(['50', '5 rows'])
      dispose()
    })

    it("selects the group's rows on every page from its checkbox", () => {
      const { container, table, dispose } = mountSplit()
      container.querySelector<HTMLInputElement>('input[aria-label^="Select group"]')!.click()
      expect(table.selection.rows()).toEqual(SPLIT)
      dispose()
    })

    it('formats an aggregate with aggregateFormat instead of the cell render', () => {
      const { aggText, dispose } = mountSplit([
        SUM_COLS[0],
        {
          ...SUM_COLS[1],
          render: () => document.createTextNode('cell'),
          aggregateFormat: (v, rows) => `${String(v)} over ${rows.length}`,
        },
      ])
      expect(aggText()).toBe('50 over 5')
      dispose()
    })

    it("doesn't render an empty aggregate", () => {
      const render = vi.fn(() => document.createTextNode('cell'))
      const { aggText, dispose } = mountSplit([
        SUM_COLS[0],
        { ...SUM_COLS[1], aggregate: () => null, render },
      ])
      expect(aggText()).toBe('')
      expect(render).not.toHaveBeenCalledWith(null, expect.anything())
      dispose()
    })
  })

  it("a group's own select-all checkbox toggles just that group's rows", () => {
    const { container, table, dispose } = mount({ selectable: true, defaultGroupsCollapsed: false })
    table.group.toggle('dept')
    const groupRow = [...container.querySelectorAll<HTMLElement>('.dt-group-row')].find((el) =>
      el.textContent?.includes('Eng'),
    )!
    groupRow.querySelector<HTMLInputElement>('input[type="checkbox"]')!.click()
    expect(
      table.selection
        .rows()
        .map((r) => r.name)
        .sort(),
    ).toEqual(['Alice', 'Clara'])
    dispose()
  })

  it("clearing a group's partial selection via its checkbox leaves it unchecked, not stuck checked", () => {
    // Same regression as the header checkbox's own test above, scoped to a group's own
    // select-all checkbox (groupAllSelected() is false both before and after: 1-of-2 -> 0-of-2).
    const { container, table, dispose } = mount({ selectable: true, defaultGroupsCollapsed: false })
    table.group.toggle('dept')
    table.selection.toggle(ROWS[0]) // Alice, one of Eng's two rows
    const groupRow = [...container.querySelectorAll<HTMLElement>('.dt-group-row')].find((el) =>
      el.textContent?.includes('Eng'),
    )!
    const groupCb = groupRow.querySelector<HTMLInputElement>('input[type="checkbox"]')!
    groupCb.click()
    expect(table.selection.rows()).toHaveLength(0)
    expect(groupCb.checked).toBe(false)
    expect(groupCb.indeterminate).toBe(false)
    dispose()
  })
})

describe('TableBody — keyboard navigation', () => {
  it('End on a focused row jumps focus to the last row of the current page', () => {
    const { container, dispose } = mount({ selectable: true })
    const firstRow = container.querySelector<HTMLElement>('tbody tr[data-row-key="1"]')!
    firstRow.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'End', bubbles: true, cancelable: true }),
    )
    expect(document.activeElement).toBe(container.querySelector('tbody tr[data-row-key="3"]'))
    dispose()
  })

  it('Home on a focused row jumps focus back to the first row', () => {
    const { container, dispose } = mount({ selectable: true })
    const lastRow = container.querySelector<HTMLElement>('tbody tr[data-row-key="3"]')!
    lastRow.focus()
    lastRow.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Home', bubbles: true, cancelable: true }),
    )
    expect(document.activeElement).toBe(container.querySelector('tbody tr[data-row-key="1"]'))
    dispose()
  })

  it('Shift+ArrowDown extends selection to the next row, same as a shift-click', () => {
    const { container, table, dispose } = mount({ selectable: true })
    const firstRow = container.querySelector<HTMLElement>('tbody tr[data-row-key="1"]')!
    firstRow.focus()
    table.selection.toggle(ROWS[0]) // anchor = Alice
    firstRow.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'ArrowDown',
        shiftKey: true,
        bubbles: true,
        cancelable: true,
      }),
    )
    expect(
      table.selection
        .rows()
        .map((r) => r.name)
        .sort(),
    ).toEqual(['Alice', 'Bob'])
    dispose()
  })

  it('Shift+ArrowDown/End select nothing when rows are only clickable, not selectable', () => {
    const { container, table, dispose } = mount({ onRowClick: () => {} })
    const firstRow = container.querySelector<HTMLElement>('tbody tr[data-row-key="1"]')!
    firstRow.focus()
    for (const key of ['ArrowDown', 'End'])
      (document.activeElement as HTMLElement).dispatchEvent(
        new KeyboardEvent('keydown', { key, shiftKey: true, bubbles: true, cancelable: true }),
      )
    expect(document.activeElement).toBe(container.querySelector('tbody tr[data-row-key="3"]'))
    expect(table.selection.rows()).toEqual([])
    dispose()
  })

  it('Shift+ArrowDown from a group header selects the row it lands on', () => {
    const { container, table, dispose } = mount({ selectable: true, defaultGroupsCollapsed: false })
    table.group.toggle('dept')
    const groupRow = container.querySelector<HTMLElement>('.dt-group-row[data-gkey="Eng"]')!
    groupRow.focus()
    groupRow.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'ArrowDown',
        shiftKey: true,
        bubbles: true,
        cancelable: true,
      }),
    )
    expect(table.selection.rows().map((r) => r.name)).toEqual(['Alice'])
    dispose()
  })

  it('Home on the first row leaves the key to the page', () => {
    const { container, dispose } = mount({ selectable: true })
    const firstRow = container.querySelector<HTMLElement>('tbody tr[data-row-key="1"]')!
    firstRow.focus()
    const notPrevented = firstRow.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Home', bubbles: true, cancelable: true }),
    )
    expect(notPrevented).toBe(true)
    dispose()
  })

  it('Shift+Home on the first row leaves the selection unchanged', () => {
    const { container, table, dispose } = mount({ selectable: true })
    const firstRow = container.querySelector<HTMLElement>('tbody tr[data-row-key="1"]')!
    firstRow.focus()
    table.selection.toggle(ROWS[0])
    firstRow.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Home',
        shiftKey: true,
        bubbles: true,
        cancelable: true,
      }),
    )
    expect(table.selection.rows().map((r) => r.name)).toEqual(['Alice'])
    dispose()
  })

  it('adds no empty column when grouped: the group header spans the data columns', () => {
    const { container, table, dispose } = mount()
    table.group.toggle('dept')
    const headers = container.querySelectorAll('thead th').length
    expect(container.querySelector('.dt-group-td')!.getAttribute('colspan')).toBe(String(headers))
    ;(container.querySelector('.dt-group-toggle') as HTMLElement).click()
    const row = container.querySelector('tbody tr:not(.dt-group-row):not(.dt-agg-row)')!
    expect(row.querySelector('td')!.textContent).not.toBe('')
    dispose()
  })

  it('collapsing a group via Enter does not drop DOM focus (group rows keep stable identity)', () => {
    const { container, table, dispose } = mount({ defaultGroupsCollapsed: false })
    table.group.toggle('dept')
    const toggle = container.querySelector<HTMLElement>(
      '.dt-group-row[data-gkey="Eng"] .dt-group-toggle',
    )!
    toggle.focus()
    toggle.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }),
    )
    // Same DOM node, now representing the collapsed group — still focused, not fallen back to
    // <body> (which a full remount, e.g. from a reference-keyed `<For>`, would cause).
    expect(document.activeElement).toBe(toggle)
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    dispose()
  })
})

describe('TableBody — row identity across setData (getRowId)', () => {
  const refetch = () => ROWS.map((r) => ({ ...r }))

  it('keeps DOM focus on the focused row when setData replaces its object', async () => {
    const { container, table, dispose } = mount({ onRowClick: () => {}, getRowId: (r) => r.id })
    const second = () => container.querySelectorAll<HTMLElement>('tbody tr.dt-tr')[1]
    second().focus()
    second().dispatchEvent(new FocusEvent('focusin', { bubbles: true }))
    table.setData(refetch())
    await Promise.resolve()
    expect(document.activeElement).toBe(second())
    expect(second().tabIndex).toBe(0)
    dispose()
  })

  it('marks the current row matched by id after setData', () => {
    const { container, table, dispose } = mount({
      getRowId: (r) => r.id,
      currentRow: () => ROWS[1],
    })
    table.setData(refetch())
    const marked = container.querySelectorAll('tbody tr[aria-current="true"]')
    expect([...marked].map((tr) => tr.textContent)).toEqual([
      container.querySelectorAll('tbody tr.dt-tr')[1].textContent,
    ])
    dispose()
  })
})

describe('TableBody — keyboard navigation across pages', () => {
  it('ArrowDown at the last row of a page crosses into the next page and updates pagination.page', () => {
    const { container, table, dispose } = mount({
      selectable: true,
      initialViewState: { pageSize: 2 },
    })
    const row2 = container.querySelector<HTMLElement>('tbody tr[data-row-key="2"]')! // last on page 1
    row2.focus()
    row2.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }),
    )
    expect(table.pagination.page()).toBe(2)
    expect(document.activeElement).toBe(container.querySelector('tbody tr[data-row-key="3"]'))
    dispose()
  })

  it('ArrowUp at the first row of a page crosses into the previous page, focusing its last row', () => {
    const { container, table, dispose } = mount({
      selectable: true,
      initialViewState: { pageSize: 2 },
    })
    table.pagination.setPage(2)
    const row3 = container.querySelector<HTMLElement>('tbody tr[data-row-key="3"]')! // first on page 2
    row3.focus()
    row3.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true, cancelable: true }),
    )
    expect(table.pagination.page()).toBe(1)
    expect(document.activeElement).toBe(container.querySelector('tbody tr[data-row-key="2"]'))
    dispose()
  })

  it('ArrowDown does nothing at the last row of the last page (no page to cross into)', () => {
    const { container, table, dispose } = mount({
      selectable: true,
      initialViewState: { pageSize: 2 },
    })
    table.pagination.setPage(2)
    const row3 = container.querySelector<HTMLElement>('tbody tr[data-row-key="3"]')!
    row3.focus()
    row3.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }),
    )
    expect(table.pagination.page()).toBe(2)
    expect(document.activeElement).toBe(row3)
    dispose()
  })

  it("ArrowUp on page 1's first row leaves the key to the page", () => {
    const { container, dispose } = mount({ selectable: true, initialViewState: { pageSize: 2 } })
    const row1 = container.querySelector<HTMLElement>('tbody tr[data-row-key="1"]')!
    row1.focus()
    const notPrevented = row1.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true, cancelable: true }),
    )
    expect(notPrevented).toBe(true)
    dispose()
  })

  it('plain Home/End stay scoped to the current page', () => {
    const { container, table, dispose } = mount({
      selectable: true,
      initialViewState: { pageSize: 2 },
    })
    const row1 = container.querySelector<HTMLElement>('tbody tr[data-row-key="1"]')!
    row1.focus()
    row1.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'End', bubbles: true, cancelable: true }),
    )
    expect(table.pagination.page()).toBe(1)
    expect(document.activeElement).toBe(container.querySelector('tbody tr[data-row-key="2"]'))
    dispose()
  })

  it('Ctrl+End jumps to the true last row across all pages', () => {
    const { container, table, dispose } = mount({
      selectable: true,
      initialViewState: { pageSize: 2 },
    })
    const row1 = container.querySelector<HTMLElement>('tbody tr[data-row-key="1"]')!
    row1.focus()
    row1.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'End',
        ctrlKey: true,
        bubbles: true,
        cancelable: true,
      }),
    )
    expect(table.pagination.page()).toBe(2)
    expect(document.activeElement).toBe(container.querySelector('tbody tr[data-row-key="3"]'))
    dispose()
  })

  it('Cmd+Home (metaKey) jumps to the true first row across all pages', () => {
    const { container, table, dispose } = mount({
      selectable: true,
      initialViewState: { pageSize: 2 },
    })
    table.pagination.setPage(2)
    const row3 = container.querySelector<HTMLElement>('tbody tr[data-row-key="3"]')!
    row3.focus()
    row3.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Home',
        metaKey: true,
        bubbles: true,
        cancelable: true,
      }),
    )
    expect(table.pagination.page()).toBe(1)
    expect(document.activeElement).toBe(container.querySelector('tbody tr[data-row-key="1"]'))
    dispose()
  })

  it('Shift+ArrowDown across a page boundary also extends selection to the crossed-into row', () => {
    const { container, table, dispose } = mount({
      selectable: true,
      initialViewState: { pageSize: 2 },
    })
    const row2 = container.querySelector<HTMLElement>('tbody tr[data-row-key="2"]')!
    row2.focus()
    table.selection.toggle(ROWS[1]) // anchor = Bob
    row2.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'ArrowDown',
        shiftKey: true,
        bubbles: true,
        cancelable: true,
      }),
    )
    expect(
      table.selection
        .rows()
        .map((r) => r.name)
        .sort(),
    ).toEqual(['Bob', 'Clara'])
    dispose()
  })
})

describe('TableBody — focus.moveTo', () => {
  it('does not move real DOM focus by default', () => {
    const { container, table, dispose } = mount({ selectable: true })
    table.focus.moveTo(ROWS[2])
    expect(document.activeElement).not.toBe(container.querySelector('tbody tr[data-row-key="3"]'))
    dispose()
  })

  it('moves real DOM focus when passed { focus: true }', () => {
    const { container, table, dispose } = mount({ selectable: true })
    table.focus.moveTo(ROWS[2], { focus: true })
    expect(document.activeElement).toBe(container.querySelector('tbody tr[data-row-key="3"]'))
    dispose()
  })
})

describe('TableBody — header row Tab stop', () => {
  const cols: ColumnDef<Row>[] = [
    { key: 'name', label: 'Name' },
    { key: 'dept', label: 'Dept', sortable: false },
    { key: 'score', label: 'Score', type: 'number' },
  ]
  const tick = () => Promise.resolve()
  const tabStops = (c: HTMLElement) =>
    [...c.querySelectorAll<HTMLElement>('thead :is(button, input, a[href], [tabindex])')].filter(
      (el) => el.tabIndex === 0,
    )
  const sortOf = (c: HTMLElement, key: string) =>
    c.querySelector<HTMLElement>(`th[data-col-key="${key}"] button.dt-th-sort`)!
  const menuOf = (c: HTMLElement, key: string) =>
    c.querySelector<HTMLElement>(`th[data-col-key="${key}"] [data-col-menu]`)!
  const press = (el: HTMLElement, key: string) =>
    el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))

  it('is one Tab stop, on the first sort button', () => {
    const { container, dispose } = mount({ selectable: true, columns: cols })
    expect(tabStops(container)).toEqual([sortOf(container, 'name')])
    dispose()
  })

  it('moves with ArrowRight, Home and End', () => {
    const { container, dispose } = mount({ selectable: true, columns: cols })
    press(sortOf(container, 'name'), 'ArrowRight')
    expect(document.activeElement).toBe(menuOf(container, 'name'))
    // The non-sortable Dept label is skipped
    press(menuOf(container, 'name'), 'ArrowRight')
    expect(document.activeElement).toBe(menuOf(container, 'dept'))
    press(menuOf(container, 'dept'), 'Home')
    expect(document.activeElement).toBe(container.querySelector('thead .dt-check-cell > input'))
    press(document.activeElement as HTMLElement, 'End')
    expect(document.activeElement).toBe(menuOf(container, 'score'))
    expect(tabStops(container)).toEqual([menuOf(container, 'score')])
    dispose()
  })

  it('follows a moved column', async () => {
    const { container, table, dispose } = mount({ selectable: true, columns: cols })
    sortOf(container, 'score').focus()
    table.columns.move('score', 'name')
    await tick()
    expect(tabStops(container)).toEqual([sortOf(container, 'score')])
    // The arrows follow the new order
    press(sortOf(container, 'score'), 'ArrowLeft')
    expect(document.activeElement).toBe(container.querySelector('thead .dt-check-cell > input'))
    press(menuOf(container, 'score'), 'ArrowRight')
    expect(document.activeElement).toBe(sortOf(container, 'name'))
    dispose()
  })

  it('keeps the same column and part when the columns are replaced', async () => {
    const { container, table, dispose } = mount({ columns: cols })
    const old = menuOf(container, 'score')
    old.focus()
    table.columns.set(cols.map((c) => ({ ...c })))
    await tick()
    // New nodes: only the remembered key and part can give the stop back
    expect(menuOf(container, 'score')).not.toBe(old)
    expect(tabStops(container)).toEqual([menuOf(container, 'score')])
    dispose()
  })
})
