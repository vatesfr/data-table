import { describe, it, expect, vi } from 'vitest'
import { createRoot, createSignal } from 'solid-js'
import { render } from 'solid-js/web'
import { DataTable } from '../DataTable'
import { DataTableView } from '../DataTableView'
import { createTableState } from '../createTableState'
import type { ColumnDef } from '../types'
import { stubMatchMedia } from '../../../core/src/__tests__/stubMatchMedia'

interface Row {
  id: number
  name: string
}

const COLS: ColumnDef<Row>[] = [{ key: 'name', label: 'Name' }]
const ROWS: Row[] = [
  { id: 1, name: 'Alice' },
  { id: 2, name: 'Bob' },
]

function rowNames(container: HTMLElement): string[] {
  return [...container.querySelectorAll('.dt-tr[data-proc-idx] .dt-td')].map(
    (td) => td.textContent ?? '',
  )
}

describe('DataTable', () => {
  it('U31: announces the row count and page in a polite status region', () => {
    const container = document.createElement('div')
    let table!: ReturnType<typeof createTableState<Row>>
    const dispose = createRoot((d) => {
      table = createTableState(ROWS, COLS)
      render(() => <DataTableView table={table} />, container)
      return d
    })
    const status = () => container.querySelector('[role="status"]')?.textContent
    expect(status()).toBe('2 / 2 rows')
    table.search.setQuery('ali')
    expect(status()).toBe('1 / 2 rows')
    table.search.setQuery('zzz')
    expect(status()).toBe('No matching rows')
    table.search.setQuery('')
    table.pagination.setPageSize(1)
    expect(status()).toBe('2 / 2 rows, Page 1 of 2')
    dispose()
  })

  it('U30: removing a chip focuses the next chip, else the previous one, else the search box', () => {
    const container = document.createElement('div')
    document.body.appendChild(container)
    const dispose = createRoot((d) => {
      const table = createTableState(ROWS, [...COLS, { key: 'id', label: 'Id' }], {
        initialViewState: {
          sorts: [
            { key: 'name', dir: 'asc' },
            { key: 'id', dir: 'asc' },
          ],
        },
      })
      render(() => <DataTableView table={table} />, container)
      return d
    })
    const x = (label: string) =>
      container.querySelector<HTMLButtonElement>(`[aria-label="Remove sort: ${label}"]`)!
    x('Name').click()
    expect(document.activeElement).toBe(x('Id'))
    x('Id').click()
    expect(document.activeElement).toBe(container.querySelector('.dt-search-input'))
    dispose()
    container.remove()
  })

  it('accepts columns built inline, a new array on every read', () => {
    const container = document.createElement('div')
    const dispose = createRoot((d) => {
      render(
        () => <DataTable data={ROWS} columns={[...COLS, { key: 'id', label: 'Id' }]} />,
        container,
      )
      return d
    })
    expect(container.textContent).toContain('Alice')
    dispose()
  })

  it('names a row checkbox after the first column with text, skipping a picture column', () => {
    const container = document.createElement('div')
    const cols: ColumnDef<Row>[] = [{ key: 'avatar', label: 'Avatar', value: () => null }, ...COLS]
    const dispose = createRoot((d) => {
      render(() => <DataTable data={ROWS} columns={cols} selectable />, container)
      return d
    })
    const names = [...container.querySelectorAll('input[type="checkbox"]')].map((c) =>
      c.getAttribute('aria-label'),
    )
    expect(names).toContain('Select row Alice')
    dispose()
  })

  it('renders the given columns and rows with no createTableState/DataTableView wiring needed', () => {
    const container = document.createElement('div')
    document.body.appendChild(container)
    const dispose = createRoot((d) => {
      render(() => <DataTable data={ROWS} columns={COLS} />, container)
      return d
    })
    expect(container.querySelector('.dt-th')?.textContent).toContain('Name')
    expect(rowNames(container)).toEqual(['Alice', 'Bob'])
    dispose()
  })

  it('moves focus to the search box when a clear button removes itself', () => {
    const container = document.createElement('div')
    document.body.appendChild(container)
    const dispose = createRoot((d) => {
      render(() => <DataTable data={ROWS} columns={COLS} />, container)
      return d
    })
    const search = container.querySelector<HTMLInputElement>('.dt-search-input')!
    const type = (q: string) => {
      search.value = q
      search.dispatchEvent(new Event('input', { bubbles: true }))
    }
    const clickButton = (name: string) => {
      const btn = [...container.querySelectorAll<HTMLButtonElement>('button')].find(
        (b) => b.textContent === name || b.getAttribute('aria-label') === name,
      )!
      btn.focus()
      btn.click()
    }
    for (const name of ['× Clear all', 'Clear search', 'Clear search and filters']) {
      type('zzz')
      clickButton(name)
      expect(document.activeElement).toBe(search)
    }
    dispose()
  })

  it('shows Clear all for selected only alone, and Clear all turns it off', () => {
    const container = document.createElement('div')
    document.body.appendChild(container)
    let table!: ReturnType<typeof createTableState<Row>>
    const dispose = createRoot((d) => {
      table = createTableState(ROWS, COLS)
      render(() => <DataTableView table={table} />, container)
      return d
    })
    const clearAll = () =>
      [...container.querySelectorAll<HTMLButtonElement>('button')].find(
        (b) => b.textContent === '× Clear all',
      )
    table.selection.toggle(ROWS[1])
    expect(clearAll()).toBeUndefined()
    table.filter.setSelectedOnly(true)
    expect(rowNames(container)).toEqual(['Bob'])
    clearAll()!.click()
    expect(table.filter.selectedOnly()).toBe(false)
    expect(rowNames(container)).toEqual(['Alice', 'Bob'])
    expect(clearAll()).toBeUndefined()
    dispose()
  })

  it('moves focus to the first toolbar button after Clear all when search is hidden', () => {
    const container = document.createElement('div')
    document.body.appendChild(container)
    const cols: ColumnDef<Row>[] = [...COLS, { key: 'id', label: 'Id' }]
    const dispose = createRoot((d) => {
      render(
        () => (
          <DataTable
            data={ROWS}
            columns={cols}
            showSearch={false}
            initialViewState={{ sorts: [{ key: 'name', dir: 'asc' }] }}
          />
        ),
        container,
      )
      return d
    })
    container.querySelector<HTMLElement>('th[data-col-key="name"]')!.click()
    const clearAll = [...container.querySelectorAll<HTMLButtonElement>('button')].find(
      (b) => b.textContent === '× Clear all',
    )!
    clearAll.focus()
    clearAll.click()
    expect(document.activeElement).toBe(container.querySelector('button'))
    dispose()
  })

  it('names the pagination buttons from the labels', () => {
    const container = document.createElement('div')
    document.body.appendChild(container)
    const dispose = createRoot((d) => {
      render(
        () => <DataTable data={ROWS} columns={COLS} initialViewState={{ pageSize: 1 }} />,
        container,
      )
      return d
    })
    const names = [...container.querySelectorAll('.dt-page-btn')].map((b) =>
      b.getAttribute('aria-label'),
    )
    expect(names).toEqual(['First page', 'Previous page', 'Next page', 'Last page'])
    dispose()
  })

  it('hides the pager when no page size would split the rows into pages', () => {
    const container = document.createElement('div')
    const dispose = createRoot((d) => {
      render(
        () => <DataTable data={ROWS} columns={COLS} initialViewState={{ pageSize: 10 }} />,
        container,
      )
      return d
    })
    expect(container.querySelector('.dt-pagination')).toBeNull()
    dispose()
  })

  it('shows only the rows-per-page select when every row fits on one page', () => {
    const rows = Array.from({ length: 12 }, (_, i) => ({ id: i + 1, name: `Row ${i + 1}` }))
    const container = document.createElement('div')
    const dispose = createRoot((d) => {
      render(
        () => <DataTable data={rows} columns={COLS} initialViewState={{ pageSize: 20 }} />,
        container,
      )
      return d
    })
    expect(container.querySelector('.dt-pagination select')).not.toBeNull()
    expect(container.querySelector('.dt-page-btn')).toBeNull()
    expect(container.querySelector('.dt-page-info')).toBeNull()
    dispose()
  })

  // U27: picking a larger size hid the whole pager, and the starting size with it
  it('keeps the pager and the starting page size after picking a larger one', () => {
    const rows = Array.from({ length: 7 }, (_, i) => ({ id: i + 1, name: `Row ${i + 1}` }))
    const container = document.createElement('div')
    const dispose = createRoot((d) => {
      render(
        () => <DataTable data={rows} columns={COLS} initialViewState={{ pageSize: 5 }} />,
        container,
      )
      return d
    })
    const select = container.querySelector<HTMLSelectElement>('.dt-pagination select')!
    select.value = '10'
    select.dispatchEvent(new Event('change', { bubbles: true }))
    const after = container.querySelector<HTMLSelectElement>('.dt-pagination select')
    expect(after).not.toBeNull()
    expect([...after!.options].map((o) => o.value)).toEqual(['5', '10', '20', '50', '100'])
    dispose()
  })

  it('names the rows-per-page select after its visible label', () => {
    const container = document.createElement('div')
    const dispose = createRoot((d) => {
      render(
        () => <DataTable data={ROWS} columns={COLS} initialViewState={{ pageSize: 1 }} />,
        container,
      )
      return d
    })
    const select = container.querySelector('select')!
    expect(select.labels[0]?.textContent).toMatch(/^Rows per page:/)
    dispose()
  })

  it('tracks reactive data/columns props with no manual sync effect from the consumer', () => {
    const container = document.createElement('div')
    document.body.appendChild(container)
    const [rows, setRows] = createSignal(ROWS)
    const dispose = createRoot((d) => {
      render(() => <DataTable data={rows()} columns={COLS} />, container)
      return d
    })
    expect(rowNames(container)).toEqual(['Alice', 'Bob'])
    setRows([...ROWS, { id: 3, name: 'Clara' }])
    expect(rowNames(container)).toEqual(['Alice', 'Bob', 'Clara'])
    dispose()
  })

  it('fires onSelectionChange, with no need to hold onto a TableState to observe it', () => {
    const container = document.createElement('div')
    document.body.appendChild(container)
    const onSelectionChange = vi.fn()
    const dispose = createRoot((d) => {
      render(
        () => (
          <DataTable data={ROWS} columns={COLS} selectable onSelectionChange={onSelectionChange} />
        ),
        container,
      )
      return d
    })
    const checkbox = container.querySelector<HTMLInputElement>(
      '.dt-tr[data-proc-idx] input[type="checkbox"]',
    )!
    checkbox.click()
    expect(onSelectionChange).toHaveBeenCalledWith([ROWS[0]])
    dispose()
  })

  it('hides the Sort toolbar button entirely when every column is sortable: false', () => {
    const container = document.createElement('div')
    document.body.appendChild(container)
    const cols: ColumnDef<Row>[] = [{ key: 'name', label: 'Name', sortable: false }]
    const dispose = createRoot((d) => {
      render(() => <DataTable data={ROWS} columns={cols} />, container)
      return d
    })
    const sortBtn = [...container.querySelectorAll('.dt-btn')].find(
      (btn) => btn.textContent === 'Sort',
    )
    expect(sortBtn).toBeUndefined()
    dispose()
  })

  it('hides the Filter toolbar button entirely when every column is filterable: false', () => {
    const container = document.createElement('div')
    document.body.appendChild(container)
    const cols: ColumnDef<Row>[] = [{ key: 'name', label: 'Name', filterable: false }]
    const dispose = createRoot((d) => {
      render(() => <DataTable data={ROWS} columns={cols} />, container)
      return d
    })
    const filterBtn = [...container.querySelectorAll('.dt-btn')].find(
      (btn) => btn.textContent === 'Filter',
    )
    expect(filterBtn).toBeUndefined()
    dispose()
  })

  it('hides the Columns toolbar button when showColumns is false', () => {
    const container = document.createElement('div')
    document.body.appendChild(container)
    const cols: ColumnDef<Row>[] = [
      { key: 'name', label: 'Name' },
      { key: 'id', label: 'Id' },
    ]
    const dispose = createRoot((d) => {
      render(() => <DataTable data={ROWS} columns={cols} showColumns={false} />, container)
      return d
    })
    const colsBtn = [...container.querySelectorAll('.dt-btn')].find(
      (btn) => btn.textContent === 'Columns',
    )
    expect(colsBtn).toBeUndefined()
    dispose()
  })

  it('hides the Columns toolbar button entirely when there are fewer than 2 columns', () => {
    const container = document.createElement('div')
    document.body.appendChild(container)
    const dispose = createRoot((d) => {
      render(() => <DataTable data={ROWS} columns={COLS} />, container)
      return d
    })
    const colsBtn = [...container.querySelectorAll('.dt-btn')].find(
      (btn) => btn.textContent === 'Columns',
    )
    expect(colsBtn).toBeUndefined()
    dispose()
  })

  it('hides the search box when showSearch is false', () => {
    const container = document.createElement('div')
    document.body.appendChild(container)
    const dispose = createRoot((d) => {
      render(() => <DataTable data={ROWS} columns={COLS} showSearch={false} />, container)
      return d
    })
    expect(container.querySelector('.dt-search-input')).toBeNull()
    dispose()
  })

  it('renders no toolbar when no control applies or for an initial view alone, and one for toolbarEnd, without a lone divider', () => {
    const BARE: ColumnDef<Row>[] = [
      { key: 'name', label: 'Name', sortable: false, filterable: false, groupable: false },
    ]
    const mountWith = (props: Partial<Parameters<typeof DataTable<Row>>[0]>) => {
      const container = document.createElement('div')
      document.body.appendChild(container)
      const dispose = createRoot((d) => {
        render(
          () => <DataTable data={ROWS} columns={BARE} showSearch={false} {...props} />,
          container,
        )
        return d
      })
      return { container, dispose }
    }
    const bare = mountWith({})
    expect(bare.container.querySelector('.dt-toolbar')).toBeNull()
    expect(bare.container.querySelector('.dt-active-bar')).not.toBeNull()
    const withEnd = mountWith({ toolbarEnd: <button>Share</button> })
    expect(withEnd.container.querySelector('.dt-toolbar-end')).not.toBeNull()
    expect(withEnd.container.querySelector('.dt-toolbar-divider')).toBeNull()
    // An initial view is what "Clear all" returns to: nothing to clear yet
    const initial = mountWith({ initialViewState: { searchQuery: 'a' } })
    expect(initial.container.querySelector('.dt-toolbar')).toBeNull()

    const sortOnly = mountWith({
      columns: [{ key: 'name', label: 'Name', filterable: false, groupable: false }],
    })
    expect(sortOnly.container.querySelector('.dt-toolbar')).not.toBeNull()
    expect(sortOnly.container.querySelector('.dt-toolbar-divider')).toBeNull()
    for (const m of [bare, withEnd, initial, sortOnly]) m.dispose()
  })

  it('renders toolbarEnd once, as the last child of the toolbar actions row', () => {
    const container = document.createElement('div')
    document.body.appendChild(container)
    let built = 0
    const shareButton = () => {
      built++
      return <button class="share">Share</button>
    }
    const dispose = createRoot((d) => {
      render(() => <DataTable data={ROWS} columns={COLS} toolbarEnd={shareButton()} />, container)
      return d
    })
    const end = container.querySelector('.dt-toolbar-actions > .dt-toolbar-end:last-child')
    expect(end?.querySelectorAll('.share')).toHaveLength(1)
    expect(built).toBe(1)
    dispose()
  })

  it('renders no toolbar-end wrapper when toolbarEnd is absent, and follows a reactive one', () => {
    const container = document.createElement('div')
    document.body.appendChild(container)
    const [show, setShow] = createSignal(false)
    const dispose = createRoot((d) => {
      render(
        () => (
          <DataTable
            data={ROWS}
            columns={COLS}
            toolbarEnd={show() ? <button class="share">Share</button> : undefined}
          />
        ),
        container,
      )
      return d
    })
    expect(container.querySelector('.dt-toolbar-end')).toBeNull()
    setShow(true)
    expect(container.querySelector('.dt-toolbar-end .share')).not.toBeNull()
    setShow(false)
    expect(container.querySelector('.dt-toolbar-end')).toBeNull()
    dispose()
  })

  it('moves toolbarEnd before the search box on a phone, so it ends the first line', () => {
    const restore = stubMatchMedia(true)
    const container = document.createElement('div')
    document.body.appendChild(container)
    const dispose = createRoot((d) => {
      render(
        () => (
          <DataTable data={ROWS} columns={COLS} toolbarEnd={<button class="share">Share</button>} />
        ),
        container,
      )
      return d
    })
    const end = container.querySelector('.dt-toolbar-end')!
    const search = container.querySelector('.dt-search-wrap')!
    expect(end.compareDocumentPosition(search) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(container.querySelector('.dt-toolbar-divider')).toBeNull()
    dispose()
    restore()
  })
})

describe('DataTable — filter values through the column format', () => {
  interface Item {
    id: number
    code: string
    price: number
  }
  const ITEM_COLS: ColumnDef<Item>[] = [
    { key: 'code', label: 'Code', format: (v) => String(v).toUpperCase() },
    {
      key: 'price',
      label: 'Price',
      type: 'number',
      format: (v) => `$${Number(v).toLocaleString('en-US')}`,
    },
  ]
  const ITEMS: Item[] = [
    { id: 1, code: 'ab', price: 1500 },
    { id: 2, code: 'cd', price: 90000 },
  ]

  it('shows chips and checklist values as the column formats them', () => {
    const container = document.createElement('div')
    document.body.appendChild(container)
    const dispose = createRoot((d) => {
      render(
        () => (
          <DataTable
            data={ITEMS}
            columns={ITEM_COLS}
            initialViewState={{
              filters: { code: ['ab'] },
              rangeFilters: { price: { min: '1000', max: '' } },
            }}
          />
        ),
        container,
      )
      return d
    })
    const chips = [...container.querySelectorAll('.dt-chip-body')].map((b) => b.textContent)
    expect(chips).toContain('Code: AB')
    expect(chips).toContain('Price: ≥ $1,000')
    const filterBtn = [...container.querySelectorAll('button')].find(
      (b) => b.textContent === 'Filter',
    )!
    filterBtn.click()
    const codeCol = container.querySelector<HTMLElement>('[data-filter-col-key="code"]')!
    codeCol.click()
    const labels = [...container.querySelectorAll('.dt-filter-list .dt-flex1')].map(
      (s) => s.textContent,
    )
    expect(labels).toEqual(['AB', 'CD'])
    dispose()
    container.remove()
  })

  describe('checklist chip in All mode', () => {
    interface GameRow {
      id: number
      tags: string[]
    }
    const TAG_COLS: ColumnDef<GameRow>[] = [{ key: 'tags', label: 'Tags' }]
    const TAG_ROWS: GameRow[] = [
      { id: 1, tags: ['Action', 'RPG'] },
      { id: 2, tags: ['Action'] },
    ]
    const view = (filterModes?: Record<string, 'and' | 'or'>) => ({
      filters: { tags: ['Action', 'RPG'] },
      filterModes,
    })
    function chipText(filterModes?: Record<string, 'and' | 'or'>): string | undefined {
      const container = document.createElement('div')
      const dispose = createRoot((d) => {
        render(
          () => (
            <DataTable data={TAG_ROWS} columns={TAG_COLS} initialViewState={view(filterModes)} />
          ),
          container,
        )
        return d
      })
      const text = [...container.querySelectorAll('.dt-chip-body')]
        .map((b) => b.textContent)
        .find((t) => t?.startsWith('Tags:'))
      dispose()
      return text
    }

    it('joins the values with & in All mode, with a comma in Any mode', () => {
      expect(chipText({ tags: 'and' })).toBe('Tags: Action & RPG')
      expect(chipText()).toBe('Tags: Action, RPG')
    })
  })
})

describe('DataTable — filter checklist counts', () => {
  it('formats them with the formatCount label', () => {
    const container = document.createElement('div')
    document.body.appendChild(container)
    const dispose = createRoot((d) => {
      render(
        () => <DataTable data={ROWS} columns={COLS} labels={{ formatCount: (n) => `#${n}` }} />,
        container,
      )
      return d
    })
    ;[...container.querySelectorAll<HTMLButtonElement>('button')]
      .find((b) => b.textContent?.startsWith('Filter'))!
      .click()
    const counts = [...document.querySelectorAll('.dt-filter-count')].map((c) => c.textContent)
    expect(counts.length).toBeGreaterThan(0)
    expect(counts.every((c) => /^#\d+$/.test(c ?? ''))).toBe(true)
    dispose()
  })
})

describe('DataTable — currentRow', () => {
  it('marks the current row with aria-current and dt-tr--current, following the prop', () => {
    const container = document.createElement('div')
    document.body.appendChild(container)
    const [current, setCurrent] = createSignal<Row | null>(ROWS[1])
    const dispose = createRoot((d) => {
      render(() => <DataTable data={ROWS} columns={COLS} currentRow={current()} />, container)
      return d
    })
    const marked = () =>
      [...container.querySelectorAll('tbody tr[aria-current="true"]')].map((tr) => tr.textContent)
    expect(marked()).toEqual(['Bob'])
    expect(container.querySelector('.dt-tr--current')?.textContent).toBe('Bob')
    setCurrent(ROWS[0])
    expect(marked()).toEqual(['Alice'])
    setCurrent(null)
    expect(marked()).toEqual([])
    expect(container.querySelector('.dt-tr--current')).toBeNull()
    dispose()
  })

  it('adds rowClass after the built-in row classes, following the prop', () => {
    const container = document.createElement('div')
    document.body.appendChild(container)
    const [expiredName, setExpiredName] = createSignal('Bob')
    const dispose = createRoot((d) => {
      render(
        () => (
          <DataTable
            data={ROWS}
            columns={COLS}
            currentRow={ROWS[1]}
            rowClass={(r) => (r.name === expiredName() ? 'is-expired dimmed' : undefined)}
          />
        ),
        container,
      )
      return d
    })
    const classes = () =>
      [...container.querySelectorAll('tbody tr.dt-tr')].map((tr) => [...tr.classList])
    expect(classes()).toEqual([
      ['dt-tr'],
      ['dt-tr', 'dt-tr--odd', 'dt-tr--current', 'is-expired', 'dimmed'],
    ])
    setExpiredName('Alice')
    expect(classes()).toEqual([
      ['dt-tr', 'is-expired', 'dimmed'],
      ['dt-tr', 'dt-tr--odd', 'dt-tr--current'],
    ])
    dispose()
  })
})

// U26: a column search matching nothing left the panel blank, or a section heading over nothing
describe('DataTable — column search with no match', () => {
  it.each(['Columns', 'Group', 'Sort', 'Filter'])('%s says no column matches', (dropdown) => {
    const container = document.createElement('div')
    document.body.appendChild(container)
    const cols: ColumnDef<Row>[] = [
      { key: 'name', label: 'Name', groupable: true },
      { key: 'id', label: 'Id', type: 'number' },
    ]
    const dispose = createRoot((d) => {
      render(() => <DataTable data={ROWS} columns={cols} />, container)
      return d
    })
    ;[...container.querySelectorAll<HTMLButtonElement>('button')]
      .find((b) => b.textContent === dropdown)!
      .click()
    const search = container.querySelector<HTMLInputElement>('input[data-dd-search]')!
    const type = (v: string) => {
      search.value = v
      search.dispatchEvent(new Event('input', { bubbles: true }))
    }
    type('zzzz')
    expect(container.querySelector('[data-dd-no-match]')?.textContent).toBe('No matching columns')
    type('nam')
    expect(container.querySelector('[data-dd-no-match]')).toBeNull()
    dispose()
    container.remove()
  })
})

describe('DataTable — filter values', () => {
  it('reads filter checklist values only while their filter pane is open', () => {
    const container = document.createElement('div')
    document.body.appendChild(container)
    let reads = 0
    // Hidden, so cell rendering doesn't read it; first filterable, so the pane opens on it
    const cols: ColumnDef<Row>[] = [
      { key: 'tag', label: 'Tag', value: (r) => (reads++, `t${r.id}`) },
      ...COLS,
    ]
    const [data, setData] = createSignal(ROWS)
    const dispose = createRoot((d) => {
      render(
        () => (
          <DataTable data={data()} columns={cols} initialViewState={{ visibleCols: ['name'] }} />
        ),
        container,
      )
      return d
    })
    setData(ROWS.map((r) => ({ ...r })))
    expect(reads).toBe(0)
    ;[...container.querySelectorAll('button')].find((b) => b.textContent === 'Filter')!.click()
    expect(reads).toBeGreaterThan(0)
    dispose()
    container.remove()
  })

  it('names the empty value of a single-value column in its chip and checklist, not an open bound', () => {
    const container = document.createElement('div')
    document.body.appendChild(container)
    const cols: ColumnDef<Row>[] = [
      { key: 'status', label: 'Status', value: (r) => [null, 'Finished', 'Abandoned'][r.id - 1] },
      { key: 'rank', label: 'Rank', type: 'number', value: (r) => r.id },
    ]
    const dispose = render(
      () => (
        <DataTable
          data={[1, 2, 3].map((id) => ({ id, name: `N${id}` }))}
          columns={cols}
          initialViewState={{
            excludeFilters: { status: ['Finished', 'Abandoned'] },
            rangeFilters: { rank: { min: '', max: '2' } },
          }}
        />
      ),
      container,
    )
    const chips = [...container.querySelectorAll<HTMLButtonElement>('.dt-chip-body')]
    expect(chips.map((el) => el.textContent)).toEqual(['Status: (none)', 'Rank: ≤ 2'])
    chips[0].click()
    expect(
      [...container.querySelectorAll('.dt-filter-list .dt-dd-item .dt-flex1')].map(
        (el) => el.textContent,
      ),
    ).toEqual(['(none)', 'Abandoned', 'Finished'])
    // The filter still holds the raw value: saved views and links keep working
    expect(container.querySelector('[data-dd-value-row]')!.getAttribute('data-value')).toBe('')
    dispose()
    container.remove()
  })
})
