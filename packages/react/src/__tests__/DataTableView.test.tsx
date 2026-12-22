import { describe, it, expect, afterEach, vi } from 'vitest'
import { StrictMode, useState } from 'react'
import { render, cleanup, act } from '@testing-library/react'
import { useTableState } from '../useTableState'
import { DataTableView } from '../DataTableView'
import type { ColumnDef } from '../types'
import { LABELS_FR, type DataTableLabels } from '@vates/data-table-core'

interface Row {
  id: number
  name: string
  score: number
}

const COLS: ColumnDef<Row>[] = [
  { key: 'name', label: 'Name' },
  { key: 'score', label: 'Score', type: 'number' },
]

const ROWS: Row[] = [
  { id: 1, name: 'Alice', score: 90 },
  { id: 2, name: 'Bob', score: 60 },
]

afterEach(cleanup)

// Simulates a consumer that owns `useTableState` itself (for persistence, imperative
// selection control, etc.) and renders the built-in UI via `DataTableView` instead of
// `<DataTable>`. `onReady` hands the live table object out so tests can drive it exactly
// like external code (a persistence helper, a toolbar outside the table) would.
function Harness({
  onReady,
  selectable,
  labels,
}: {
  onReady: (table: ReturnType<typeof useTableState<Row>>) => void
  selectable?: boolean
  labels?: Partial<DataTableLabels>
}) {
  const table = useTableState(ROWS, COLS, { labels })
  onReady(table)
  return <DataTableView table={table} data={ROWS} columns={COLS} selectable={selectable} />
}

describe('DataTableView', () => {
  it('U31: announces the row count and page in a polite status region', () => {
    let table!: ReturnType<typeof useTableState<Row>>
    const { getByRole } = render(<Harness onReady={(t) => (table = t)} />)
    const status = getByRole('status')
    expect(status.textContent).toBe('2 / 2 rows')
    act(() => table.search.setQuery('ali'))
    expect(status.textContent).toBe('1 / 2 rows')
    act(() => table.search.setQuery('zzz'))
    expect(status.textContent).toBe('No matching rows')
    act(() => {
      table.search.setQuery('')
      table.pagination.setPageSize(1)
    })
    expect(status.textContent).toBe('2 / 2 rows, Page 1 of 2')
  })

  it('renders the built-in table UI from an externally-owned table', () => {
    const { getByText } = render(<Harness onReady={() => {}} />)
    expect(getByText('Alice')).toBeTruthy()
    expect(getByText('Bob')).toBeTruthy()
  })

  it('reflects external mutations to the table object (e.g. from a persistence helper)', () => {
    let table: ReturnType<typeof useTableState<Row>> | undefined
    const { getAllByText } = render(
      <Harness
        onReady={(t) => {
          table = t
        }}
      />,
    )
    // Acts on the table object directly, exactly as usePersistedView/useUrlView would after
    // decoding a stored/URL view — not through any DataTableView UI interaction.
    act(() => {
      table!.setViewState({ sorts: [{ key: 'score', dir: 'asc' }] })
    })
    // A single sorted column shows only the direction arrow, no index number.
    expect(getAllByText('↑').length).toBeGreaterThan(0)
    expect(table!.getViewState()).toEqual({ sorts: [{ key: 'score', dir: 'asc' }] })
  })

  it('supports imperative selection control from outside via the table object', () => {
    let table: ReturnType<typeof useTableState<Row>> | undefined
    render(
      <Harness
        onReady={(t) => {
          table = t
        }}
      />,
    )
    act(() => {
      table!.selection.toggle(ROWS[0])
    })
    expect(table!.selection.rows).toEqual([ROWS[0]])
    act(() => {
      table!.selection.clear()
    })
    expect(table!.selection.rows).toEqual([])
  })

  it('does not move real DOM focus by default', () => {
    let table: ReturnType<typeof useTableState<Row>> | undefined
    const { getByText } = render(
      <Harness
        selectable
        onReady={(t) => {
          table = t
        }}
      />,
    )
    act(() => {
      table!.focus.moveTo(ROWS[1])
    })
    expect(document.activeElement).not.toBe(getByText('Bob').closest('tr'))
  })

  it('moves real DOM focus when passed { focus: true }', () => {
    let table: ReturnType<typeof useTableState<Row>> | undefined
    const { getByText } = render(
      <Harness
        selectable
        onReady={(t) => {
          table = t
        }}
      />,
    )
    act(() => {
      table!.focus.moveTo(ROWS[1], { focus: true })
    })
    expect(document.activeElement).toBe(getByText('Bob').closest('tr'))
  })

  it('keeps DOM focus on a row that a refetch moves', () => {
    let table!: ReturnType<typeof useTableState<Row>>
    let setData!: (rows: Row[]) => void
    function Refetching({
      onReady,
    }: {
      onReady: (t: ReturnType<typeof useTableState<Row>>, set: (rows: Row[]) => void) => void
    }) {
      const [data, set] = useState(ROWS)
      const t = useTableState(data, COLS, { getRowId: (r) => r.id })
      onReady(t, set)
      return <DataTableView table={t} data={data} columns={COLS} selectable />
    }
    const { getByText, container } = render(
      <Refetching
        onReady={(t, set) => {
          table = t
          setData = set
        }}
      />,
    )
    act(() => table.focus.moveTo(ROWS[1], { focus: true }))
    expect(document.activeElement).toBe(getByText('Bob').closest('tr'))
    act(() => setData([...ROWS].reverse().map((r) => ({ ...r }))))
    expect(container.querySelector('tbody tr')!.textContent).toContain('Bob')
    expect(document.activeElement).toBe(getByText('Bob').closest('tr'))
  })
  it('exposes each sorted header direction as aria-sort', () => {
    let table: ReturnType<typeof useTableState<Row>> | undefined
    const { getByRole } = render(
      <Harness
        onReady={(t) => {
          table = t
        }}
      />,
    )
    act(() => {
      table!.setViewState({ sorts: [{ key: 'score', dir: 'desc' }] })
    })
    expect(getByRole('columnheader', { name: /Score/ }).getAttribute('aria-sort')).toBe(
      'descending',
    )
    expect(getByRole('columnheader', { name: /Name/ }).hasAttribute('aria-sort')).toBe(false)
  })

  it('names the select-all, group and row checkboxes', () => {
    let table: ReturnType<typeof useTableState<Row>> | undefined
    const { getByRole } = render(
      <Harness
        selectable
        onReady={(t) => {
          table = t
        }}
      />,
    )
    expect(getByRole('checkbox', { name: 'Select all' })).toBeTruthy()
    expect(getByRole('checkbox', { name: 'Select row Alice' })).toBeTruthy()
    act(() => {
      table!.setViewState({ groupBy: ['score'] })
    })
    expect(getByRole('checkbox', { name: 'Select group 90' })).toBeTruthy()
  })

  describe('selected only', () => {
    // A getter: each act re-renders the harness into a new table object
    const turnOn = (table: () => ReturnType<typeof useTableState<Row>>) => {
      act(() => table().selection.toggle(ROWS[1]))
      act(() => table().filter.setSelectedOnly(true))
    }

    it('shows a localized chip whose × is named for listing every row', () => {
      let table!: ReturnType<typeof useTableState<Row>>
      const { container } = render(<Harness onReady={(t) => (table = t)} labels={LABELS_FR} />)
      expect(container.querySelector('.dt-chip--selected-only')).toBeNull()
      turnOn(() => table)
      const chip = container.querySelector('.dt-chip--selected-only')!
      expect(chip.querySelector('.dt-chip-body')!.textContent).toBe('Sélection uniquement')
      const x = chip.querySelector<HTMLButtonElement>('.dt-chip-x')!
      expect(x.title).toBe('Afficher toutes les lignes')
      expect(x.getAttribute('aria-label')).toBe('Afficher toutes les lignes')
    })

    it('its × turns it off and moves focus to the neighbour chip', () => {
      let table!: ReturnType<typeof useTableState<Row>>
      const { container, getByLabelText } = render(<Harness onReady={(t) => (table = t)} />)
      act(() => table.sort.toggle('score'))
      turnOn(() => table)
      act(() =>
        container.querySelector<HTMLButtonElement>('.dt-chip--selected-only .dt-chip-x')!.click(),
      )
      expect(table.filter.selectedOnly).toBe(false)
      expect(document.activeElement).toBe(getByLabelText('Remove sort: Score'))
    })

    it('its × moves focus to the search box when it was the only chip', () => {
      let table!: ReturnType<typeof useTableState<Row>>
      const { container } = render(<Harness onReady={(t) => (table = t)} />)
      turnOn(() => table)
      act(() =>
        container.querySelector<HTMLButtonElement>('.dt-chip--selected-only .dt-chip-x')!.click(),
      )
      expect(document.activeElement).toBe(container.querySelector('.dt-search-input'))
    })

    it('shows Clear all for selected only alone, and Clear all turns it off', () => {
      let table!: ReturnType<typeof useTableState<Row>>
      const { queryByRole, getAllByRole } = render(<Harness onReady={(t) => (table = t)} />)
      const clearAll = () => queryByRole('button', { name: '× Clear all' })
      expect(clearAll()).toBeNull()
      turnOn(() => table)
      expect(getAllByRole('row')).toHaveLength(2) // header + Bob
      act(() => clearAll()!.click())
      expect(table.filter.selectedOnly).toBe(false)
      expect(clearAll()).toBeNull()
      expect(getAllByRole('row')).toHaveLength(3)
    })
  })
})

describe('DataTableView — header row Tab stop', () => {
  interface Row3 extends Row {
    dept: string
  }
  const COLS3: ColumnDef<Row3>[] = [
    { key: 'name', label: 'Name' },
    { key: 'dept', label: 'Dept', sortable: false },
    { key: 'score', label: 'Score', type: 'number' },
  ]
  const ROWS3: Row3[] = ROWS.map((r) => ({ ...r, dept: 'Eng' }))
  function Harness3({
    onReady = () => {},
  }: {
    onReady?: (table: ReturnType<typeof useTableState<Row3>>) => void
  }) {
    const table = useTableState(ROWS3, COLS3)
    onReady(table)
    return <DataTableView table={table} data={ROWS3} columns={COLS3} selectable />
  }
  const tick = () => act(() => Promise.resolve())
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
    const { container } = render(<Harness3 />)
    expect(tabStops(container)).toEqual([sortOf(container, 'name')])
  })

  it('moves with ArrowRight, Home and End', () => {
    const { container } = render(<Harness3 />)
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
  })

  it('follows a moved column', async () => {
    let table!: ReturnType<typeof useTableState<Row3>>
    const { container } = render(<Harness3 onReady={(t) => (table = t)} />)
    sortOf(container, 'score').focus()
    act(() => table.columns.move('score', 'name'))
    await tick()
    expect(tabStops(container)).toEqual([sortOf(container, 'score')])
    // The arrows follow the new order
    press(sortOf(container, 'score'), 'ArrowLeft')
    expect(document.activeElement).toBe(container.querySelector('thead .dt-check-cell > input'))
    press(menuOf(container, 'score'), 'ArrowRight')
    expect(document.activeElement).toBe(sortOf(container, 'name'))
  })

  it('moves one item per ArrowRight under StrictMode, and stops on unmount', () => {
    const { container, unmount } = render(
      <StrictMode>
        <Harness3 />
      </StrictMode>,
    )
    // A listener leaked by the first effect run would focus the same item a second time
    const focus = vi.spyOn(HTMLElement.prototype, 'focus')
    press(sortOf(container, 'name'), 'ArrowRight')
    expect(focus).toHaveBeenCalledTimes(1)
    focus.mockRestore()
    expect(document.activeElement).toBe(menuOf(container, 'name'))
    const menu = menuOf(container, 'name')
    const next = menuOf(container, 'dept')
    unmount()
    press(menu, 'ArrowRight')
    expect(next.tabIndex).toBe(-1)
  })
})

describe('DataTableView — U49: Esc in the search box', () => {
  function pressEsc(input: HTMLInputElement, init: KeyboardEventInit = {}) {
    let reachedDocument = false
    const spy = () => (reachedDocument = true)
    document.addEventListener('keydown', spy)
    const event = new KeyboardEvent('keydown', {
      key: 'Escape',
      bubbles: true,
      cancelable: true,
      ...init,
    })
    act(() => void input.dispatchEvent(event))
    document.removeEventListener('keydown', spy)
    return { prevented: event.defaultPrevented, reachedDocument }
  }

  function setup(query: string) {
    let table!: ReturnType<typeof useTableState<Row>>
    const { container } = render(<Harness onReady={(t) => (table = t)} />)
    // Set through the state, not typed: a query from setViewState must clear too
    act(() => table.search.setQuery(query))
    const input = container.querySelector<HTMLInputElement>('.dt-search-input')!
    input.focus()
    return { table: () => table, input }
  }

  it('clears a non-empty query, consumes the key and keeps focus', () => {
    const { table, input } = setup(' ')
    expect(pressEsc(input)).toEqual({ prevented: true, reachedDocument: false })
    expect(table().search.query).toBe('')
    expect(document.activeElement).toBe(input)
  })

  it('lets Esc through on an empty box', () => {
    const { input } = setup('')
    expect(pressEsc(input)).toEqual({ prevented: false, reachedDocument: true })
  })

  it('leaves the query alone while an IME composition is cancelled', () => {
    const { table, input } = setup('ali')
    expect(pressEsc(input, { isComposing: true })).toEqual({
      prevented: false,
      reachedDocument: true,
    })
    expect(table().search.query).toBe('ali')
  })
})
