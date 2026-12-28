import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, cleanup, fireEvent, screen } from '@testing-library/react'
import { DataTable } from '../DataTable'
import type { ColumnDef } from '../types'
import { LABELS_FR } from '@vates/data-table-core'
import { stubMatchMedia } from '../../../core/src/__tests__/stubMatchMedia'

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

describe('DataTable — row checkbox name', () => {
  it('comes from the first column with text, skipping a picture column', () => {
    const { getByRole } = render(
      <DataTable
        data={ROWS}
        columns={[{ key: 'avatar', label: 'Avatar', value: () => null }, ...COLS]}
        selectable
      />,
    )
    expect(getByRole('checkbox', { name: 'Select row Alice' })).toBeTruthy()
  })
})

describe('DataTable — checkbox cells as hit areas', () => {
  const ROWS3: Row[] = [...ROWS, { id: 3, name: 'Clara', score: 75 }]
  const cellOf = (name: string) => screen.getByRole('checkbox', { name }).closest('.dt-check-cell')!

  it("a click anywhere in a row's checkbox cell toggles it; shift-click selects the range", () => {
    const onSelectionChange = vi.fn()
    const onRowClick = vi.fn()
    render(
      <DataTable
        data={ROWS3}
        columns={COLS}
        selectable
        onSelectionChange={onSelectionChange}
        onRowClick={onRowClick}
      />,
    )
    fireEvent.click(cellOf('Select row Alice'))
    fireEvent.click(cellOf('Select row Clara'), { shiftKey: true })
    expect(onSelectionChange).toHaveBeenLastCalledWith(ROWS3)
    expect(onRowClick).not.toHaveBeenCalled()
  })

  it("the select-all checkbox's cell selects all", () => {
    const onSelectionChange = vi.fn()
    render(
      <DataTable data={ROWS} columns={COLS} selectable onSelectionChange={onSelectionChange} />,
    )
    fireEvent.click(cellOf('Select all'))
    expect(onSelectionChange).toHaveBeenLastCalledWith(ROWS)
  })

  it("a group header's checkbox cell selects the group without collapsing it", () => {
    const onSelectionChange = vi.fn()
    render(
      <DataTable
        data={ROWS}
        columns={COLS.map((c) => ({ ...c, groupable: true }))}
        selectable
        defaultGroupsCollapsed={false}
        initialViewState={{ groupBy: ['name'] }}
        onSelectionChange={onSelectionChange}
      />,
    )
    const cell = cellOf('Select group Alice')
    const toggle = cell.closest('tr')!.querySelector('.dt-group-toggle')!
    fireEvent.click(cell)
    expect(onSelectionChange).toHaveBeenLastCalledWith([ROWS[0]])
    expect(toggle.getAttribute('aria-expanded')).toBe('true')
  })
})

describe('DataTable — onRowClick', () => {
  it('calls onRowClick with the row and the click event', () => {
    const onRowClick = vi.fn()
    const { getByText } = render(<DataTable data={ROWS} columns={COLS} onRowClick={onRowClick} />)
    fireEvent.click(getByText('Alice'))
    expect(onRowClick).toHaveBeenCalledTimes(1)
    expect(onRowClick.mock.calls[0][0]).toEqual(ROWS[0])
  })

  it('does not set a pointer cursor when onRowClick is not passed', () => {
    const { container } = render(<DataTable data={ROWS} columns={COLS} />)
    const row = container.querySelector<HTMLElement>('tbody tr')!
    expect(row.classList.contains('dt-tr--clickable')).toBe(false)
  })

  it('clicking the selection checkbox does not trigger onRowClick', () => {
    const onRowClick = vi.fn()
    const { container } = render(
      <DataTable data={ROWS} columns={COLS} selectable onRowClick={onRowClick} />,
    )
    const checkbox = container.querySelector('tbody tr input[type="checkbox"]')!
    fireEvent.click(checkbox)
    expect(onRowClick).not.toHaveBeenCalled()
  })

  // jsdom matches no :hover, so these check the row classes and the injected hover rule
  const hoverRule = '.dt-tr--clickable:not(.dt-tr--selected):hover .dt-td{background:'
  const injectedRules = () => document.querySelector('style[data-dt-styles]')?.textContent ?? ''

  it('highlights a clickable row on hover', () => {
    const { container } = render(<DataTable data={ROWS} columns={COLS} onRowClick={vi.fn()} />)
    const row = container.querySelector<HTMLElement>('tbody tr')!
    expect(row.classList.contains('dt-tr--clickable')).toBe(true)
    expect(injectedRules()).toContain(hoverRule)
  })

  it('does not highlight on hover when onRowClick is not passed', () => {
    const { container } = render(<DataTable data={ROWS} columns={COLS} />)
    const row = container.querySelector<HTMLElement>('tbody tr')!
    expect(row.classList.contains('dt-tr--clickable')).toBe(false)
  })

  it('keeps the selected background on hover instead of the hover color', () => {
    const { container } = render(
      <DataTable data={ROWS} columns={COLS} selectable onRowClick={vi.fn()} />,
    )
    const checkbox = container.querySelector<HTMLInputElement>('tbody tr input[type="checkbox"]')!
    fireEvent.click(checkbox)
    const row = container.querySelector<HTMLElement>('tbody tr')!
    expect(row.classList.contains('dt-tr--selected')).toBe(true)
    expect(injectedRules()).toContain(hoverRule)
  })
})

describe('DataTable — one open dropdown', () => {
  it('U33: opening a dropdown from the keyboard closes the one still open', () => {
    const { getByText, container } = render(<DataTable data={ROWS} columns={COLS} />)
    // A click without a mousedown, as Enter/Space on a trigger after Tab left the open menu
    fireEvent.click(getByText('Columns'))
    fireEvent.click(getByText('Sort'))
    expect(container.querySelectorAll('.dt-dd')).toHaveLength(1)
    expect(getByText('Sort').closest('.dt-dd-wrap')!.querySelector('.dt-dd')).not.toBeNull()
  })
})

describe('DataTable — filter dropdown', () => {
  const FILTER_COLS: ColumnDef<Row>[] = [
    { key: 'name', label: 'Name', filterable: true },
    { key: 'score', label: 'Score', type: 'number', filterable: true },
  ]

  // Checklist items are rendered as <label> (distinct from the always-present <td> row cells
  // sharing the same text), so scope assertions to labels to avoid matching table body cells.
  function checklistLabels(container: HTMLElement): string[] {
    return [...container.querySelectorAll('label')].map((l) => l.textContent ?? '')
  }

  it('defaults the detail pane to the first filterable column', () => {
    const { getByText, container } = render(<DataTable data={ROWS} columns={FILTER_COLS} />)
    fireEvent.click(getByText('Filter'))
    expect(checklistLabels(container).some((t) => t.includes('Alice'))).toBe(true)
    expect(screen.queryByRole('spinbutton', { name: / Min$/ })).toBeNull()
  })

  it('clicking a column in the list switches the detail pane to it', () => {
    const { getByText, getAllByText, container } = render(
      <DataTable data={ROWS} columns={FILTER_COLS} />,
    )
    fireEvent.click(getByText('Filter'))
    const scoreItem = getAllByText('Score').find((el) => el.closest('th') === null)!
    fireEvent.click(scoreItem)
    expect(screen.getByRole('spinbutton', { name: / Min$/ })).toBeTruthy()
    expect(checklistLabels(container)).toHaveLength(0)
  })

  it('select-all checkbox excludes (unchecks) every currently listed value', () => {
    // `name` is checked-by-default (see docs/filter-dropdown.md's "Filter dropdown") — nothing excluded yet,
    // so clicking the master checkbox excludes everyone.
    const { getByText, getByLabelText } = render(<DataTable data={ROWS} columns={FILTER_COLS} />)
    fireEvent.click(getByText('Filter'))
    fireEvent.click(getByLabelText('Select all'))
    expect((getByLabelText('Alice', { exact: false }) as HTMLInputElement).checked).toBe(false)
    expect((getByLabelText('Bob', { exact: false }) as HTMLInputElement).checked).toBe(false)
  })

  it('shows and edits an include filter from view state, without ≠ toggles, until it empties', () => {
    const { getByText, getByLabelText, container } = render(
      <DataTable
        data={ROWS}
        columns={FILTER_COLS}
        initialViewState={{ filters: { name: ['Alice'] } }}
      />,
    )
    fireEvent.click(getByText('Filter'))
    const box = (name: string) => getByLabelText(name, { exact: false }) as HTMLInputElement
    expect([box('Alice').checked, box('Bob').checked]).toEqual([true, false])
    expect(container.querySelector('[data-dd-value-exclude]')).toBeNull()
    fireEvent.click(box('Bob'))
    expect([box('Alice').checked, box('Bob').checked]).toEqual([true, true])
    fireEvent.click(box('Alice'))
    fireEvent.click(box('Bob'))
    // No filter left: back to the checked-by-default model
    expect([box('Alice').checked, box('Bob').checked]).toEqual([true, true])
    fireEvent.click(box('Bob'))
    expect([box('Alice').checked, box('Bob').checked]).toEqual([true, false])
    expect(container.querySelector('[data-dd-value-exclude]')).toBeNull()
  })

  it('select-all checkbox re-checks every value when all are already excluded', () => {
    const { getByText, getByLabelText } = render(<DataTable data={ROWS} columns={FILTER_COLS} />)
    fireEvent.click(getByText('Filter'))
    fireEvent.click(getByLabelText('Select all'))
    fireEvent.click(getByLabelText('Select all'))
    expect((getByLabelText('Alice', { exact: false }) as HTMLInputElement).checked).toBe(true)
    expect((getByLabelText('Bob', { exact: false }) as HTMLInputElement).checked).toBe(true)
  })

  it('the Filter toolbar button has no clear-filters button until a filter is active', () => {
    const { queryByTitle } = render(<DataTable data={ROWS} columns={FILTER_COLS} />)
    expect(queryByTitle('Clear filters')).toBeNull()
  })

  it('the toolbar clear-filters button clears all filters without opening the dropdown', () => {
    const { getByLabelText, getByTitle, container, queryByLabelText } = render(
      <DataTable data={ROWS} columns={FILTER_COLS} />,
    )
    const filterToggle = () =>
      [...container.querySelectorAll('button')].find((b) => b.textContent?.startsWith('Filter'))!
    fireEvent.click(filterToggle())
    fireEvent.click(getByLabelText('Alice', { exact: false }))
    fireEvent.click(filterToggle()) // close it

    fireEvent.click(getByTitle('Clear filters'))
    expect(queryByLabelText('Select all')).toBeNull() // still closed, not reopened by the click
    expect(container.querySelectorAll('tbody tr')).toHaveLength(2)
  })

  it('select-all checkbox only affects the search-narrowed values', () => {
    const { getByText, getAllByPlaceholderText, getByLabelText } = render(
      <DataTable data={ROWS} columns={FILTER_COLS} />,
    )
    fireEvent.click(getByText('Filter'))
    // The global toolbar search box shares this same default placeholder and now sits before
    // the Filter dropdown in the DOM (see the toolbar's shape/find cluster order) — the filter's
    // own per-column search box is the last "Search…" match, not the first.
    const searchInputs = getAllByPlaceholderText('Search…')
    const filterSearchInput = searchInputs[searchInputs.length - 1]
    fireEvent.change(filterSearchInput, { target: { value: 'ali' } })
    fireEvent.click(getByLabelText('Select all'))
    expect((getByLabelText('Alice', { exact: false }) as HTMLInputElement).checked).toBe(false)
    fireEvent.change(filterSearchInput, { target: { value: '' } })
    expect((getByLabelText('Bob', { exact: false }) as HTMLInputElement).checked).toBe(true)
  })

  it('select-all checkbox is indeterminate when only some listed values are selected', () => {
    const { getByText, getByLabelText } = render(<DataTable data={ROWS} columns={FILTER_COLS} />)
    fireEvent.click(getByText('Filter'))
    fireEvent.click(getByLabelText('Alice', { exact: false }))
    expect((getByLabelText('Select all') as HTMLInputElement).indeterminate).toBe(true)
  })

  it('hides the select-all checkbox when search matches no values', () => {
    const { getByText, getAllByPlaceholderText, queryByLabelText } = render(
      <DataTable data={ROWS} columns={FILTER_COLS} />,
    )
    fireEvent.click(getByText('Filter'))
    // The global toolbar search box shares this same default placeholder and now sits before
    // the Filter dropdown in the DOM (see the toolbar's shape/find cluster order) — the filter's
    // own per-column search box is the last "Search…" match, not the first.
    const searchInputs = getAllByPlaceholderText('Search…')
    const filterSearchInput = searchInputs[searchInputs.length - 1]
    fireEvent.change(filterSearchInput, { target: { value: 'zzz' } })
    expect(queryByLabelText('Select all')).toBeNull()
    expect(filterSearchInput).toBeTruthy()
  })

  it('hides a value with zero rows matching under other active filters', () => {
    interface Row2 {
      id: number
      name: string
      dept: string
    }
    const COLS2: ColumnDef<Row2>[] = [
      { key: 'name', label: 'Name', filterable: true },
      { key: 'dept', label: 'Dept', filterable: true },
    ]
    const ROWS2: Row2[] = [
      { id: 1, name: 'Alice', dept: 'Eng' },
      { id: 2, name: 'Bob', dept: 'HR' },
    ]
    const { getByText, getAllByText, getByLabelText, queryByLabelText } = render(
      <DataTable data={ROWS2} columns={COLS2} />,
    )
    fireEvent.click(getByText('Filter'))
    // Narrow to Alice only: `name` is checked-by-default (see docs/filter-dropdown.md's "Filter dropdown"), so
    // exclude everyone via select-all, then re-check just Alice.
    fireEvent.click(getByLabelText('Select all'))
    fireEvent.click(getByLabelText('Alice', { exact: false }))
    const deptItem = getAllByText('Dept').find((el) => el.closest('th') === null)!
    fireEvent.click(deptItem)
    expect(getByLabelText('Eng', { exact: false })).toBeTruthy()
    expect(queryByLabelText('HR', { exact: false })).toBeNull()
  })

  it('keeps an excluded value visible even when its live count drops to 0', () => {
    interface Row2 {
      id: number
      name: string
      dept: string
      score: number
    }
    const COLS2: ColumnDef<Row2>[] = [
      { key: 'name', label: 'Name', filterable: true },
      { key: 'dept', label: 'Dept', filterable: true },
      { key: 'score', label: 'Score', type: 'number', filterable: true },
    ]
    const ROWS2: Row2[] = [
      { id: 1, name: 'Alice', dept: 'Eng', score: 90 },
      { id: 2, name: 'Bob', dept: 'HR', score: 60 },
    ]
    const { getByText, getAllByText, getByLabelText } = render(
      <DataTable data={ROWS2} columns={COLS2} />,
    )
    fireEvent.click(getByText('Filter'))
    const deptItem = getAllByText('Dept').find((el) => el.closest('th') === null)!
    fireEvent.click(deptItem)
    // Exclude (uncheck) dept=HR (Bob) while it's still visible to click — this is what makes it
    // "already touched" (see filterValuesByCount's exclude-model counterpart).
    fireEvent.click(getByLabelText('HR', { exact: false }))
    const scoreItem = getAllByText('Score').find((el) => el.closest('th') === null)!
    fireEvent.click(scoreItem)
    // A min-score range filter that excludes Bob (score 60) zeroes HR's live facet count —
    // range filters, unlike a column's own checklist filter, are never excluded from a facet.
    fireEvent.change(screen.getByRole('spinbutton', { name: / Min$/ }), {
      target: { value: '100' },
    })
    fireEvent.click(deptItem)
    expect((getByLabelText('HR', { exact: false }) as HTMLInputElement).checked).toBe(false)
  })

  it('search narrows the checklist to matching values', () => {
    const { getByText, getAllByPlaceholderText, container } = render(
      <DataTable data={ROWS} columns={FILTER_COLS} />,
    )
    fireEvent.click(getByText('Filter'))
    // The toolbar's global row search shares the same "Search…" placeholder as the
    // per-column filter search — the filter one renders first in the DOM.
    // The global toolbar search box shares this same default placeholder and now sits before
    // the Filter dropdown in the DOM (see the toolbar's shape/find cluster order) — the filter's
    // own per-column search box is the last "Search…" match, not the first.
    const searchInputs = getAllByPlaceholderText('Search…')
    const filterSearchInput = searchInputs[searchInputs.length - 1]
    fireEvent.change(filterSearchInput, { target: { value: 'ali' } })
    const labels = checklistLabels(container)
    expect(labels.some((t) => t.includes('Alice'))).toBe(true)
    expect(labels.some((t) => t.includes('Bob'))).toBe(false)
  })

  it('shift-clicking a checklist value range-excludes from the last-clicked value', () => {
    const ROWS4: Row[] = [
      { id: 1, name: 'Alice', score: 90 },
      { id: 2, name: 'Bob', score: 60 },
      { id: 3, name: 'Clara', score: 80 },
      { id: 4, name: 'David', score: 70 },
    ]
    const { getByText, getByLabelText } = render(<DataTable data={ROWS4} columns={FILTER_COLS} />)
    fireEvent.click(getByText('Filter'))
    fireEvent.click(getByLabelText('Alice', { exact: false })) // exclude Alice, becomes the anchor
    // Direction mirrors what a plain click on Clara (currently checked) would do: exclude the
    // whole Alice..Clara range (alphabetized: Alice, Bob, Clara, David).
    fireEvent.click(getByLabelText('Clara', { exact: false }), { shiftKey: true })
    expect((getByLabelText('Alice', { exact: false }) as HTMLInputElement).checked).toBe(false)
    expect((getByLabelText('Bob', { exact: false }) as HTMLInputElement).checked).toBe(false)
    expect((getByLabelText('Clara', { exact: false }) as HTMLInputElement).checked).toBe(false)
    expect((getByLabelText('David', { exact: false }) as HTMLInputElement).checked).toBe(true)
  })

  it('shift-clicking an already-excluded checklist value re-checks the range', () => {
    const ROWS4: Row[] = [
      { id: 1, name: 'Alice', score: 90 },
      { id: 2, name: 'Bob', score: 60 },
      { id: 3, name: 'Clara', score: 80 },
      { id: 4, name: 'David', score: 70 },
    ]
    const { getByText, getByLabelText } = render(<DataTable data={ROWS4} columns={FILTER_COLS} />)
    fireEvent.click(getByText('Filter'))
    fireEvent.click(getByLabelText('Select all')) // exclude everyone
    fireEvent.click(getByLabelText('Alice', { exact: false })) // re-check Alice
    fireEvent.click(getByLabelText('Alice', { exact: false })) // re-exclude Alice, becomes anchor
    // Clara is still excluded (from select-all), so this shift-click's target-based direction
    // re-checks the whole range — David's own (untouched-since-select-all) exclusion is unaffected.
    fireEvent.click(getByLabelText('Clara', { exact: false }), { shiftKey: true })
    expect((getByLabelText('Alice', { exact: false }) as HTMLInputElement).checked).toBe(true)
    expect((getByLabelText('Bob', { exact: false }) as HTMLInputElement).checked).toBe(true)
    expect((getByLabelText('Clara', { exact: false }) as HTMLInputElement).checked).toBe(true)
    expect((getByLabelText('David', { exact: false }) as HTMLInputElement).checked).toBe(false)
  })

  it("renders a range slider with bounds matching the numeric column's actual min/max", () => {
    const { getByText, getAllByText, container } = render(
      <DataTable data={ROWS} columns={FILTER_COLS} />,
    )
    fireEvent.click(getByText('Filter'))
    const scoreItem = getAllByText('Score').find((el) => el.closest('th') === null)!
    fireEvent.click(scoreItem)
    const thumbs = container.querySelectorAll<HTMLInputElement>('input[type="range"]')
    expect(thumbs).toHaveLength(2)
    expect(thumbs[0].min).toBe('60')
    expect(thumbs[0].max).toBe('90')
    expect(thumbs[0].value).toBe('60')
    expect(thumbs[1].value).toBe('90')
  })

  it("shows the column's data bounds through its format as placeholders, and names the inputs", () => {
    const cols = FILTER_COLS.map((c) =>
      c.key === 'score' ? { ...c, format: (v: unknown) => `${v} pts` } : c,
    )
    const { getByText, getAllByText, container } = render(<DataTable data={ROWS} columns={cols} />)
    fireEvent.click(getByText('Filter'))
    const scoreItem = getAllByText('Score').find((el) => el.closest('th') === null)!
    fireEvent.click(scoreItem)
    const min = screen.getByRole('spinbutton', { name: 'Score Min' }) as HTMLInputElement
    expect(min.value).toBe('')
    expect(min.placeholder).toBe('60 pts') // Bob
    expect(
      (screen.getByRole('spinbutton', { name: 'Score Max' }) as HTMLInputElement).placeholder,
    ).toBe('90 pts') // Alice
    expect(screen.getByRole('slider', { name: 'Score Min' })).toBeTruthy()
    expect(screen.getByRole('slider', { name: 'Score Max' })).toBeTruthy()
    // Bounds are a display-only default — no filter is actually active yet.
    expect(container.querySelectorAll('tbody tr')).toHaveLength(2)
    expect(scoreItem.parentElement?.querySelectorAll('span')).toHaveLength(1) // no dot
  })

  it('dragging a slider thumb updates the plain min/max inputs and filters rows', () => {
    const { getByText, getAllByText, container } = render(
      <DataTable data={ROWS} columns={FILTER_COLS} />,
    )
    fireEvent.click(getByText('Filter'))
    const scoreItem = getAllByText('Score').find((el) => el.closest('th') === null)!
    fireEvent.click(scoreItem)
    const thumbs = container.querySelectorAll<HTMLInputElement>('input[type="range"]')
    fireEvent.change(thumbs[0], { target: { value: '75' } })
    expect((screen.getByRole('spinbutton', { name: / Min$/ }) as HTMLInputElement).value).toBe('75')
    expect(container.querySelectorAll('tbody tr')).toHaveLength(1) // only Alice (90) remains
  })

  it('marks the column with a clear button and an active-bar chip once a range filter is set', () => {
    const { getByText, getAllByText, container } = render(
      <DataTable data={ROWS} columns={FILTER_COLS} />,
    )
    fireEvent.click(getByText('Filter'))
    const scoreItem = getAllByText('Score').find((el) => el.closest('th') === null)!
    fireEvent.click(scoreItem)
    fireEvent.change(screen.getByRole('spinbutton', { name: / Min$/ }), { target: { value: '80' } })
    // The clear button is a sibling <button> of the column button, rendered only when the
    // column has an active filter — before this fix a range-only filter left it with no clear
    // button at all, even though the range itself was active.
    const row = scoreItem.closest('[data-filter-row-key]')!
    expect(row.querySelectorAll('button')).toHaveLength(2)
    const chip = [...container.querySelectorAll('span')].find((el) =>
      el.textContent?.includes('Score: ≥ 80'),
    )
    expect(chip).toBeTruthy()
  })

  it("clicking a range filter's active-bar chip clears it and unfilters the rows", () => {
    const { getByText, getAllByText, container } = render(
      <DataTable data={ROWS} columns={FILTER_COLS} />,
    )
    fireEvent.click(getByText('Filter'))
    const scoreItem = getAllByText('Score').find((el) => el.closest('th') === null)!
    fireEvent.click(scoreItem)
    fireEvent.change(screen.getByRole('spinbutton', { name: / Min$/ }), { target: { value: '80' } })
    expect(container.querySelectorAll('tbody tr')).toHaveLength(1) // only Alice (90)
    // The × is now a real <button> (a sibling of the chip's own body button, not nested inside
    // it — a <button> can't contain another interactive element) — see "Active-bar chip click
    // actions".
    const chipX = [...container.querySelectorAll('span')]
      .find((el) => el.textContent?.trim().startsWith('Score: ≥ 80'))!
      .querySelector('button:last-child')!
    fireEvent.click(chipX)
    expect((screen.getByRole('spinbutton', { name: / Min$/ }) as HTMLInputElement).value).toBe('')
    expect(container.querySelectorAll('tbody tr')).toHaveLength(2)
  })

  it('a non-multi-value checklist item explains the plain hide/show toggle, not the tri-state cycle', () => {
    const { getByText, getByLabelText } = render(<DataTable data={ROWS} columns={FILTER_COLS} />)
    fireEvent.click(getByText('Filter'))
    const alice = getByLabelText('Alice', { exact: false }) as HTMLInputElement
    expect(alice.title).toBe('Click to hide this value')
    fireEvent.click(alice)
    expect(alice.title).toBe('Hidden — click to show again')
  })

  it('caches isMultiValueColumn per column instead of rescanning the dataset on every revisit', () => {
    // isMultiValueColumn's own scan never short-circuits for a scalar column (no array value to
    // find), so without a per-column cache, revisiting an already-checked column reran the full
    // dataset scan on every render — worse than the equivalent Solid bug even, since this
    // component re-renders on every click, not just on column switch. Counting real invocations
    // of `.some` on the data array (via a Proxy) proves the cache actually avoids the repeat scan.
    interface Row2 {
      id: number
      name: string
      dept: string
    }
    const rows2: Row2[] = [
      { id: 1, name: 'Alice', dept: 'Eng' },
      { id: 2, name: 'Bob', dept: 'HR' },
    ]
    let someCalls = 0
    const data = new Proxy(rows2, {
      get(target, prop, receiver) {
        const val = Reflect.get(target, prop, receiver)
        if (prop === 'some' && typeof val === 'function') {
          return (...args: Parameters<typeof rows2.some>) => {
            someCalls++
            return val.apply(target, args)
          }
        }
        return val
      },
    })
    const cols: ColumnDef<Row2>[] = [
      { key: 'name', label: 'Name', filterable: true },
      { key: 'dept', label: 'Dept', filterable: true },
    ]
    const { getByText, getAllByText } = render(<DataTable data={data} columns={cols} />)
    fireEvent.click(getByText('Filter'))
    const selectCol = (label: string) =>
      fireEvent.click(getAllByText(label).find((el) => el.closest('th') === null)!)
    selectCol('Dept')
    selectCol('Name')
    expect(someCalls).toBe(2)
    selectCol('Dept')
    selectCol('Name')
    expect(someCalls).toBe(2)
  })

  it('renders the "Others" row without a controlled-checkbox warning (U22)', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { getByText, getAllByPlaceholderText, getByLabelText } = render(
      <DataTable data={ROWS} columns={FILTER_COLS} />,
    )
    fireEvent.click(getByText('Filter'))
    const searchInputs = getAllByPlaceholderText('Search…')
    fireEvent.change(searchInputs[searchInputs.length - 1], { target: { value: 'ali' } })
    expect(getByLabelText('Others', { exact: false })).toBeTruthy()
    expect(error.mock.calls.flat().join(' ')).not.toContain('without an `onChange` handler')
    error.mockRestore()
  })

  it('an "Others" row appears once the value search narrows the list, bulk-(un)checking everything it hides', () => {
    const { getByText, getAllByPlaceholderText, getByLabelText, queryByLabelText } = render(
      <DataTable data={ROWS} columns={FILTER_COLS} />,
    )
    fireEvent.click(getByText('Filter'))
    expect(queryByLabelText('Others', { exact: false })).toBeNull()
    const searchInputs = getAllByPlaceholderText('Search…')
    const filterSearchInput = searchInputs[searchInputs.length - 1]
    fireEvent.change(filterSearchInput, { target: { value: 'ali' } })
    const others = getByLabelText('Others', { exact: false }) as HTMLInputElement
    // Nothing excluded yet — Others (Bob) starts checked.
    expect(others.checked).toBe(true)
    fireEvent.click(others)
    expect((getByLabelText('Alice', { exact: false }) as HTMLInputElement).checked).toBe(true)
    fireEvent.change(filterSearchInput, { target: { value: '' } })
    expect((getByLabelText('Bob', { exact: false }) as HTMLInputElement).checked).toBe(false)
  })
})

describe('DataTable — exclude filters (multi-value checklist)', () => {
  interface Game {
    id: number
    name: string
    tags: string[]
  }
  const GAME_COLS: ColumnDef<Game>[] = [
    { key: 'name', label: 'Name', filterable: false },
    { key: 'tags', label: 'Tags', filterable: true },
  ]
  const GAMES: Game[] = [
    { id: 1, name: 'Game A', tags: ['Action', 'RPG'] },
    { id: 2, name: 'Game B', tags: ['Action', 'Adventure'] },
  ]

  function names(container: HTMLElement): string[] {
    return [...container.querySelectorAll('tbody tr td:first-child')].map(
      (td) => td.textContent ?? '',
    )
  }

  it('the checkbox includes a value and the ≠ button excludes it, each dropping the other', () => {
    const { getByText, getByLabelText, getByRole, container } = render(
      <DataTable data={GAMES} columns={GAME_COLS} />,
    )
    fireEvent.click(getByText('Filter'))
    const rpg = () => getByLabelText('RPG', { exact: false, selector: 'input' }) as HTMLInputElement
    const excludeRpg = () => getByRole('button', { name: 'Exclude RPG' })

    fireEvent.click(rpg())
    expect(rpg().checked).toBe(true)
    expect(names(container)).toEqual(['Game A'])

    fireEvent.click(excludeRpg())
    expect(rpg().checked).toBe(false)
    expect(rpg().indeterminate).toBe(false)
    expect(excludeRpg().getAttribute('aria-pressed')).toBe('true')
    expect(names(container)).toEqual(['Game B']) // Game A has RPG, now excluded

    fireEvent.click(rpg())
    expect(rpg().checked).toBe(true)
    expect(excludeRpg().getAttribute('aria-pressed')).toBe('false')

    fireEvent.click(rpg())
    expect(names(container)).toEqual(['Game A', 'Game B'])
  })

  it('reaches the ≠ buttons by keyboard: → from a checkbox, ↓ along them, ← back', () => {
    const { getByText, getByLabelText, getByRole } = render(
      <DataTable data={GAMES} columns={GAME_COLS} />,
    )
    fireEvent.click(getByText('Filter'))
    const action = getByLabelText('Action', { exact: false, selector: 'input' })
    action.focus()
    fireEvent.keyDown(action, { key: 'ArrowRight' })
    expect(document.activeElement).toBe(getByRole('button', { name: 'Exclude Action' }))
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' })
    expect(document.activeElement).toBe(getByRole('button', { name: 'Exclude Adventure' }))
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowLeft' })
    expect(document.activeElement).toBe(
      getByLabelText('Adventure', { exact: false, selector: 'input' }),
    )
  })

  it('renders an exclude filter as its own chip, distinct from an include chip', () => {
    const { getByText, getByRole, container } = render(
      <DataTable data={GAMES} columns={GAME_COLS} />,
    )
    fireEvent.click(getByText('Filter'))
    fireEvent.click(getByRole('button', { name: 'Exclude RPG' }))

    // Chips (in the active bar) render "Tags: value list" as their button's own text — scoped
    // this way to avoid matching a checklist row's own <span>{v}</span>, which just holds the
    // bare value with no "Tags:" prefix (same convention the range-filter chip tests above use).
    const chip = [...container.querySelectorAll('span')].find((el) =>
      el.textContent?.trim().startsWith('Tags: ≠'),
    )
    expect(chip).toBeTruthy()
    expect(chip!.textContent).toContain('RPG')
  })

  it("clearing an include chip on a column doesn't clear that same column's exclude chip, and vice versa", () => {
    const { getByText, getByLabelText, getByRole, container } = render(
      <DataTable data={GAMES} columns={GAME_COLS} />,
    )
    fireEvent.click(getByText('Filter'))
    const action = () =>
      getByLabelText('Action', { exact: false, selector: 'input' }) as HTMLInputElement
    fireEvent.click(action()) // include Action
    fireEvent.click(getByRole('button', { name: 'Exclude RPG' }))

    const includeChip = [...container.querySelectorAll('span')].find((el) =>
      el.textContent?.trim().startsWith('Tags: Action'),
    )!
    const includeChipX = includeChip.querySelector('button:last-child')!
    fireEvent.click(includeChipX)

    expect(
      [...container.querySelectorAll('span')].some((el) =>
        el.textContent?.trim().startsWith('Tags: Action'),
      ),
    ).toBe(false)
    expect(getByRole('button', { name: 'Exclude RPG' }).getAttribute('aria-pressed')).toBe('true') // exclude untouched

    const excludeChip = [...container.querySelectorAll('span')].find((el) =>
      el.textContent?.trim().startsWith('Tags: ≠'),
    )!
    const excludeChipX = excludeChip.querySelector('button:last-child')!
    fireEvent.click(excludeChipX)
    expect(action().checked).toBe(false) // include stays cleared, not resurrected
  })

  it('select-all moves listed values into the include set, clearing any that were excluded', () => {
    const { getByText, getByLabelText, getByRole } = render(
      <DataTable data={GAMES} columns={GAME_COLS} />,
    )
    fireEvent.click(getByText('Filter'))
    const rpg = () => getByLabelText('RPG', { exact: false, selector: 'input' }) as HTMLInputElement
    fireEvent.click(getByRole('button', { name: 'Exclude RPG' }))

    fireEvent.click(getByLabelText('Select all'))
    expect(rpg().checked).toBe(true)
    expect(rpg().indeterminate).toBe(false)
  })

  it("select-all's deselect branch only clears the include set, leaving an unrelated exclude untouched", () => {
    const { getByText, getByLabelText, getByRole, container } = render(
      <DataTable data={GAMES} columns={GAME_COLS} />,
    )
    fireEvent.click(getByText('Filter'))
    const action = () =>
      getByLabelText('Action', { exact: false, selector: 'input' }) as HTMLInputElement
    const rpg = () => getByLabelText('RPG', { exact: false, selector: 'input' }) as HTMLInputElement
    fireEvent.click(action()) // include Action
    fireEvent.click(getByRole('button', { name: 'Exclude RPG' }))

    expect((getByLabelText('Select all') as HTMLInputElement).indeterminate).toBe(true)
    fireEvent.click(getByLabelText('Select all'))

    expect(action().checked).toBe(false)
    expect(rpg().checked).toBe(false)
    expect(getByRole('button', { name: 'Exclude RPG' }).getAttribute('aria-pressed')).toBe('true')
    expect(names(container)).toEqual(['Game B'])
  })

  it("a multi-value column's checkbox has no tooltip; the excluded row is struck through", () => {
    const { getByText, getByLabelText, getByRole } = render(
      <DataTable data={GAMES} columns={GAME_COLS} />,
    )
    fireEvent.click(getByText('Filter'))
    const action = getByLabelText('Action', { exact: false, selector: 'input' }) as HTMLInputElement
    expect(action.title).toBe('')
    fireEvent.click(getByRole('button', { name: 'Exclude Action' }))
    expect(getComputedStyle(getByText('Action', { selector: 'span' })).textDecoration).toBe(
      'line-through',
    )
  })

  it('bulk-(de)selects hidden values via the include set for a multi-value column', () => {
    const { getByText, getAllByPlaceholderText, getByLabelText } = render(
      <DataTable data={GAMES} columns={GAME_COLS} />,
    )
    fireEvent.click(getByText('Filter'))
    const searchInputs = getAllByPlaceholderText('Search…')
    const filterSearchInput = searchInputs[searchInputs.length - 1]
    fireEvent.change(filterSearchInput, { target: { value: 'action' } })
    const others = getByLabelText('Others', { exact: false }) as HTMLInputElement
    // None of the non-matching values (RPG, Adventure) are included yet.
    expect(others.checked).toBe(false)
    fireEvent.click(others)
    fireEvent.change(filterSearchInput, { target: { value: '' } })
    expect(
      (getByLabelText('RPG', { exact: false, selector: 'input' }) as HTMLInputElement).checked,
    ).toBe(true)
    expect(
      (getByLabelText('Adventure', { exact: false, selector: 'input' }) as HTMLInputElement)
        .checked,
    ).toBe(true)
  })
})

describe('DataTable — any/all filter match mode', () => {
  interface Game {
    id: number
    name: string
    tags: string[]
  }
  const GAME_COLS: ColumnDef<Game>[] = [
    { key: 'name', label: 'Name', filterable: false },
    { key: 'tags', label: 'Tags', filterable: true },
  ]
  const GAMES: Game[] = [
    { id: 1, name: 'Game A', tags: ['Action', 'RPG'] },
    { id: 2, name: 'Game B', tags: ['Action', 'Adventure'] },
    { id: 3, name: 'Game C', tags: ['RPG'] },
  ]

  function names(container: HTMLElement): string[] {
    return [...container.querySelectorAll('tbody tr td:first-child')].map(
      (td) => td.textContent ?? '',
    )
  }

  it('is shown as a segmented Any/All control for an array-valued column, both options always present', () => {
    const { getByText, getByLabelText, container } = render(
      <DataTable data={GAMES} columns={GAME_COLS} />,
    )
    fireEvent.click(getByText('Filter'))
    const anyBtn = getByText('Any') as HTMLButtonElement
    const allBtn = getByText('All') as HTMLButtonElement
    // "Any" (the default) starts engaged, "All" doesn't — neither is a passive non-state, so
    // both remain visible the whole time, unlike a single button whose label/state would change.
    expect(anyBtn.getAttribute('aria-pressed')).toBe('true')
    expect(allBtn.getAttribute('aria-pressed')).toBe('false')

    fireEvent.click(getByLabelText('Action', { exact: false, selector: 'input' }))
    fireEvent.click(getByLabelText('RPG', { exact: false, selector: 'input' }))
    expect(names(container).sort()).toEqual(['Game A', 'Game B', 'Game C'])

    fireEvent.click(allBtn)
    expect(anyBtn.getAttribute('aria-pressed')).toBe('false')
    expect(allBtn.getAttribute('aria-pressed')).toBe('true')
    expect(names(container)).toEqual(['Game A'])

    // Clicking "Any" again sets it back directly (not a re-click-to-cycle-back toggle).
    fireEvent.click(anyBtn)
    expect(names(container).sort()).toEqual(['Game A', 'Game B', 'Game C'])
  })

  it('is not shown for a plain scalar column', () => {
    const cols: ColumnDef<Game>[] = [{ key: 'name', label: 'Name', filterable: true }]
    const { getByText, queryByText } = render(<DataTable data={GAMES} columns={cols} />)
    fireEvent.click(getByText('Filter'))
    expect(queryByText('Any')).toBeNull()
    expect(queryByText('All')).toBeNull()
  })

  it("flipping one column's match mode updates another column's facet counts", () => {
    const cols: ColumnDef<Game>[] = [
      { key: 'name', label: 'Name', filterable: true },
      { key: 'tags', label: 'Tags', filterable: true },
    ]
    const { getByText, getByLabelText, queryByLabelText, container } = render(
      <DataTable data={GAMES} columns={cols} />,
    )
    const selectCol = (key: string) =>
      fireEvent.click(container.querySelector(`[data-filter-col-key="${key}"]`)!)

    fireEvent.click(getByText('Filter'))
    selectCol('tags')
    fireEvent.click(getByLabelText('Action', { exact: false, selector: 'input' }))
    fireEvent.click(getByLabelText('RPG', { exact: false, selector: 'input' }))

    fireEvent.click(getByText('All'))
    selectCol('name')
    // Only Game A has both Action and RPG, so Game B/C never match the "all" narrowing and
    // drop out of Name's faceted checklist entirely.
    expect(queryByLabelText('Game B', { exact: false })).toBeNull()

    selectCol('tags')
    fireEvent.click(getByText('Any'))
    selectCol('name')
    expect(queryByLabelText('Game B', { exact: false })).not.toBeNull()
  })
})

describe('DataTable — virtualized filter checklist', () => {
  const MANY_COLS: ColumnDef<Row>[] = [{ key: 'name', label: 'Name', filterable: true }]
  const MANY_ROWS: Row[] = Array.from({ length: 500 }, (_, i) => ({
    id: i,
    name: `Value ${String(i).padStart(4, '0')}`,
    score: i,
  }))

  function scrollableList(container: HTMLElement): HTMLElement {
    // The checklist scrolls like `.dt-filter-cols` (both overflow-y: auto); unlike it, its only
    // child is the totalHeight spacer (`position: relative`) used by the windowing math.
    const el = [...container.querySelectorAll<HTMLElement>('div')].find(
      (d) =>
        getComputedStyle(d).overflowY === 'auto' &&
        d.firstElementChild instanceof HTMLElement &&
        d.firstElementChild.style.position === 'relative',
    )
    if (!el) throw new Error('virtualized checklist container not found')
    return el
  }

  it('only mounts the rows scrolled into view, not every distinct value', () => {
    const { container, getByText } = render(<DataTable data={MANY_ROWS} columns={MANY_COLS} />)
    fireEvent.click(getByText('Filter'))
    const checkboxes = container.querySelectorAll(
      '.dt-filter-list-item, label input[type="checkbox"]',
    )
    // 500 distinct names exist, but only a small window (viewport/rowHeight + overscan) mounts.
    expect(checkboxes.length).toBeGreaterThan(0)
    expect(checkboxes.length).toBeLessThan(50)
  })

  it('renders a different slice of values after scrolling', async () => {
    const { container, getByText, queryByLabelText } = render(
      <DataTable data={MANY_ROWS} columns={MANY_COLS} />,
    )
    fireEvent.click(getByText('Filter'))
    expect(queryByLabelText('Value 0000', { exact: false })).toBeTruthy()

    const list = scrollableList(container)
    fireEvent.scroll(list, { target: { scrollTop: 32 * 200 } })
    // scrollTop updates are throttled via requestAnimationFrame before the re-render.
    await new Promise((resolve) => requestAnimationFrame(resolve))
    await new Promise((resolve) => requestAnimationFrame(resolve))

    expect(queryByLabelText('Value 0000', { exact: false })).toBeNull()
    expect(queryByLabelText('Value 0200', { exact: false })).toBeTruthy()
  })

  it('select-all still excludes every matching value, not just the rendered window', () => {
    // `name` is a plain scalar column: checked-by-default, so select-all excludes every value.
    const { getByText, getByLabelText } = render(<DataTable data={MANY_ROWS} columns={MANY_COLS} />)
    fireEvent.click(getByText('Filter'))
    fireEvent.click(getByLabelText('Select all'))
    expect(getByText(`0 / 500 rows`)).toBeTruthy()
  })
})

describe('DataTable — filter value sort', () => {
  interface TagRow {
    id: number
    name: string
    tags: string[]
  }
  const TAG_COLS: ColumnDef<TagRow>[] = [
    { key: 'name', label: 'Name', filterable: false },
    { key: 'tags', label: 'Tags', filterable: true },
  ]
  // Action=2, Adventure=1, RPG=1
  const TAG_ROWS: TagRow[] = [
    { id: 1, name: 'Game A', tags: ['Action', 'RPG'] },
    { id: 2, name: 'Game B', tags: ['Action', 'Adventure'] },
  ]

  function checklistValueOrder(container: HTMLElement): string[] {
    return [...container.querySelectorAll('label')]
      .map((l) => l.textContent?.match(/^[A-Za-z]+/)?.[0])
      .filter((v): v is string => !!v)
  }

  it('sorts checklist values alphabetically ascending by default', () => {
    const { getByText, container } = render(<DataTable data={TAG_ROWS} columns={TAG_COLS} />)
    fireEvent.click(getByText('Filter'))
    expect(checklistValueOrder(container)).toEqual(['Action', 'Adventure', 'RPG'])
  })

  it('cycles to alphabetical descending on the first click', () => {
    const { getByText, getByLabelText, container } = render(
      <DataTable data={TAG_ROWS} columns={TAG_COLS} />,
    )
    fireEvent.click(getByText('Filter'))
    fireEvent.click(getByLabelText('Sort values'))
    expect(checklistValueOrder(container)).toEqual(['RPG', 'Adventure', 'Action'])
  })

  it('cycles to count descending (tie-broken alphabetically) on the second click', () => {
    const { getByText, getByLabelText, container } = render(
      <DataTable data={TAG_ROWS} columns={TAG_COLS} />,
    )
    fireEvent.click(getByText('Filter'))
    fireEvent.click(getByLabelText('Sort values'))
    fireEvent.click(getByLabelText('Sort values'))
    expect(checklistValueOrder(container)).toEqual(['Action', 'Adventure', 'RPG'])
  })

  it('cycles to count ascending (tie-broken alphabetically) on the third click', () => {
    const { getByText, getByLabelText, container } = render(
      <DataTable data={TAG_ROWS} columns={TAG_COLS} />,
    )
    fireEvent.click(getByText('Filter'))
    fireEvent.click(getByLabelText('Sort values'))
    fireEvent.click(getByLabelText('Sort values'))
    fireEvent.click(getByLabelText('Sort values'))
    expect(checklistValueOrder(container)).toEqual(['Adventure', 'RPG', 'Action'])
  })

  it('cycles back to alphabetical ascending on the fourth click', () => {
    const { getByText, getByLabelText, container } = render(
      <DataTable data={TAG_ROWS} columns={TAG_COLS} />,
    )
    fireEvent.click(getByText('Filter'))
    fireEvent.click(getByLabelText('Sort values'))
    fireEvent.click(getByLabelText('Sort values'))
    fireEvent.click(getByLabelText('Sort values'))
    fireEvent.click(getByLabelText('Sort values'))
    expect(checklistValueOrder(container)).toEqual(['Action', 'Adventure', 'RPG'])
  })

  it("starts at a column's defaultValueSort instead of alpha-ascending", () => {
    const cols: ColumnDef<TagRow>[] = [
      {
        key: 'tags',
        label: 'Tags',
        filterable: true,
        defaultValueSort: { by: 'alpha', dir: 'desc' },
      },
    ]
    const { getByText, getByLabelText, container } = render(
      <DataTable data={TAG_ROWS} columns={cols} />,
    )
    fireEvent.click(getByText('Filter'))
    expect(checklistValueOrder(container)).toEqual(['RPG', 'Adventure', 'Action'])
    // The cycle still advances through all 4 states from that starting point — alpha-desc's next
    // state is count-desc.
    fireEvent.click(getByLabelText('Sort values'))
    expect(checklistValueOrder(container)).toEqual(['Action', 'Adventure', 'RPG'])
  })

  it('toggles the date tree between chronologically ascending and descending', () => {
    interface GameRow {
      id: number
      name: string
      released: string
    }
    const DATE_COLS: ColumnDef<GameRow>[] = [
      { key: 'name', label: 'Name', filterable: false },
      { key: 'released', label: 'Released', type: 'date', filterable: true },
    ]
    const DATE_ROWS: GameRow[] = [
      { id: 1, name: 'Game A', released: '2023-05-14' },
      { id: 2, name: 'Game C', released: '2021-01-02' },
    ]
    function yearOrder(container: HTMLElement): string[] {
      return [...container.querySelectorAll('label')]
        .map((l) => l.textContent?.match(/\d{4}/)?.[0])
        .filter((v): v is string => !!v)
    }
    const { getByText, getByLabelText, container } = render(
      <DataTable data={DATE_ROWS} columns={DATE_COLS} />,
    )
    fireEvent.click(getByText('Filter'))
    expect(yearOrder(container)).toEqual(['2021', '2023'])
    fireEvent.click(getByLabelText('Sort values'))
    expect(yearOrder(container)).toEqual(['2023', '2021'])
  })
})

describe('DataTable — date filter tree', () => {
  interface GameRow {
    id: number
    name: string
    released: string
  }
  const DATE_COLS: ColumnDef<GameRow>[] = [
    { key: 'name', label: 'Name', filterable: false },
    { key: 'released', label: 'Released', type: 'date', filterable: true },
  ]
  const DATE_ROWS: GameRow[] = [
    { id: 1, name: 'Game A', released: '2023-05-14' },
    { id: 2, name: 'Game B', released: '2023-05-20' },
    { id: 3, name: 'Game C', released: '2021-01-02' },
  ]

  function toggleFor(container: HTMLElement, text: string): HTMLElement {
    const label = [...container.querySelectorAll('label')].find((l) =>
      l.textContent?.includes(text),
    )!
    return label.querySelector('span')!
  }

  // Day leaves render an empty arrow span (unlike year/month branches, which show ▶/▼), and
  // their visible day text has the hidden facet count digit glued onto it with no separator
  // (e.g. day "14" with a count of 1 renders as "141") — so an exact getByLabelText match never
  // works and a substring match collides with any year string containing the same digits (e.g.
  // "20" inside "2024"). Filtering to leaf rows first disambiguates cleanly.
  function dayCheckbox(container: HTMLElement, day: string): HTMLInputElement {
    const label = [...container.querySelectorAll('label')].find((l) => {
      const arrowText = l.querySelector('span')?.textContent ?? ''
      return arrowText === '' && l.textContent?.startsWith(day)
    })!
    return label.querySelector('input[type="checkbox"]') as HTMLInputElement
  }

  it('renders year nodes collapsed by default, with months hidden until expanded', () => {
    const { getByText, queryByText } = render(<DataTable data={DATE_ROWS} columns={DATE_COLS} />)
    fireEvent.click(getByText('Filter'))
    expect(getByText('2023')).toBeTruthy()
    expect(getByText('2021')).toBeTruthy()
    expect(queryByText('May')).toBeNull()
  })

  // Regression guard: the tree used to render with no wrapper at all — no height bound, no
  // overflow — so an expanded tree could bleed past the filter panel onto the page instead of
  // scrolling. It must now sit inside its own bounded, scrollable container (`.dt-date-tree-wrap`).
  it('bounds the date tree in a scrollable, flex-filling container', () => {
    const { getByText, container } = render(<DataTable data={DATE_ROWS} columns={DATE_COLS} />)
    fireEvent.click(getByText('Filter'))
    const yearNode = getByText('2023')
    const wrap = [...container.querySelectorAll<HTMLElement>('div')].find(
      (d) => getComputedStyle(d).overflowY === 'auto' && d.contains(yearNode),
    )
    expect(wrap).toBeTruthy()
  })

  it('expanding a year reveals its months, expanding a month reveals its days', () => {
    const { getByText, container } = render(<DataTable data={DATE_ROWS} columns={DATE_COLS} />)
    fireEvent.click(getByText('Filter'))
    fireEvent.click(toggleFor(container, '2023'))
    expect(getByText('May')).toBeTruthy()
    fireEvent.click(toggleFor(container, 'May'))
    expect(getByText('14')).toBeTruthy()
    expect(getByText('20')).toBeTruthy()
  })

  it('checking a year node selects every date under it and filters rows accordingly', () => {
    const { getByText, getByLabelText, queryByText } = render(
      <DataTable data={DATE_ROWS} columns={DATE_COLS} />,
    )
    fireEvent.click(getByText('Filter'))
    fireEvent.click(getByLabelText('2023', { exact: false }))
    expect(getByText('Game A')).toBeTruthy()
    expect(getByText('Game B')).toBeTruthy()
    expect(queryByText('Game C')).toBeNull()
  })

  it('unchecking an already fully-selected year deselects every date under it', () => {
    const { getByText, getByLabelText } = render(<DataTable data={DATE_ROWS} columns={DATE_COLS} />)
    fireEvent.click(getByText('Filter'))
    fireEvent.click(getByLabelText('2023', { exact: false }))
    fireEvent.click(getByLabelText('2023', { exact: false }))
    expect(getByText('Game C')).toBeTruthy()
  })

  it('is indeterminate on a month node when only some of its days are selected', () => {
    const { getByText, getByLabelText, container } = render(
      <DataTable data={DATE_ROWS} columns={DATE_COLS} />,
    )
    fireEvent.click(getByText('Filter'))
    fireEvent.click(toggleFor(container, '2023'))
    fireEvent.click(toggleFor(container, 'May'))
    fireEvent.click(getByLabelText('14', { exact: false }))
    expect((getByLabelText('May', { exact: false }) as HTMLInputElement).indeterminate).toBe(true)
  })

  it('caps the active-filter chip at 3 values, summarizing the rest as "+N more"', () => {
    const rows: GameRow[] = [
      { id: 1, name: 'Game A', released: '2023-01-01' },
      { id: 2, name: 'Game B', released: '2023-02-01' },
      { id: 3, name: 'Game C', released: '2023-03-01' },
      { id: 4, name: 'Game D', released: '2023-04-01' },
    ]
    const { getByText, getByLabelText, container } = render(
      <DataTable data={rows} columns={DATE_COLS} />,
    )
    fireEvent.click(getByText('Filter'))
    fireEvent.click(getByLabelText('2023', { exact: false }))
    expect(container.textContent).toContain('2023-01-01, 2023-02-01, 2023-03-01, +1 more')
  })

  it('shift-clicking two day nodes selects the range between them, not other years', () => {
    const rows: GameRow[] = [
      { id: 1, name: 'Game A', released: '2023-05-14' },
      { id: 2, name: 'Game B', released: '2023-05-20' },
      { id: 3, name: 'Game C', released: '2021-01-02' },
      { id: 4, name: 'Game D', released: '2024-07-01' },
    ]
    const { getByText, container, queryByText } = render(
      <DataTable data={rows} columns={DATE_COLS} />,
    )
    fireEvent.click(getByText('Filter'))
    fireEvent.click(toggleFor(container, '2023'))
    fireEvent.click(toggleFor(container, 'May'))
    fireEvent.click(dayCheckbox(container, '14'))
    fireEvent.click(dayCheckbox(container, '20'), { shiftKey: true })
    expect(getByText('Game A')).toBeTruthy()
    expect(getByText('Game B')).toBeTruthy()
    expect(queryByText('Game C')).toBeNull()
    expect(queryByText('Game D')).toBeNull()
  })

  it('shift-clicking from a year down to a specific day does not pull in a later sibling day', () => {
    const rows: GameRow[] = [
      { id: 1, name: 'Game A', released: '2023-05-14' },
      { id: 2, name: 'Game B', released: '2023-05-20' },
      { id: 3, name: 'Game C', released: '2021-01-02' },
      { id: 4, name: 'Game D', released: '2024-07-01' },
    ]
    const { getByText, getByLabelText, container, queryByText } = render(
      <DataTable data={rows} columns={DATE_COLS} />,
    )
    fireEvent.click(getByText('Filter'))
    fireEvent.click(toggleFor(container, '2023'))
    fireEvent.click(toggleFor(container, 'May'))
    fireEvent.click(getByLabelText('2021', { exact: false }))
    fireEvent.click(dayCheckbox(container, '14'), { shiftKey: true })
    // The range is a chronological interval (2021-01-02 through 2023-05-14), not a sweep over
    // rendered rows — so day 20 (chronologically after the target) must stay excluded even
    // though the "2023" year row sits between the anchor and the target.
    expect(getByText('Game A')).toBeTruthy()
    expect(getByText('Game C')).toBeTruthy()
    expect(queryByText('Game B')).toBeNull()
    expect(queryByText('Game D')).toBeNull()
  })

  it('renders 2 native date inputs above the tree for a date column', () => {
    const { getByText } = render(<DataTable data={DATE_ROWS} columns={DATE_COLS} />)
    fireEvent.click(getByText('Filter'))
    expect(
      (screen.getByLabelText(/ Min$/, { selector: 'input[type="date"]' }) as HTMLInputElement).type,
    ).toBe('date')
    expect(
      (screen.getByLabelText(/ Max$/, { selector: 'input[type="date"]' }) as HTMLInputElement).type,
    ).toBe('date')
  })

  it("defaults the date inputs to the column's earliest/latest date when no filter is set", () => {
    const { getByText } = render(<DataTable data={DATE_ROWS} columns={DATE_COLS} />)
    fireEvent.click(getByText('Filter'))
    expect(
      (screen.getByLabelText(/ Min$/, { selector: 'input[type="date"]' }) as HTMLInputElement)
        .value,
    ).toBe('2021-01-02') // Game C
    expect(
      (screen.getByLabelText(/ Max$/, { selector: 'input[type="date"]' }) as HTMLInputElement)
        .value,
    ).toBe('2023-05-20') // Game B
  })

  it('a date range narrows the tree itself and filters rows, without needing a checkbox ticked', () => {
    const { getByText, queryByText, container } = render(
      <DataTable data={DATE_ROWS} columns={DATE_COLS} />,
    )
    fireEvent.click(getByText('Filter'))
    fireEvent.change(screen.getByLabelText(/ Min$/, { selector: 'input[type="date"]' }), {
      target: { value: '2022-01-01' },
    })
    // The 2021 year (Game C) drops out of the tree entirely — narrowed like a search term, not
    // merely ANDed onto the final result once a checkbox is ticked.
    expect(queryByText('2021')).toBeNull()
    expect(getByText('2023')).toBeTruthy()
    expect(container.querySelectorAll('tbody tr')).toHaveLength(2) // Game A, Game B
  })

  it("a date range slider has epoch-based bounds matching the column's actual min/max date", () => {
    const { getByText, container } = render(<DataTable data={DATE_ROWS} columns={DATE_COLS} />)
    fireEvent.click(getByText('Filter'))
    const thumbs = container.querySelectorAll<HTMLInputElement>('input[type="range"]')
    expect(thumbs).toHaveLength(2)
    expect(Number(thumbs[0].min)).toBe(new Date(2021, 0, 2).getTime())
    expect(Number(thumbs[0].max)).toBe(new Date(2023, 4, 20).getTime())
  })

  it('marks the date column with a clear button and an active-bar chip once a range filter is set, with no checkbox ticked', () => {
    const { getByText, getAllByText, container } = render(
      <DataTable data={DATE_ROWS} columns={DATE_COLS} />,
    )
    fireEvent.click(getByText('Filter'))
    fireEvent.change(screen.getByLabelText(/ Min$/, { selector: 'input[type="date"]' }), {
      target: { value: '2022-01-01' },
    })
    const releasedItem = getAllByText('Released').find((el) => el.closest('th') === null)!
    const row = releasedItem.closest('[data-filter-row-key]')!
    expect(row.querySelectorAll('button')).toHaveLength(2)
    const chip = [...container.querySelectorAll('span')].find((el) =>
      el.textContent?.includes('Released: ≥ 2022-01-01'),
    )
    expect(chip).toBeTruthy()
  })

  it("clicking a date range filter's active-bar chip clears it, restoring the full tree and rows", () => {
    const { getByText, queryByText, container } = render(
      <DataTable data={DATE_ROWS} columns={DATE_COLS} />,
    )
    fireEvent.click(getByText('Filter'))
    fireEvent.change(screen.getByLabelText(/ Min$/, { selector: 'input[type="date"]' }), {
      target: { value: '2022-01-01' },
    })
    expect(queryByText('2021')).toBeNull()
    // The × is now a real <button>, a sibling of the chip's own body button — see
    // "Active-bar chip click actions".
    const chipX = [...container.querySelectorAll('span')]
      .find((el) => el.textContent?.trim().startsWith('Released: ≥ 2022-01-01'))!
      .querySelector('button:last-child')!
    fireEvent.click(chipX)
    expect(getByText('2021')).toBeTruthy()
    expect(container.querySelectorAll('tbody tr')).toHaveLength(3)
  })
})

describe('DataTable — search clear button', () => {
  it('does not render a clear button when the search query is empty', () => {
    const { queryByTitle } = render(<DataTable data={ROWS} columns={COLS} />)
    expect(queryByTitle('Clear search')).toBeNull()
  })

  it('renders and wires up a clear button once the search query is non-empty', () => {
    const { getByPlaceholderText, getByTitle, queryByTitle } = render(
      <DataTable data={ROWS} columns={COLS} />,
    )
    const input = getByPlaceholderText('Search…') as HTMLInputElement
    fireEvent.change(input, { target: { value: 'ali' } })
    expect(input.value).toBe('ali')
    fireEvent.click(getByTitle('Clear search'))
    expect(input.value).toBe('')
    expect(queryByTitle('Clear search')).toBeNull()
  })
})

describe('DataTable — showSearch', () => {
  it('hides the search box when showSearch is false', () => {
    const { queryByPlaceholderText } = render(
      <DataTable data={ROWS} columns={COLS} showSearch={false} />,
    )
    expect(queryByPlaceholderText('Search…')).toBeNull()
  })

  it('shows the search box by default', () => {
    const { queryByPlaceholderText } = render(<DataTable data={ROWS} columns={COLS} />)
    expect(queryByPlaceholderText('Search…')).not.toBeNull()
  })
})

describe('DataTable — range presets', () => {
  it('sets the range from a preset, names the chip after it, and clears on a second click', () => {
    const cols: ColumnDef<Row>[] = [
      { key: 'name', label: 'Name' },
      { key: 'score', label: 'Score', type: 'number', rangePresets: [{ label: 'top', min: 80 }] },
    ]
    const { getByText, getAllByText, container } = render(<DataTable data={ROWS} columns={cols} />)
    fireEvent.click(getByText('Filter'))
    fireEvent.click(getAllByText('Score').find((el) => el.closest('th') === null)!)
    const top = screen.getByRole('button', { name: 'top' })
    fireEvent.click(top)
    expect(container.querySelectorAll('tbody tr')).toHaveLength(1) // Alice (90)
    expect(top.getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByRole('button', { name: 'Score: top' })).toBeTruthy()
    fireEvent.click(top)
    expect(container.querySelectorAll('tbody tr')).toHaveLength(2)
    expect(top.getAttribute('aria-pressed')).toBe('false')
  })
})

describe('DataTable — filter checklist counts', () => {
  it('formats them with the formatCount label', () => {
    const { getByText, container } = render(
      <DataTable data={ROWS} columns={COLS} labels={{ formatCount: (n) => `#${n}` }} />,
    )
    fireEvent.click(getByText('Filter'))
    const counts = [...container.querySelectorAll('.dt-filter-count')].map((c) => c.textContent)
    expect(counts.length).toBeGreaterThan(0)
    expect(counts.every((c) => /^#\d+$/.test(c ?? ''))).toBe(true)
  })
})

describe('DataTable — currentRow', () => {
  it('marks the current row with aria-current and dt-tr--current, following the prop', () => {
    const { container, rerender } = render(
      <DataTable data={ROWS} columns={COLS} currentRow={ROWS[1]} />,
    )
    const marked = () => [...container.querySelectorAll('tbody tr[aria-current="true"]')]
    expect(marked()).toHaveLength(1)
    expect(marked()[0].textContent).toContain(ROWS[1].name)
    expect(container.querySelector('.dt-tr--current')).toBe(marked()[0])
    rerender(<DataTable data={ROWS} columns={COLS} currentRow={null} />)
    expect(marked()).toHaveLength(0)
    expect(container.querySelector('.dt-tr--current')).toBeNull()
  })

  it('matches the current row by getRowId after a refetch', () => {
    const refetched = ROWS.map((r) => ({ ...r }))
    const { container } = render(
      <DataTable data={refetched} columns={COLS} getRowId={(r) => r.id} currentRow={ROWS[1]} />,
    )
    const marked = [...container.querySelectorAll('tbody tr[aria-current="true"]')]
    expect(marked).toHaveLength(1)
    expect(marked[0].textContent).toContain(ROWS[1].name)
  })

  it('adds rowClass after the built-in row classes, following the prop', () => {
    const expired = (r: Row) => (r.name === 'Bob' ? 'is-expired dimmed' : undefined)
    const { container, rerender } = render(
      <DataTable data={ROWS} columns={COLS} currentRow={ROWS[1]} rowClass={expired} />,
    )
    const rows = [...container.querySelectorAll('tbody tr.dt-tr')]
    expect(rows.map((tr) => tr.className)).toEqual([
      'dt-tr',
      'dt-tr dt-tr--odd dt-tr--current is-expired dimmed',
    ])
    rerender(<DataTable data={ROWS} columns={COLS} rowClass={() => undefined} />)
    expect(container.querySelector('.is-expired')).toBeNull()
  })
})

describe('DataTable — empty toolbar', () => {
  const BARE: ColumnDef<Row>[] = [
    { key: 'name', label: 'Name', sortable: false, filterable: false, groupable: false },
  ]
  const SORT_ONLY: ColumnDef<Row>[] = [
    { key: 'name', label: 'Name', filterable: false, groupable: false },
  ]

  it('renders no toolbar when no control applies', () => {
    const { container } = render(<DataTable data={ROWS} columns={BARE} showSearch={false} />)
    expect(container.querySelector('.dt-toolbar')).toBeNull()
    expect(container.querySelector('.dt-active-bar')).not.toBeNull()
  })

  it('renders it for toolbarEnd, not for an initial view alone, without a lone divider', () => {
    const withEnd = render(
      <DataTable
        data={ROWS}
        columns={BARE}
        showSearch={false}
        toolbarEnd={<button>Share</button>}
      />,
    )
    expect(withEnd.container.querySelector('.dt-toolbar-end')).not.toBeNull()
    expect(withEnd.container.querySelector('.dt-toolbar-divider')).toBeNull()
    // An initial view is what "Clear all" returns to: nothing to clear yet
    const initial = render(
      <DataTable
        data={ROWS}
        columns={BARE}
        showSearch={false}
        initialViewState={{ searchQuery: 'a' }}
      />,
    )
    expect(initial.container.querySelector('.dt-toolbar')).toBeNull()
  })

  it('draws the divider only with controls on both sides', () => {
    const { container } = render(<DataTable data={ROWS} columns={SORT_ONLY} showSearch={false} />)
    expect(container.querySelector('.dt-toolbar')).not.toBeNull()
    expect(container.querySelector('.dt-toolbar-divider')).toBeNull()
  })
})

describe('DataTable — toolbarEnd', () => {
  it('renders toolbarEnd as the last child of the toolbar actions row', () => {
    const { container, getByText } = render(
      <DataTable data={ROWS} columns={COLS} toolbarEnd={<button>Share</button>} />,
    )
    const end = container.querySelector<HTMLElement>('.dt-toolbar-end')!
    expect(end.contains(getByText('Share'))).toBe(true)
    expect(end.parentElement!.lastElementChild).toBe(end)
    expect(getComputedStyle(end).marginLeft).toBe('auto')
  })

  it('sits right after "Clear all" when that is shown', () => {
    const { container, getAllByPlaceholderText } = render(
      <DataTable data={ROWS} columns={COLS} toolbarEnd={<button>Share</button>} />,
    )
    fireEvent.change(getAllByPlaceholderText('Search…')[0], { target: { value: 'ali' } })
    const end = container.querySelector<HTMLElement>('.dt-toolbar-end')!
    expect(end.previousElementSibling?.textContent).toContain('Clear all')
    expect(getComputedStyle(end).marginLeft).toBe('0px')
  })

  it('renders no toolbar-end wrapper when toolbarEnd is absent or false', () => {
    const { container, rerender } = render(<DataTable data={ROWS} columns={COLS} />)
    expect(container.querySelector('.dt-toolbar-end')).toBeNull()
    rerender(<DataTable data={ROWS} columns={COLS} toolbarEnd={false} />)
    expect(container.querySelector('.dt-toolbar-end')).toBeNull()
  })

  it('moves toolbarEnd before the search box on a phone, so it ends the first line', () => {
    const restore = stubMatchMedia(true)
    try {
      const { container, getAllByPlaceholderText } = render(
        <DataTable data={ROWS} columns={COLS} toolbarEnd={<button>Share</button>} />,
      )
      fireEvent.change(getAllByPlaceholderText('Search…')[0], { target: { value: 'ali' } })
      const end = container.querySelector<HTMLElement>('.dt-toolbar-end')!
      const search = getAllByPlaceholderText('Search…')[0]
      expect(end.compareDocumentPosition(search) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      expect(getComputedStyle(end).marginLeft).toBe('auto')
    } finally {
      restore()
    }
  })
})

// Draggable dropdown rows (active sort/group/column entries) vs. the table's own draggable
// <th> headers are told apart by tag — this excludes the headers so container-wide queries only
// ever see the dropdown's own rows.
function draggableRows(container: HTMLElement): HTMLElement[] {
  return [...container.querySelectorAll<HTMLElement>('[draggable="true"]:not(th)')]
}

// Both the table header and the dropdown itself render a column's label as text, so "not inside
// a <th>" is what isolates the dropdown's own copy — mirrors the existing filter-dropdown tests'
// `.find((el) => el.closest('th') === null)` idiom above.
function ddCopyOf(getAllByText: (text: string) => HTMLElement[], label: string): HTMLElement {
  return getAllByText(label).find((el) => el.closest('th') === null)!
}

// jsdom has no DragEvent constructor, so testing-library's fireEvent.dragOver/.drop fall back to
// a plain Event whose EventInit silently drops unrecognized keys like clientY. A real MouseEvent
// (which jsdom does support, clientY included) is needed for tests exercising the
// before/after-target cursor-position math.
function dragEvtAt(type: string, clientY: number): Event {
  return new MouseEvent(type, { bubbles: true, cancelable: true, clientY })
}

describe('DataTable — sort dropdown', () => {
  const SORT_COLS: ColumnDef<Row>[] = [
    { key: 'name', label: 'Name' },
    { key: 'score', label: 'Score', type: 'number' },
  ]

  it('lists a not-yet-sorted column under the add section as a real button', () => {
    const { getByText, getAllByText } = render(<DataTable data={ROWS} columns={SORT_COLS} />)
    fireEvent.click(getByText('Sort'))
    expect(ddCopyOf(getAllByText, 'Score').closest('button')).not.toBeNull()
  })

  it('clicking an add-list column adds it ascending, and clicking the active row toggles direction', () => {
    const { getByText, getAllByText, container } = render(
      <DataTable data={ROWS} columns={SORT_COLS} />,
    )
    fireEvent.click(getByText('Sort'))
    fireEvent.click(ddCopyOf(getAllByText, 'Score').closest('button')!)
    let names = [...container.querySelectorAll('tbody tr td:first-child')].map(
      (td) => td.textContent,
    )
    expect(names).toEqual(['Bob', 'Alice']) // 60, 90 — ascending

    fireEvent.click(ddCopyOf(getAllByText, 'Score').closest('[draggable="true"]')!)
    names = [...container.querySelectorAll('tbody tr td:first-child')].map((td) => td.textContent)
    expect(names).toEqual(['Alice', 'Bob']) // 90, 60 — descending
  })

  it('the × button removes the sort and moves the column back to the add section', () => {
    const { getByText, getAllByText, container } = render(
      <DataTable data={ROWS} columns={SORT_COLS} />,
    )
    fireEvent.click(getByText('Sort'))
    fireEvent.click(ddCopyOf(getAllByText, 'Score').closest('button')!)
    const activeRow = ddCopyOf(getAllByText, 'Score').closest('[draggable="true"]')!
    const removeBtn = [...activeRow.querySelectorAll('button')].find((b) => b.textContent === '×')!
    fireEvent.click(removeBtn)
    expect(ddCopyOf(getAllByText, 'Score').closest('button')).not.toBeNull()
    const names = [...container.querySelectorAll('tbody tr td:first-child')].map(
      (td) => td.textContent,
    )
    expect(names).toEqual(['Alice', 'Bob']) // original order, no longer sorted
  })

  it('names what each toolbar clear button clears in a modifier class, for locale-proof styling', () => {
    const { container } = render(
      <DataTable
        data={ROWS}
        columns={COLS.map((c) => ({ ...c, groupable: true }))}
        initialViewState={{
          groupBy: ['name'],
          sorts: [{ key: 'score', dir: 'asc' }],
          filters: { name: ['Alice'] },
        }}
      />,
    )
    const classes = [...container.querySelectorAll('.dt-btn-clear')].map((b) => b.classList[1])
    expect(classes).toEqual([
      'dt-btn-clear--groups',
      'dt-btn-clear--sorts',
      'dt-btn-clear--filters',
    ])
  })

  it('the Sort toolbar button has no clear-sorts button until a sort is active', () => {
    const { queryByTitle } = render(<DataTable data={ROWS} columns={SORT_COLS} />)
    expect(queryByTitle('Clear sorts')).toBeNull()
  })

  it('the toolbar clear-sorts button clears all sorts without opening the dropdown', () => {
    const { getAllByText, getByTitle, container, queryByText } = render(
      <DataTable data={ROWS} columns={SORT_COLS} />,
    )
    const sortToggle = () =>
      [...container.querySelectorAll('button')].find((b) => b.textContent?.startsWith('Sort'))!
    fireEvent.click(sortToggle())
    fireEvent.click(ddCopyOf(getAllByText, 'Score').closest('button')!)
    fireEvent.click(sortToggle()) // close it

    fireEvent.click(getByTitle('Clear sorts'))
    expect(queryByText('Active sorts')).toBeNull() // still closed, not reopened by the click
    const names = [...container.querySelectorAll('tbody tr td:first-child')].map(
      (td) => td.textContent,
    )
    expect(names).toEqual(['Alice', 'Bob']) // original order, no longer sorted
  })

  it('dragging an active sort row onto another reorders priority', () => {
    const { getByText, getAllByText, container } = render(
      <DataTable data={ROWS} columns={SORT_COLS} />,
    )
    fireEvent.click(getByText('Sort'))
    fireEvent.click(ddCopyOf(getAllByText, 'Name').closest('button')!)
    fireEvent.click(ddCopyOf(getAllByText, 'Score').closest('button')!)

    const [nameRow, scoreRow] = draggableRows(container)
    fireEvent.dragStart(scoreRow)
    fireEvent.dragOver(nameRow)
    fireEvent.drop(nameRow)
    const after = draggableRows(container)
    expect(after[0].textContent).toContain('Score')
    expect(after[1].textContent).toContain('Name')
  })

  it('dropping past the last active sort row moves the dragged row to the end', () => {
    const cols: ColumnDef<Row>[] = [...SORT_COLS, { key: 'id', label: 'Id', type: 'number' }]
    const { getByText, getAllByText, container } = render(<DataTable data={ROWS} columns={cols} />)
    fireEvent.click(getByText('Sort'))
    fireEvent.click(ddCopyOf(getAllByText, 'Name').closest('button')!)
    fireEvent.click(ddCopyOf(getAllByText, 'Score').closest('button')!)
    fireEvent.click(ddCopyOf(getAllByText, 'Id').closest('button')!)

    const [nameRow, , idRow] = draggableRows(container)
    // jsdom has no layout engine — getBoundingClientRect() returns all zeros unless stubbed.
    idRow.getBoundingClientRect = () => ({ top: 20, bottom: 40, height: 20 }) as DOMRect
    const panel = nameRow.parentElement! // the dropdown panel itself — a row's direct parent

    fireEvent.dragStart(nameRow)
    // Pointer is well below the last active row (id), over dead space (blank space in the
    // dropdown panel below the last row) that carries no active-row identity of its own — this
    // used to silently reject the drop entirely. jsdom has no DragEvent constructor, so
    // fireEvent.dragOver/.drop fall back to a plain Event that drops any clientY passed in
    // `init` — dispatching a real MouseEvent directly is what's needed to exercise the
    // before/after cursor-position math.
    fireEvent(panel, dragEvtAt('dragover', 100))
    fireEvent(panel, dragEvtAt('drop', 100))

    const after = draggableRows(container)
    expect(after.map((r) => r.textContent)).toEqual([
      expect.stringContaining('Score'),
      expect.stringContaining('Id'),
      expect.stringContaining('Name'),
    ])
  })

  it('dropping on the bottom half of the last active sort row moves the dragged row after it', () => {
    const { getByText, getAllByText, container } = render(
      <DataTable data={ROWS} columns={SORT_COLS} />,
    )
    fireEvent.click(getByText('Sort'))
    fireEvent.click(ddCopyOf(getAllByText, 'Name').closest('button')!)
    fireEvent.click(ddCopyOf(getAllByText, 'Score').closest('button')!)

    const [nameRow, scoreRow] = draggableRows(container)
    scoreRow.getBoundingClientRect = () => ({ top: 20, bottom: 40, height: 20 }) as DOMRect

    fireEvent.dragStart(nameRow)
    // clientY 35 falls in scoreRow's bottom half (30–40) — should insert name *after* score,
    // not before it (which "insert before" alone could never express for the last row).
    fireEvent(scoreRow, dragEvtAt('dragover', 35))
    fireEvent(scoreRow, dragEvtAt('drop', 35))

    const after = draggableRows(container)
    expect(after[0].textContent).toContain('Score')
    expect(after[1].textContent).toContain('Name')
  })

  it('Alt+ArrowUp on a focused active sort row reorders priority', () => {
    const { getByText, getAllByText, container } = render(
      <DataTable data={ROWS} columns={SORT_COLS} />,
    )
    fireEvent.click(getByText('Sort'))
    fireEvent.click(ddCopyOf(getAllByText, 'Name').closest('button')!)
    fireEvent.click(ddCopyOf(getAllByText, 'Score').closest('button')!)

    const scoreRow = draggableRows(container)[1]
    scoreRow.focus()
    fireEvent.keyDown(scoreRow, { key: 'ArrowUp', altKey: true })
    const after = draggableRows(container)
    expect(after[0].textContent).toContain('Score')
    expect(after[1].textContent).toContain('Name')
    // React keeps the same DOM node in place across this reorder (stable `key`), so focus stays
    // put with no explicit refocus needed — unlike Vue/Solid, which lose it here and need one
    // (see their own equivalent tests/fix).
    expect(document.activeElement).toBe(after[0])
  })

  it("Alt+ArrowUp on the first active sort row isn't default-prevented (no neighbor)", () => {
    const { getByText, getAllByText, container } = render(
      <DataTable data={ROWS} columns={SORT_COLS} />,
    )
    fireEvent.click(getByText('Sort'))
    fireEvent.click(ddCopyOf(getAllByText, 'Name').closest('button')!)
    fireEvent.click(ddCopyOf(getAllByText, 'Score').closest('button')!)

    expect(fireEvent.keyDown(draggableRows(container)[0], { key: 'ArrowUp', altKey: true })).toBe(
      true,
    )
  })
})

// The table header and the dropdown's own copy of a column label share text, so pick the one
// actually inside a <th> — the inverse of `ddCopyOf` above.
function headerOf(getAllByText: (text: string) => HTMLElement[], label: string): HTMLElement {
  return getAllByText(label)
    .find((el) => el.closest('th') !== null)!
    .closest('th')!
}

describe('DataTable — header click sort', () => {
  const SORT_COLS: ColumnDef<Row>[] = [
    { key: 'name', label: 'Name' },
    { key: 'score', label: 'Score', type: 'number' },
  ]

  it('clicking a header sorts ascending, clicking again reverses to descending', () => {
    const { getAllByText, container } = render(<DataTable data={ROWS} columns={SORT_COLS} />)
    fireEvent.click(headerOf(getAllByText, 'Score'))
    let names = [...container.querySelectorAll('tbody tr td:first-child')].map(
      (td) => td.textContent,
    )
    expect(names).toEqual(['Bob', 'Alice']) // 60, 90 — ascending

    fireEvent.click(headerOf(getAllByText, 'Score'))
    names = [...container.querySelectorAll('tbody tr td:first-child')].map((td) => td.textContent)
    expect(names).toEqual(['Alice', 'Bob']) // 90, 60 — descending
  })

  it('clicking a third time clears the sort', () => {
    const { getAllByText, container } = render(<DataTable data={ROWS} columns={SORT_COLS} />)
    fireEvent.click(headerOf(getAllByText, 'Score'))
    fireEvent.click(headerOf(getAllByText, 'Score'))
    fireEvent.click(headerOf(getAllByText, 'Score'))
    const names = [...container.querySelectorAll('tbody tr td:first-child')].map(
      (td) => td.textContent,
    )
    expect(names).toEqual(['Alice', 'Bob']) // original order, no longer sorted
  })

  it('plain-clicking a different header replaces the sort instead of appending to it', () => {
    const { getAllByText, container } = render(<DataTable data={ROWS} columns={SORT_COLS} />)
    fireEvent.click(headerOf(getAllByText, 'Name'))
    fireEvent.click(headerOf(getAllByText, 'Score'))
    // Only Score's arrow shows — Name is no longer sorted.
    expect(headerOf(getAllByText, 'Name').textContent).not.toMatch(/[↑↓]/)
    const names = [...container.querySelectorAll('tbody tr td:first-child')].map(
      (td) => td.textContent,
    )
    expect(names).toEqual(['Bob', 'Alice']) // sorted by score alone, ascending
  })

  it('shift-clicking a header appends it to the existing sort instead of replacing it', () => {
    const { getAllByText, container } = render(<DataTable data={ROWS} columns={SORT_COLS} />)
    fireEvent.click(headerOf(getAllByText, 'Name'))
    fireEvent.click(headerOf(getAllByText, 'Score'), { shiftKey: true })
    expect(headerOf(getAllByText, 'Name').textContent).toMatch(/[↑↓]/)
    expect(headerOf(getAllByText, 'Score').textContent).toMatch(/[↑↓]/)
    const names = [...container.querySelectorAll('tbody tr td:first-child')].map(
      (td) => td.textContent,
    )
    expect(names).toEqual(['Alice', 'Bob']) // sorted by name asc (score is only a tiebreaker)
  })

  it('shift-clicking an already-sorted column flips its direction in place, without removing it', () => {
    const { getAllByText } = render(<DataTable data={ROWS} columns={SORT_COLS} />)
    fireEvent.click(headerOf(getAllByText, 'Name'))
    fireEvent.click(headerOf(getAllByText, 'Score'), { shiftKey: true })
    fireEvent.click(headerOf(getAllByText, 'Score'), { shiftKey: true })
    expect(headerOf(getAllByText, 'Score').textContent).toContain('2↓')
    // A third shift-click flips it back to asc rather than removing it from the stack.
    fireEvent.click(headerOf(getAllByText, 'Score'), { shiftKey: true })
    expect(headerOf(getAllByText, 'Score').textContent).toContain('2↑')
  })

  it('sortable: false makes a header click/shift-click a no-op', () => {
    const cols: ColumnDef<Row>[] = [
      { key: 'name', label: 'Name', sortable: false },
      { key: 'score', label: 'Score', type: 'number' },
    ]
    const { getAllByText, container } = render(<DataTable data={ROWS} columns={cols} />)
    fireEvent.click(headerOf(getAllByText, 'Name'))
    fireEvent.click(headerOf(getAllByText, 'Name'), { shiftKey: true })
    expect(headerOf(getAllByText, 'Name').textContent).not.toMatch(/[↑↓]/)
    const names = [...container.querySelectorAll('tbody tr td:first-child')].map(
      (td) => td.textContent,
    )
    expect(names).toEqual(['Alice', 'Bob']) // unchanged, original order
  })

  it("sortable: false excludes the column from the Sort dropdown's addable list", () => {
    const cols: ColumnDef<Row>[] = [
      { key: 'name', label: 'Name', sortable: false },
      { key: 'score', label: 'Score', type: 'number' },
    ]
    const { getByText, getAllByText, queryAllByText } = render(
      <DataTable data={ROWS} columns={cols} />,
    )
    fireEvent.click(getByText('Sort'))
    expect(queryAllByText('Name').some((el) => el.closest('th') === null)).toBe(false)
    expect(ddCopyOf(getAllByText, 'Score').closest('button')).not.toBeNull()
  })

  it('hides the Sort toolbar button entirely when every column is sortable: false', () => {
    const cols: ColumnDef<Row>[] = [
      { key: 'name', label: 'Name', sortable: false },
      { key: 'score', label: 'Score', type: 'number', sortable: false },
    ]
    const { queryByText } = render(<DataTable data={ROWS} columns={cols} />)
    expect(queryByText('Sort')).toBeNull()
  })

  it('hides the Columns toolbar button when showColumns is false', () => {
    const { queryByText } = render(<DataTable data={ROWS} columns={COLS} showColumns={false} />)
    expect(queryByText('Columns')).toBeNull()
  })

  it('hides the Columns toolbar button entirely when there are fewer than 2 columns', () => {
    const oneCol: ColumnDef<Row>[] = [{ key: 'name', label: 'Name' }]
    const { queryByText } = render(<DataTable data={ROWS} columns={oneCol} />)
    expect(queryByText('Columns')).toBeNull()
  })

  it('a single sorted column shows only the direction arrow, no index number', () => {
    const { getAllByText } = render(<DataTable data={ROWS} columns={SORT_COLS} />)
    fireEvent.click(headerOf(getAllByText, 'Score'))
    expect(headerOf(getAllByText, 'Score').textContent).toContain('↑')
    expect(headerOf(getAllByText, 'Score').textContent).not.toMatch(/\d/)
  })

  it('shows an index number on each header once more than one column is sorted', () => {
    const { getAllByText } = render(<DataTable data={ROWS} columns={SORT_COLS} />)
    fireEvent.click(headerOf(getAllByText, 'Name'))
    fireEvent.click(headerOf(getAllByText, 'Score'), { shiftKey: true })
    expect(headerOf(getAllByText, 'Name').textContent).toContain('1↑')
    expect(headerOf(getAllByText, 'Score').textContent).toContain('2↑')
  })

  it('a sort on a grouped-out column is not numbered and does not shift visible headers’ numbers', () => {
    interface DeptRow extends Row {
      dept: string
    }
    const cols: ColumnDef<DeptRow>[] = [
      { key: 'name', label: 'Name' },
      { key: 'score', label: 'Score', type: 'number' },
      { key: 'dept', label: 'Dept', groupable: true },
    ]
    const rows: DeptRow[] = ROWS.map((r) => ({ ...r, dept: r.name === 'Alice' ? 'Eng' : 'HR' }))
    const { getByText, getAllByText } = render(<DataTable data={rows} columns={cols} />)
    // Sort by dept while it still has a header, then group by it — its sort entry (used to order
    // the groups) stays in `sorts`, but dept no longer has a header to show a number on.
    fireEvent.click(headerOf(getAllByText, 'Dept'))
    fireEvent.click(getByText('Group'))
    fireEvent.click(ddCopyOf(getAllByText, 'Dept').closest('button')!)
    fireEvent.click(headerOf(getAllByText, 'Score'), { shiftKey: true })
    // Only Score has a visible header, so no number — not "2", which would imply a missing "1".
    expect(headerOf(getAllByText, 'Score').textContent).toContain('↑')
    expect(headerOf(getAllByText, 'Score').textContent).not.toMatch(/\d/)
    expect(getAllByText('Dept').every((el) => el.closest('th') === null)).toBe(true) // header removed by grouping
  })
})

describe('DataTable — group dropdown', () => {
  const GROUP_COLS: ColumnDef<Row>[] = [
    { key: 'name', label: 'Name', groupable: true },
    { key: 'score', label: 'Score', type: 'number', groupable: true },
    { key: 'note', label: 'Note', value: () => '', groupable: false },
  ]

  it('offers every column unless it sets groupable: false', () => {
    const cols: ColumnDef<Row>[] = [
      { key: 'name', label: 'Name' },
      { key: 'score', label: 'Score', type: 'number', groupable: false },
    ]
    const { getByText, getAllByText, queryAllByText } = render(
      <DataTable data={ROWS} columns={cols} />,
    )
    fireEvent.click(getByText('Group'))
    expect(ddCopyOf(getAllByText, 'Name').closest('button')).not.toBeNull()
    expect(queryAllByText('Score').filter((el) => el.closest('th') === null)).toEqual([])
  })

  it('offers no grouping that would leave no column shown', () => {
    const cols: ColumnDef<Row>[] = [{ key: 'name', label: 'Name' }]
    const { queryByText } = render(<DataTable data={ROWS} columns={cols} />)
    expect(queryByText('Group')).toBeNull()
  })

  it('lists a not-yet-grouped column under the add section as a real button', () => {
    const { getByText, getAllByText } = render(<DataTable data={ROWS} columns={GROUP_COLS} />)
    fireEvent.click(getByText('Group'))
    expect(ddCopyOf(getAllByText, 'Score').closest('button')).not.toBeNull()
  })

  it('the × button removes the group and moves the column back to the add section', () => {
    const { getByText, getAllByText, container } = render(
      <DataTable data={ROWS} columns={GROUP_COLS} />,
    )
    fireEvent.click(getByText('Group'))
    fireEvent.click(ddCopyOf(getAllByText, 'Score').closest('button')!)
    expect(container.querySelector('[draggable="true"]:not(th)')).not.toBeNull()
    const activeRow = ddCopyOf(getAllByText, 'Score').closest('[draggable="true"]')!
    const removeBtn = [...activeRow.querySelectorAll('button')].find((b) => b.textContent === '×')!
    fireEvent.click(removeBtn)
    expect(ddCopyOf(getAllByText, 'Score').closest('button')).not.toBeNull()
  })

  it('the Group toolbar button has no clear-groups button until a group is active', () => {
    const { queryByTitle } = render(<DataTable data={ROWS} columns={GROUP_COLS} />)
    expect(queryByTitle('Clear groups')).toBeNull()
  })

  it('the toolbar clear-groups button clears all groups without opening the dropdown', () => {
    const { getAllByText, getByTitle, container, queryByText } = render(
      <DataTable data={ROWS} columns={GROUP_COLS} />,
    )
    const groupToggle = () =>
      [...container.querySelectorAll('button')].find((b) => b.textContent?.startsWith('Group'))!
    fireEvent.click(groupToggle())
    fireEvent.click(ddCopyOf(getAllByText, 'Score').closest('button')!)
    fireEvent.click(groupToggle()) // close it

    fireEvent.click(getByTitle('Clear groups'))
    expect(queryByText('Active groups')).toBeNull() // still closed, not reopened by the click
    expect(container.querySelector('[draggable="true"]:not(th)')).toBeNull()
  })

  it('dragging an active group row onto another reorders priority', () => {
    const { getByText, getAllByText, container } = render(
      <DataTable data={ROWS} columns={GROUP_COLS} />,
    )
    fireEvent.click(getByText('Group'))
    fireEvent.click(ddCopyOf(getAllByText, 'Name').closest('button')!)
    fireEvent.click(ddCopyOf(getAllByText, 'Score').closest('button')!)

    const [nameRow, scoreRow] = draggableRows(container)
    fireEvent.dragStart(scoreRow)
    fireEvent.dragOver(nameRow)
    fireEvent.drop(nameRow)
    const after = draggableRows(container)
    expect(after[0].textContent).toContain('Score')
    expect(after[1].textContent).toContain('Name')
  })

  it('Alt+ArrowUp on a focused active group row reorders priority and keeps focus', () => {
    const { getByText, getAllByText, container } = render(
      <DataTable data={ROWS} columns={GROUP_COLS} />,
    )
    fireEvent.click(getByText('Group'))
    fireEvent.click(ddCopyOf(getAllByText, 'Name').closest('button')!)
    fireEvent.click(ddCopyOf(getAllByText, 'Score').closest('button')!)

    const scoreRow = draggableRows(container)[1]
    scoreRow.focus()
    fireEvent.keyDown(scoreRow, { key: 'ArrowUp', altKey: true })
    const after = draggableRows(container)
    expect(after[0].textContent).toContain('Score')
    expect(after[1].textContent).toContain('Name')
    // Same stable-`key` reasoning as the Sort/Columns equivalents above.
    expect(document.activeElement).toBe(after[0])
  })

  it('dropping past the last active group row moves the dragged row to the end', () => {
    const cols: ColumnDef<Row>[] = [
      ...GROUP_COLS,
      { key: 'id', label: 'Id', type: 'number', groupable: true },
    ]
    const { getByText, getAllByText, container } = render(<DataTable data={ROWS} columns={cols} />)
    fireEvent.click(getByText('Group'))
    fireEvent.click(ddCopyOf(getAllByText, 'Name').closest('button')!)
    fireEvent.click(ddCopyOf(getAllByText, 'Score').closest('button')!)
    fireEvent.click(ddCopyOf(getAllByText, 'Id').closest('button')!)

    const [nameRow, , idRow] = draggableRows(container)
    // jsdom has no layout engine — getBoundingClientRect() returns all zeros unless stubbed.
    idRow.getBoundingClientRect = () => ({ top: 20, bottom: 40, height: 20 }) as DOMRect
    const panel = nameRow.parentElement! // the dropdown panel itself — a row's direct parent

    fireEvent.dragStart(nameRow)
    fireEvent(panel, dragEvtAt('dragover', 100))
    fireEvent(panel, dragEvtAt('drop', 100))

    const after = draggableRows(container)
    expect(after.map((r) => r.textContent)).toEqual([
      expect.stringContaining('Score'),
      expect.stringContaining('Id'),
      expect.stringContaining('Name'),
    ])
  })

  it('dropping on the bottom half of the last active group row moves the dragged row after it', () => {
    const cols: ColumnDef<Row>[] = [
      ...GROUP_COLS,
      { key: 'id', label: 'Id', type: 'number', groupable: true },
    ]
    const { getByText, getAllByText, container } = render(<DataTable data={ROWS} columns={cols} />)
    fireEvent.click(getByText('Group'))
    fireEvent.click(ddCopyOf(getAllByText, 'Name').closest('button')!)
    fireEvent.click(ddCopyOf(getAllByText, 'Score').closest('button')!)
    fireEvent.click(ddCopyOf(getAllByText, 'Id').closest('button')!)

    const [nameRow, , idRow] = draggableRows(container)
    idRow.getBoundingClientRect = () => ({ top: 20, bottom: 40, height: 20 }) as DOMRect

    fireEvent.dragStart(nameRow)
    // clientY 35 falls in idRow's bottom half (30–40) — should insert name *after* id,
    // not before it (which "insert before" alone could never express for the last row).
    fireEvent(idRow, dragEvtAt('dragover', 35))
    fireEvent(idRow, dragEvtAt('drop', 35))

    const after = draggableRows(container)
    expect(after.map((r) => r.textContent)).toEqual([
      expect.stringContaining('Score'),
      expect.stringContaining('Id'),
      expect.stringContaining('Name'),
    ])
  })
})

describe('DataTable — columns dropdown', () => {
  it('column rows are draggable and reorder headers on drop, with no ▲▼ buttons', () => {
    const { getByText, container } = render(<DataTable data={ROWS} columns={COLS} />)
    fireEvent.click(getByText('Columns'))
    const rows = draggableRows(container)
    expect(rows).toHaveLength(COLS.length)
    expect([...container.querySelectorAll('button')].some((b) => b.textContent === '▲')).toBe(false)

    const [nameRow, scoreRow] = rows
    fireEvent.dragStart(scoreRow)
    fireEvent.dragOver(nameRow)
    fireEvent.drop(nameRow)
    const headers = [...container.querySelectorAll('th')].map((th) => th.textContent)
    expect(headers[0]).toContain('Score')
    expect(headers[1]).toContain('Name')
  })

  it('Alt+ArrowUp on a focused visible-column row reorders headers, its × still hides the column', () => {
    const { getByText, container } = render(<DataTable data={ROWS} columns={COLS} />)
    fireEvent.click(getByText('Columns'))
    const rows = draggableRows(container)
    rows[1].focus()
    fireEvent.keyDown(rows[1], { key: 'ArrowUp', altKey: true })
    let headers = [...container.querySelectorAll('th')].map((th) => th.textContent)
    expect(headers[0]).toContain('Score')
    // Same reasoning as the Sort dropdown's equivalent test above — React keeps the same
    // row node in place across the reorder, so focus stays put with no explicit refocus.
    const after = draggableRows(container)
    expect(document.activeElement).toBe(after[0])

    const removeBtn = after[0].querySelector<HTMLButtonElement>('button')!
    fireEvent.click(removeBtn)
    headers = [...container.querySelectorAll('th')].map((th) => th.textContent)
    expect(headers.some((h) => h?.includes('Score'))).toBe(false)
  })

  it('dropping past the last column row moves the dragged row to the end', () => {
    const cols: ColumnDef<Row>[] = [...COLS, { key: 'id', label: 'Id', type: 'number' }]
    const { getByText, container } = render(<DataTable data={ROWS} columns={cols} />)
    fireEvent.click(getByText('Columns'))
    const rows = draggableRows(container)
    const [nameRow, , idRow] = rows
    // jsdom has no layout engine — getBoundingClientRect() returns all zeros unless stubbed.
    idRow.getBoundingClientRect = () => ({ top: 20, bottom: 40, height: 20 }) as DOMRect
    const panel = nameRow.parentElement! // the dropdown panel itself — a row's direct parent

    fireEvent.dragStart(nameRow)
    fireEvent(panel, dragEvtAt('dragover', 100))
    fireEvent(panel, dragEvtAt('drop', 100))

    const headers = [...container.querySelectorAll('th')].map((th) => th.textContent)
    expect(headers[0]).toContain('Score')
    expect(headers[1]).toContain('Id')
    expect(headers[2]).toContain('Name')
  })

  it('dropping on the bottom half of the last column row moves the dragged row after it', () => {
    const cols: ColumnDef<Row>[] = [...COLS, { key: 'id', label: 'Id', type: 'number' }]
    const { getByText, container } = render(<DataTable data={ROWS} columns={cols} />)
    fireEvent.click(getByText('Columns'))
    const rows = draggableRows(container)
    const [nameRow, , idRow] = rows
    idRow.getBoundingClientRect = () => ({ top: 20, bottom: 40, height: 20 }) as DOMRect

    fireEvent.dragStart(nameRow)
    // clientY 35 falls in idRow's bottom half (30–40) — should insert name *after* id,
    // not before it (which "insert before" alone could never express for the last row).
    fireEvent(idRow, dragEvtAt('dragover', 35))
    fireEvent(idRow, dragEvtAt('drop', 35))

    const headers = [...container.querySelectorAll('th')].map((th) => th.textContent)
    expect(headers[0]).toContain('Score')
    expect(headers[1]).toContain('Id')
    expect(headers[2]).toContain('Name')
  })
})

describe('DataTable — Columns dropdown Visible/Available split', () => {
  interface VRow {
    id: number
    name: string
    score: number
  }
  const VCOLS: ColumnDef<VRow>[] = [
    { key: 'id', label: 'ID' },
    { key: 'name', label: 'Name' },
    { key: 'score', label: 'Score', type: 'number' },
  ]
  const VROWS: VRow[] = [{ id: 1, name: 'Alice', score: 90 }]

  function visibleLabels(container: HTMLElement): (string | undefined | null)[] {
    // Excludes the decorative drag-handle span (aria-hidden) that now renders before the label.
    return [...container.querySelectorAll('[data-col-row-key] span:not([aria-hidden])')].map(
      (el) => el.textContent,
    )
  }

  it('lists every visible column in table order, not alphabetized', () => {
    const { getByText, container } = render(<DataTable data={VROWS} columns={VCOLS} />)
    fireEvent.click(getByText('Columns'))
    expect(visibleLabels(container)).toEqual(['ID', 'Name', 'Score'])
  })

  it('the × button hides a column, moving it into Available', () => {
    const { getByText, container } = render(<DataTable data={VROWS} columns={VCOLS} />)
    fireEvent.click(getByText('Columns'))
    fireEvent.click(container.querySelector<HTMLButtonElement>('[data-col-row-key="id"] button')!)
    expect(visibleLabels(container)).toEqual(['Name', 'Score'])
    expect(container.querySelector('[data-col-key="id"]')?.textContent).toContain('ID')
  })

  it('Delete/Backspace on a focused visible row hides it, same as its × button', () => {
    const { getByText, container } = render(<DataTable data={VROWS} columns={VCOLS} />)
    fireEvent.click(getByText('Columns'))
    const row = container.querySelector<HTMLElement>('[data-col-row-key="id"]')!
    fireEvent.keyDown(row, { key: 'Delete' })
    expect(visibleLabels(container)).toEqual(['Name', 'Score'])
  })

  it('hiding the last visible column is a no-op (stays >= 1 visible)', () => {
    const { getByText, container } = render(<DataTable data={VROWS} columns={VCOLS} />)
    fireEvent.click(getByText('Columns'))
    fireEvent.click(container.querySelector<HTMLButtonElement>('[data-col-row-key="id"] button')!)
    fireEvent.click(container.querySelector<HTMLButtonElement>('[data-col-row-key="name"] button')!)
    expect(visibleLabels(container)).toEqual(['Score'])
    fireEvent.click(
      container.querySelector<HTMLButtonElement>('[data-col-row-key="score"] button')!,
    )
    expect(visibleLabels(container)).toEqual(['Score']) // unchanged
  })

  it('Alt+ArrowDown on a row moves it down one visible position', () => {
    const { getByText, container } = render(<DataTable data={VROWS} columns={VCOLS} />)
    fireEvent.click(getByText('Columns'))
    const idRow = container.querySelector<HTMLElement>('[data-col-row-key="id"]')!
    fireEvent.keyDown(idRow, { key: 'ArrowDown', altKey: true })
    expect(visibleLabels(container)).toEqual(['Name', 'ID', 'Score'])
  })

  it('Alt+ArrowDown skips a hidden column, reordering against the next visible one', () => {
    const { getByText, container } = render(<DataTable data={VROWS} columns={VCOLS} />)
    fireEvent.click(getByText('Columns'))
    fireEvent.click(container.querySelector<HTMLButtonElement>('[data-col-row-key="name"] button')!) // hide the one in between id/score
    expect(visibleLabels(container)).toEqual(['ID', 'Score'])
    const idRow = container.querySelector<HTMLElement>('[data-col-row-key="id"]')!
    fireEvent.keyDown(idRow, { key: 'ArrowDown', altKey: true })
    expect(visibleLabels(container)).toEqual(['Score', 'ID']) // not a no-op
  })

  it('lists hidden columns as plain addable rows, in table order', () => {
    const { getByText, container } = render(<DataTable data={VROWS} columns={VCOLS} />)
    fireEvent.click(getByText('Columns'))
    fireEvent.click(container.querySelector<HTMLButtonElement>('[data-col-row-key="id"] button')!)
    fireEvent.click(
      container.querySelector<HTMLButtonElement>('[data-col-row-key="score"] button')!,
    )
    expect(
      [...container.querySelectorAll('button[data-col-key]')].map((b) => b.textContent),
    ).toEqual(['ID', 'Score'])
  })

  it('clicking an addable row shows the column again and refocuses its new visible row', () => {
    const { getByText, container } = render(<DataTable data={VROWS} columns={VCOLS} />)
    fireEvent.click(getByText('Columns'))
    fireEvent.click(container.querySelector<HTMLButtonElement>('[data-col-row-key="id"] button')!)
    fireEvent.click(container.querySelector<HTMLButtonElement>('[data-col-key="id"]')!)
    expect(visibleLabels(container)).toEqual(['ID', 'Name', 'Score']) // reappears at its original position, not appended
    expect(document.activeElement).toBe(container.querySelector('[data-col-row-key="id"]'))
  })

  it('the search box stays mounted once every column is visible (no Available section, though)', () => {
    const { getByText, container } = render(<DataTable data={VROWS} columns={VCOLS} />)
    fireEvent.click(getByText('Columns'))
    expect(container.querySelector('input[data-dd-search]')).not.toBeNull()
    expect(container.querySelector('[data-category-header]')).toBeNull()
    expect(container.querySelector('button[data-col-key]')).toBeNull()
  })

  it('the search box never unmounts, even when the query matches nothing at all', () => {
    const { getByText, container } = render(<DataTable data={VROWS} columns={VCOLS} />)
    fireEvent.click(getByText('Columns'))
    const search = container.querySelector<HTMLInputElement>('input[data-dd-search]')!
    fireEvent.change(search, { target: { value: 'zzzz-no-match' } })
    expect(container.querySelector('input[data-dd-search]')).toBe(search)
    expect(visibleLabels(container)).toEqual([])
  })

  it('a search hides each section heading with no matching column', () => {
    const { getByText, queryByText, container } = render(<DataTable data={VROWS} columns={VCOLS} />)
    fireEvent.click(getByText('Columns'))
    fireEvent.click(
      container.querySelector('[data-col-row-key="id"] button[aria-label="Hide column"]')!,
    )
    const search = container.querySelector<HTMLInputElement>('input[data-dd-search]')!
    fireEvent.change(search, { target: { value: 'id' } })
    expect(queryByText('Visible columns')).toBeNull()
    expect(queryByText('Available columns')).not.toBeNull()
    fireEvent.change(search, { target: { value: 'name' } })
    expect(queryByText('Visible columns')).not.toBeNull()
    expect(queryByText('Available columns')).toBeNull()
  })

  it('categorized hidden columns collapse into a submenu trigger instead of plain rows', () => {
    const categorized: ColumnDef<VRow>[] = [
      { key: 'id', label: 'ID' },
      { key: 'name', label: 'Name', category: 'Info' },
      { key: 'score', label: 'Score', type: 'number', category: 'Info' },
    ]
    const { getByText, container } = render(<DataTable data={VROWS} columns={categorized} />)
    fireEvent.click(getByText('Columns'))
    fireEvent.click(container.querySelector<HTMLButtonElement>('[data-col-row-key="name"] button')!)
    fireEvent.click(
      container.querySelector<HTMLButtonElement>('[data-col-row-key="score"] button')!,
    )
    expect(container.querySelector('button[data-col-key]')).toBeNull() // no flat addable rows
    expect(container.querySelector('[data-category-header]')?.textContent).toContain('Info')
  })

  it('adding a categorized column from inside its submenu refocuses the new visible row', () => {
    const categorized: ColumnDef<VRow>[] = [
      { key: 'id', label: 'ID' },
      { key: 'name', label: 'Name', category: 'Info' },
      { key: 'score', label: 'Score', type: 'number', category: 'Info' },
    ]
    const { getByText, container } = render(<DataTable data={VROWS} columns={categorized} />)
    fireEvent.click(getByText('Columns'))
    fireEvent.click(container.querySelector<HTMLButtonElement>('[data-col-row-key="name"] button')!)
    const trigger = container.querySelector<HTMLButtonElement>('[data-category-header]')!
    fireEvent.click(trigger)
    const submenu = document.querySelector('[data-category-submenu]')!
    const nameBtn = submenu.querySelector<HTMLButtonElement>('[data-col-key="name"]')!
    fireEvent.click(nameBtn)
    expect(document.activeElement).toBe(container.querySelector('[data-col-row-key="name"]'))
  })

  it('hiding a categorized column refocuses its category submenu trigger, not a nonexistent addable row', () => {
    const categorized: ColumnDef<VRow>[] = [
      { key: 'id', label: 'ID' },
      { key: 'name', label: 'Name', category: 'Info' },
      { key: 'score', label: 'Score', type: 'number', category: 'Info' },
    ]
    const { getByText, container } = render(<DataTable data={VROWS} columns={categorized} />)
    fireEvent.click(getByText('Columns'))
    fireEvent.click(container.querySelector<HTMLButtonElement>('[data-col-row-key="name"] button')!)
    expect(document.activeElement).toBe(container.querySelector('[data-category-header]'))
  })

  it('search narrows both Visible and Available, matching label or category', () => {
    const categorized: ColumnDef<VRow>[] = [
      { key: 'id', label: 'ID' },
      { key: 'name', label: 'Name', category: 'Info' },
      { key: 'score', label: 'Score', type: 'number', category: 'Info' },
    ]
    const { getByText, container } = render(<DataTable data={VROWS} columns={categorized} />)
    fireEvent.click(getByText('Columns'))
    fireEvent.click(container.querySelector<HTMLButtonElement>('[data-col-row-key="name"] button')!)
    expect(visibleLabels(container)).toEqual(['ID', 'Score'])

    const search = container.querySelector<HTMLInputElement>('input[data-dd-search]')!
    fireEvent.change(search, { target: { value: 'Score' } })
    expect(visibleLabels(container)).toEqual(['Score']) // Visible is narrowed too now
  })

  it('a category match is flattened into a plain, category-tagged row while searching', () => {
    const categorized: ColumnDef<VRow>[] = [
      { key: 'id', label: 'ID' },
      { key: 'name', label: 'Name', category: 'Info' },
      { key: 'score', label: 'Score', type: 'number', category: 'Info' },
    ]
    const { getByText, container } = render(<DataTable data={VROWS} columns={categorized} />)
    fireEvent.click(getByText('Columns'))
    fireEvent.click(container.querySelector<HTMLButtonElement>('[data-col-row-key="name"] button')!)

    const search = container.querySelector<HTMLInputElement>('input[data-dd-search]')!
    fireEvent.change(search, { target: { value: 'Name' } })
    expect(container.querySelector('[data-category-header]')).toBeNull() // no submenu while searching
    const row = container.querySelector<HTMLButtonElement>('button[data-col-key="name"]')!
    expect(row.textContent).toContain('Name')
    expect(row.textContent).toContain('Info') // category shown as a tag instead

    // Clearing the search restores the collapsed submenu.
    fireEvent.change(search, { target: { value: '' } })
    expect(container.querySelector('[data-category-header]')?.textContent).toContain('Info')
  })

  it("Alt+ArrowDown only swaps with the next search-matching row, leaving a filtered-out column's own position untouched", () => {
    const cols: ColumnDef<VRow>[] = [
      { key: 'id', label: 'Foo1' },
      { key: 'name', label: 'Bar' },
      { key: 'score', label: 'Foo2', type: 'number' },
    ]
    const { getByText, container } = render(<DataTable data={VROWS} columns={cols} />)
    fireEvent.click(getByText('Columns'))
    const search = container.querySelector<HTMLInputElement>('input[data-dd-search]')!
    fireEvent.change(search, { target: { value: 'Foo' } }) // matches Foo1/Foo2, not Bar
    expect(visibleLabels(container)).toEqual(['Foo1', 'Foo2'])

    const foo1Row = container.querySelector<HTMLElement>('[data-col-row-key="id"]')!
    fireEvent.keyDown(foo1Row, { key: 'ArrowDown', altKey: true })
    // Foo1 swaps with Foo2 (the next search-matching row) — Bar, hidden by the filter, keeps its
    // exact position in between rather than being swapped with either.
    expect(visibleLabels(container)).toEqual(['Foo2', 'Foo1'])
  })
})

describe('DataTable — filter column selector keyboard access', () => {
  const FILTER_COLS: ColumnDef<Row>[] = [
    { key: 'name', label: 'Name', filterable: true },
    { key: 'score', label: 'Score', type: 'number', filterable: true },
  ]

  it('renders each column selector as a real, focusable <button>', () => {
    const { getByText, getAllByText } = render(<DataTable data={ROWS} columns={FILTER_COLS} />)
    fireEvent.click(getByText('Filter'))
    const nameItem = ddCopyOf(getAllByText, 'Name')
    const btn = nameItem.closest('button')
    expect(btn).not.toBeNull()
    expect(btn!.tabIndex).toBe(0)
  })
})

// U36: the pane's column must be named by a visible row
describe('DataTable — the column the Filter pane opens on', () => {
  interface CatRow {
    id: number
    name: string
    dept: string
    score: number
  }
  const CAT_COLS: ColumnDef<CatRow>[] = [
    { key: 'name', label: 'Name' },
    { key: 'dept', label: 'Dept', category: 'Org' },
    { key: 'score', label: 'Score', type: 'number', category: 'Org' },
  ]
  const CAT_ROWS: CatRow[] = [
    { id: 1, name: 'Alice', dept: 'Eng', score: 90 },
    { id: 2, name: 'Bob', dept: 'HR', score: 60 },
  ]
  const activeRow = (container: HTMLElement) =>
    container.querySelector('.dt-filter-col-row--active .dt-filter-col-item')
  const colItem = (container: HTMLElement, key: string) =>
    container.querySelector<HTMLElement>(`[data-filter-col-key="${key}"]`)!

  it('reopens on the picked column with its category expanded', () => {
    const { getByText, container } = render(<DataTable data={CAT_ROWS} columns={CAT_COLS} />)
    fireEvent.click(getByText('Filter'))
    fireEvent.click(container.querySelector('.dt-filter-category-header')!)
    fireEvent.click(colItem(container, 'score'))
    fireEvent.click(getByText('Filter'))
    fireEvent.click(getByText('Filter'))
    expect(activeRow(container)?.textContent).toBe('Score')
    expect(activeRow(container)?.getAttribute('aria-current')).toBe('true')
    expect(container.querySelector('.dt-range-input')).not.toBeNull()
  })

  it('opens on a filtered column inside a category, not on an uncategorized one', () => {
    const { getByText, container } = render(
      <DataTable
        data={CAT_ROWS}
        columns={CAT_COLS}
        initialViewState={{ filters: { dept: ['Eng'] } }}
      />,
    )
    fireEvent.click(getByText('Filter'))
    expect(activeRow(container)?.textContent).toBe('Dept')
  })

  it('clears the column search on reopen, so it never hides the shown column', () => {
    const { getByText, container } = render(<DataTable data={CAT_ROWS} columns={CAT_COLS} />)
    fireEvent.click(getByText('Filter'))
    const search = () => container.querySelector<HTMLInputElement>('.dt-filter-cols-search')!
    fireEvent.change(search(), { target: { value: 'zzz' } })
    fireEvent.click(getByText('Filter'))
    fireEvent.click(getByText('Filter'))
    expect(search().value).toBe('')
    expect(activeRow(container)?.textContent).toBe('Name')
  })
})

describe('DataTable — filter column ordering & clear button', () => {
  interface OrderRow {
    id: number
    name: string
    dept: string
    score: number
    joined: string
  }
  const ORDER_COLS: ColumnDef<OrderRow>[] = [
    { key: 'name', label: 'Name', filterable: true },
    { key: 'dept', label: 'Dept', filterable: true },
    { key: 'score', label: 'Score', filterable: true, type: 'number' },
    { key: 'joined', label: 'Joined', filterable: true, type: 'date' },
  ]
  const ORDER_ROWS: OrderRow[] = [
    { id: 1, name: 'Alice', dept: 'Eng', score: 90, joined: '2023-01-15' },
    { id: 2, name: 'Bob', dept: 'HR', score: 60, joined: '2023-06-20' },
  ]

  function filterColLabels(container: HTMLElement): string[] {
    return [...container.querySelectorAll<HTMLElement>('[data-filter-row-key]')].map(
      (row) => row.querySelector('[data-filter-col-key]')?.textContent ?? '',
    )
  }

  function rowFor(container: HTMLElement, label: string): HTMLElement {
    return [...container.querySelectorAll<HTMLElement>('[data-filter-row-key]')].find((row) =>
      row.textContent?.includes(label),
    )!
  }

  it('is plain alphabetical order with nothing active', () => {
    const { getByText, container } = render(<DataTable data={ORDER_ROWS} columns={ORDER_COLS} />)
    fireEvent.click(getByText('Filter'))
    expect(filterColLabels(container)).toEqual(['Dept', 'Joined', 'Name', 'Score'])
  })

  it('does not reorder mid-session when a filter is toggled while the panel stays open', () => {
    const { getByText, container } = render(<DataTable data={ORDER_ROWS} columns={ORDER_COLS} />)
    fireEvent.click(getByText('Filter'))
    fireEvent.click(rowFor(container, 'Score').querySelector('[data-filter-col-key]')!)
    fireEvent.change(screen.getByRole('spinbutton', { name: / Min$/ }), { target: { value: '80' } })
    expect(filterColLabels(container)).toEqual(['Dept', 'Joined', 'Name', 'Score'])
  })

  it('moves active-filter columns to the top on the next open', () => {
    const { getByText, container } = render(<DataTable data={ORDER_ROWS} columns={ORDER_COLS} />)
    fireEvent.click(getByText('Filter'))
    fireEvent.click(rowFor(container, 'Score').querySelector('[data-filter-col-key]')!)
    fireEvent.change(screen.getByRole('spinbutton', { name: / Min$/ }), { target: { value: '80' } })
    fireEvent.click(getByText('Filter')) // close
    fireEvent.click(getByText('Filter')) // reopen — snapshot re-taken
    expect(filterColLabels(container)).toEqual(['Score', 'Dept', 'Joined', 'Name'])
  })

  it('shows a clear button only for a column with an active filter', () => {
    const { getByText, container } = render(<DataTable data={ORDER_ROWS} columns={ORDER_COLS} />)
    fireEvent.click(getByText('Filter'))
    expect(rowFor(container, 'Score').querySelectorAll('button')).toHaveLength(1)
    fireEvent.click(rowFor(container, 'Score').querySelector('[data-filter-col-key]')!)
    fireEvent.change(screen.getByRole('spinbutton', { name: / Min$/ }), { target: { value: '80' } })
    expect(rowFor(container, 'Score').querySelectorAll('button')).toHaveLength(2)
  })

  it('clear button removes the filter without opening that column', () => {
    const { getByText, container } = render(<DataTable data={ORDER_ROWS} columns={ORDER_COLS} />)
    fireEvent.click(getByText('Filter'))
    fireEvent.click(rowFor(container, 'Score').querySelector('[data-filter-col-key]')!)
    fireEvent.change(screen.getByRole('spinbutton', { name: / Min$/ }), { target: { value: '80' } })
    fireEvent.click(rowFor(container, 'Name').querySelector('[data-filter-col-key]')!) // switch away
    const scoreRow = rowFor(container, 'Score')
    fireEvent.click(scoreRow.querySelectorAll('button')[1]) // the clear button
    expect(scoreRow.querySelectorAll('button')).toHaveLength(1)
    // Still showing Name's pane (a checklist, no Min/Max inputs), not reopened onto Score's.
    expect(screen.queryByRole('spinbutton', { name: / Min$/ })).toBeNull()
  })

  it('Delete on a focused, active column row clears its filter', () => {
    const { getByText, container } = render(<DataTable data={ORDER_ROWS} columns={ORDER_COLS} />)
    fireEvent.click(getByText('Filter'))
    const scoreBtn = rowFor(container, 'Score').querySelector<HTMLButtonElement>(
      '[data-filter-col-key]',
    )!
    fireEvent.click(scoreBtn)
    fireEvent.change(screen.getByRole('spinbutton', { name: / Min$/ }), { target: { value: '80' } })
    fireEvent.keyDown(scoreBtn, { key: 'Delete' })
    expect(rowFor(container, 'Score').querySelectorAll('button')).toHaveLength(1)
  })

  it('Backspace on a focused, inactive column row is a no-op', () => {
    const { getByText, container } = render(<DataTable data={ORDER_ROWS} columns={ORDER_COLS} />)
    fireEvent.click(getByText('Filter'))
    const deptBtn = rowFor(container, 'Dept').querySelector<HTMLButtonElement>(
      '[data-filter-col-key]',
    )!
    fireEvent.keyDown(deptBtn, { key: 'Backspace' })
    expect(rowFor(container, 'Dept').querySelectorAll('button')).toHaveLength(1)
  })
})

describe('DataTable — active state bar', () => {
  it('renders with just the row-count stats when nothing is active', () => {
    const { getByText } = render(<DataTable data={ROWS} columns={COLS} />)
    expect(getByText('2 / 2 rows', { ignore: '.dt-status' })).toBeTruthy()
  })

  it('shows sort, group, and filter chips together, each removable on its own', () => {
    const chipCols: ColumnDef<Row>[] = [
      { key: 'name', label: 'Name', filterable: true, groupable: true },
      { key: 'score', label: 'Score', type: 'number', groupable: true },
    ]
    const { getByText, getAllByText, getAllByLabelText, container } = render(
      <DataTable data={ROWS} columns={chipCols} />,
    )
    fireEvent.click(getByText('Sort'))
    fireEvent.click(ddCopyOf(getAllByText, 'Score').closest('button')!)
    fireEvent.click(getByText('Group'))
    fireEvent.click(ddCopyOf(getAllByText, 'Name').closest('button')!)
    fireEvent.click(getByText('Filter'))
    // The checklist's box, not the group toggle also named after Alice
    fireEvent.click(
      getAllByLabelText('Alice', { exact: false }).find((el) => el.tagName === 'INPUT')!,
    )

    // Sort/group chips now get the same at-a-glance treatment the filter chip always had — no
    // more bare count badge on the toolbar button itself (see the "Sort"/"Group" assertions).
    expect(getByText('Sort').closest('button')?.textContent).toBe('Sort')
    expect(getByText('Group').closest('button')?.textContent).toBe('Group')
    expect(container.textContent).toContain('Score')
    // `name` is checked-by-default (see docs/filter-dropdown.md's "Filter dropdown"): clicking Alice's checkbox
    // excludes her, rendering as the exclude chip rather than an include one.
    expect(container.textContent).toContain('Name: ≠ Alice')
  })

  it('U30: removing a chip focuses the next chip, else the previous one, else the search box', () => {
    const { getByLabelText, container } = render(
      <DataTable
        data={ROWS}
        columns={COLS}
        initialViewState={{
          sorts: [
            { key: 'name', dir: 'asc' },
            { key: 'score', dir: 'asc' },
          ],
        }}
      />,
    )
    fireEvent.click(getByLabelText('Remove sort: Name'))
    expect(document.activeElement).toBe(getByLabelText('Remove sort: Score'))
    fireEvent.click(getByLabelText('Remove sort: Score'))
    expect(document.activeElement).toBe(container.querySelector('.dt-search-input'))
  })
})

describe('DataTable — keyboard navigation', () => {
  const ROWS3: Row[] = [
    { id: 1, name: 'Alice', score: 90 },
    { id: 2, name: 'Bob', score: 60 },
    { id: 3, name: 'Clara', score: 80 },
  ]

  function dataRows(container: HTMLElement): HTMLElement[] {
    return [...container.querySelectorAll<HTMLElement>('tbody tr')]
  }

  it('does not add a tabIndex to rows when neither selectable nor onRowClick is set', () => {
    const { container } = render(<DataTable data={ROWS3} columns={COLS} />)
    for (const row of dataRows(container)) expect(row.getAttribute('tabindex')).toBeNull()
  })

  it('makes the first row the sole tab stop by default, the rest tabIndex -1', () => {
    const { container } = render(<DataTable data={ROWS3} columns={COLS} selectable />)
    const [first, ...rest] = dataRows(container)
    expect(first.getAttribute('tabindex')).toBe('0')
    for (const row of rest) expect(row.getAttribute('tabindex')).toBe('-1')
  })

  it('excludes the row checkbox from the tab sequence', () => {
    const { container } = render(<DataTable data={ROWS3} columns={COLS} selectable />)
    const checkbox = container.querySelector('tbody tr input[type="checkbox"]')!
    expect(checkbox.getAttribute('tabindex')).toBe('-1')
  })

  it('ArrowDown moves the roving tabIndex to the next row', () => {
    const { container } = render(<DataTable data={ROWS3} columns={COLS} selectable />)
    const [first, second] = dataRows(container)
    first.focus()
    fireEvent.keyDown(first, { key: 'ArrowDown' })
    expect(first.getAttribute('tabindex')).toBe('-1')
    expect(second.getAttribute('tabindex')).toBe('0')
    expect(document.activeElement).toBe(second)
  })

  it('ArrowUp/Home on the first row is a no-op, leaving the key to the page', () => {
    const { container } = render(<DataTable data={ROWS3} columns={COLS} selectable />)
    const [first] = dataRows(container)
    first.focus()
    expect(fireEvent.keyDown(first, { key: 'ArrowUp' })).toBe(true)
    expect(fireEvent.keyDown(first, { key: 'Home' })).toBe(true)
    expect(first.getAttribute('tabindex')).toBe('0')
    expect(document.activeElement).toBe(first)
  })

  it('End moves the roving tabIndex to the last row', () => {
    const { container } = render(<DataTable data={ROWS3} columns={COLS} selectable />)
    const [first, , last] = dataRows(container)
    first.focus()
    fireEvent.keyDown(first, { key: 'End' })
    expect(last.getAttribute('tabindex')).toBe('0')
    expect(document.activeElement).toBe(last)
  })

  it('Space toggles selection on the focused row', () => {
    const { container } = render(<DataTable data={ROWS3} columns={COLS} selectable />)
    const [first] = dataRows(container)
    const checkbox = first.querySelector('input[type="checkbox"]') as HTMLInputElement
    first.focus()
    fireEvent.keyDown(first, { key: ' ' })
    expect(checkbox.checked).toBe(true)
    fireEvent.keyDown(first, { key: ' ' })
    expect(checkbox.checked).toBe(false)
  })

  it('Shift+ArrowDown extends the selection range like a shift-click would', () => {
    const { container } = render(<DataTable data={ROWS3} columns={COLS} selectable />)
    const [first, second] = dataRows(container)
    const firstCheckbox = first.querySelector('input[type="checkbox"]') as HTMLInputElement
    const secondCheckbox = second.querySelector('input[type="checkbox"]') as HTMLInputElement
    fireEvent.click(firstCheckbox) // selects Alice, sets the anchor
    first.focus()
    fireEvent.keyDown(first, { key: 'ArrowDown', shiftKey: true })
    expect(firstCheckbox.checked).toBe(true)
    expect(secondCheckbox.checked).toBe(true)
    expect(document.activeElement).toBe(second)
  })

  it('Enter fires onRowClick with the row and the keyboard event', () => {
    const onRowClick = vi.fn()
    const { container } = render(<DataTable data={ROWS3} columns={COLS} onRowClick={onRowClick} />)
    const [first] = dataRows(container)
    first.focus()
    fireEvent.keyDown(first, { key: 'Enter' })
    expect(onRowClick).toHaveBeenCalledTimes(1)
    expect(onRowClick.mock.calls[0][0]).toEqual(ROWS3[0])
    expect(onRowClick.mock.calls[0][1].type).toBe('keydown')
  })

  it('Enter does nothing when onRowClick is not set', () => {
    const { container } = render(<DataTable data={ROWS3} columns={COLS} selectable />)
    const [first] = dataRows(container)
    first.focus()
    expect(() => fireEvent.keyDown(first, { key: 'Enter' })).not.toThrow()
  })
})

describe('DataTable — keyboard navigation across pages', () => {
  const ROWS6: Row[] = [
    { id: 1, name: 'Alice', score: 90 },
    { id: 2, name: 'Bob', score: 60 },
    { id: 3, name: 'Clara', score: 80 },
    { id: 4, name: 'Dave', score: 70 },
    { id: 5, name: 'Eve', score: 50 },
    { id: 6, name: 'Frank', score: 40 },
  ]

  function dataRows(container: HTMLElement): HTMLElement[] {
    return [...container.querySelectorAll<HTMLElement>('tbody tr')]
  }

  function clickNextPage(container: HTMLElement): void {
    fireEvent.click([...container.querySelectorAll('button')].find((b) => b.textContent === '›')!)
  }

  it('says no rows match, with a way out clearing search and filters', () => {
    const { container, getByText, getByRole, getAllByPlaceholderText } = render(
      <DataTable data={ROWS6} columns={COLS} />,
    )
    fireEvent.change(getAllByPlaceholderText('Search…')[0], { target: { value: 'zzz' } })
    expect(getByText('No matching rows', { ignore: '.dt-status' })).toBeTruthy()
    fireEvent.click(getByRole('button', { name: 'Clear search and filters' }))
    expect(getAllByPlaceholderText('Search…')[0]).toHaveProperty('value', '')
    expect(container.querySelectorAll('tbody tr')).toHaveLength(ROWS6.length)
  })

  it('says "No rows", with no button, when there is no data at all', () => {
    const { container } = render(<DataTable data={[]} columns={COLS} />)
    expect(container.querySelector('tbody')?.textContent).toBe('No rows')
    expect(container.querySelector('tbody button')).toBeNull()
  })

  it('moves focus to the search box when a clear button removes itself', () => {
    const { getByRole, getAllByPlaceholderText } = render(<DataTable data={ROWS6} columns={COLS} />)
    const search = getAllByPlaceholderText('Search…')[0]
    for (const name of ['× Clear all', 'Clear search', 'Clear search and filters']) {
      fireEvent.change(search, { target: { value: 'zzz' } })
      const btn = getByRole('button', { name })
      btn.focus()
      fireEvent.click(btn)
      expect(document.activeElement).toBe(search)
    }
  })

  it('moves focus to the first toolbar button after Clear all when search is hidden', () => {
    const { container, getByRole } = render(
      <DataTable
        data={ROWS6}
        columns={COLS}
        showSearch={false}
        initialViewState={{ sorts: [{ key: 'name', dir: 'asc' }] }}
      />,
    )
    fireEvent.click(container.querySelector('th[data-col-key="score"]')!)
    const clearAll = getByRole('button', { name: '× Clear all' })
    clearAll.focus()
    fireEvent.click(clearAll)
    expect(document.activeElement).toBe(container.querySelector('button'))
  })

  it('names the pagination buttons from the labels', () => {
    const { getByRole } = render(
      <DataTable data={ROWS6} columns={COLS} initialViewState={{ pageSize: 2 }} />,
    )
    for (const name of ['First page', 'Previous page', 'Next page', 'Last page'])
      expect(getByRole('button', { name })).toBeTruthy()
  })

  it('hides the pager when no page size would split the rows into pages', () => {
    const { queryByRole } = render(
      <DataTable data={ROWS6} columns={COLS} initialViewState={{ pageSize: 10 }} />,
    )
    expect(queryByRole('combobox', { name: 'Rows per page:' })).toBeNull()
    expect(queryByRole('button', { name: 'Next page' })).toBeNull()
  })

  it('shows only the rows-per-page select when every row fits on one page', () => {
    const rows = [...ROWS6, ...ROWS6].map((r, i) => ({ ...r, id: i + 1 }))
    const { queryByRole } = render(
      <DataTable data={rows} columns={COLS} initialViewState={{ pageSize: 20 }} />,
    )
    expect(queryByRole('combobox', { name: 'Rows per page:' })).not.toBeNull()
    expect(queryByRole('button', { name: 'Next page' })).toBeNull()
  })

  // U27: picking a larger size hid the whole pager, and the starting size with it
  it('keeps the pager and the starting page size after picking a larger one', () => {
    const rows = [...ROWS6, ROWS6[0]].map((r, i) => ({ ...r, id: i + 1 }))
    const { getByRole } = render(
      <DataTable data={rows} columns={COLS} initialViewState={{ pageSize: 5 }} />,
    )
    fireEvent.change(getByRole('combobox', { name: 'Rows per page:' }), { target: { value: '10' } })
    const select = getByRole('combobox', { name: 'Rows per page:' }) as HTMLSelectElement
    expect([...select.options].map((o) => o.value)).toEqual(['5', '10', '20', '50', '100'])
  })

  it('names the rows-per-page select after its visible label', () => {
    const { getByRole } = render(
      <DataTable data={ROWS6} columns={COLS} initialViewState={{ pageSize: 2 }} />,
    )
    expect(getByRole('combobox', { name: 'Rows per page:' })).toBeTruthy()
  })

  it('the rows-per-page dropdown includes and selects a custom initialViewState.pageSize not among the defaults', () => {
    const { container } = render(
      <DataTable data={ROWS6} columns={COLS} initialViewState={{ pageSize: 2 }} />,
    )
    const select = container.querySelector('select')!
    expect([...select.options].map((o) => o.value)).toEqual(['2', '10', '20', '50', '100'])
    expect(select.value).toBe('2')
  })

  it('ArrowDown on the last row of a page moves to the first row of the next page', () => {
    const { container } = render(
      <DataTable data={ROWS6} columns={COLS} selectable initialViewState={{ pageSize: 2 }} />,
    )
    const [, last] = dataRows(container)
    last.focus()
    fireEvent.keyDown(last, { key: 'ArrowDown' })
    const [newFirst] = dataRows(container)
    expect(newFirst.textContent).toContain('Clara')
    expect(newFirst.getAttribute('tabindex')).toBe('0')
    expect(document.activeElement).toBe(newFirst)
  })

  it('ArrowUp on the first row of a page moves to the last row of the previous page', () => {
    const { container } = render(
      <DataTable data={ROWS6} columns={COLS} selectable initialViewState={{ pageSize: 2 }} />,
    )
    clickNextPage(container)
    const [first] = dataRows(container)
    expect(first.textContent).toContain('Clara')
    first.focus()
    fireEvent.keyDown(first, { key: 'ArrowUp' })
    const rows = dataRows(container)
    const last = rows[rows.length - 1]
    expect(last.textContent).toContain('Bob')
    expect(last.getAttribute('tabindex')).toBe('0')
    expect(document.activeElement).toBe(last)
  })

  it('Ctrl+End jumps to the true last row across all pages', () => {
    const { container } = render(
      <DataTable data={ROWS6} columns={COLS} selectable initialViewState={{ pageSize: 2 }} />,
    )
    const [first] = dataRows(container)
    first.focus()
    fireEvent.keyDown(first, { key: 'End', ctrlKey: true })
    const rows = dataRows(container)
    const last = rows[rows.length - 1]
    expect(last.textContent).toContain('Frank')
    expect(last.getAttribute('tabindex')).toBe('0')
    expect(document.activeElement).toBe(last)
  })

  it('Ctrl+Home jumps to the true first row across all pages', () => {
    const { container } = render(
      <DataTable data={ROWS6} columns={COLS} selectable initialViewState={{ pageSize: 2 }} />,
    )
    const [first] = dataRows(container)
    first.focus()
    fireEvent.keyDown(first, { key: 'End', ctrlKey: true })
    const focused = document.activeElement as HTMLElement
    fireEvent.keyDown(focused, { key: 'Home', ctrlKey: true })
    const newFirst = dataRows(container)[0]
    expect(newFirst.textContent).toContain('Alice')
    expect(newFirst.getAttribute('tabindex')).toBe('0')
    expect(document.activeElement).toBe(newFirst)
  })

  it('Shift+ArrowDown across a page boundary extends the selection onto the next page', () => {
    const { container } = render(
      <DataTable data={ROWS6} columns={COLS} selectable initialViewState={{ pageSize: 2 }} />,
    )
    const [, last] = dataRows(container)
    const lastCheckbox = last.querySelector('input[type="checkbox"]') as HTMLInputElement
    fireEvent.click(lastCheckbox) // selects Bob, sets the anchor
    last.focus()
    fireEvent.keyDown(last, { key: 'ArrowDown', shiftKey: true })
    const newFirst = dataRows(container)[0]
    const newFirstCheckbox = newFirst.querySelector('input[type="checkbox"]') as HTMLInputElement
    expect(newFirstCheckbox.checked).toBe(true)
    expect(document.activeElement).toBe(newFirst)
  })
})

describe('DataTable — keyboard navigation with grouping', () => {
  interface GroupRow {
    id: number
    name: string
    dept: string
  }

  const GROUP_COLS: ColumnDef<GroupRow>[] = [
    { key: 'name', label: 'Name' },
    { key: 'dept', label: 'Department', groupable: true },
  ]

  const GROUP_ROWS: GroupRow[] = [
    { id: 1, name: 'Alice', dept: 'Eng' },
    { id: 2, name: 'Bob', dept: 'Eng' },
    { id: 3, name: 'Clara', dept: 'HR' },
    { id: 4, name: 'David', dept: 'HR' },
  ]

  // Each group's tab stop: its toggle button
  function groupHeaderRows(container: HTMLElement): HTMLElement[] {
    return [...container.querySelectorAll<HTMLElement>('tbody .dt-group-toggle')]
  }

  // Clicking "Group" reveals a "Department" entry in the dropdown, ambiguous with the still
  // -present "Department" column header until the click actually applies groupBy (which then
  // removes that column from activeColumns) — so pick the dropdown's copy explicitly.
  function groupByDept(
    getByText: (t: string) => HTMLElement,
    getAllByText: (t: string) => HTMLElement[],
  ) {
    fireEvent.click(getByText('Group'))
    fireEvent.click(getAllByText('Department').find((el) => el.closest('th') === null)!)
  }

  it('adds no empty column when grouped: the group header spans the data columns', () => {
    const { getByText, getAllByText, container } = render(
      <DataTable data={GROUP_ROWS} columns={GROUP_COLS} />,
    )
    groupByDept(getByText, getAllByText)
    const headers = container.querySelectorAll('thead th').length
    expect(container.querySelector('.dt-group-td')!.getAttribute('colspan')).toBe(String(headers))
    fireEvent.click(container.querySelector('.dt-group-toggle')!)
    const row = container.querySelector('tbody tr:not(.dt-group-row):not(.dt-agg-row)')!
    expect(row.querySelector('td')!.textContent).not.toBe('')
  })

  it('makes every group header row a Tab stop, one at a time', () => {
    const { getByText, getAllByText, container } = render(
      <DataTable
        data={GROUP_ROWS}
        columns={GROUP_COLS}
        selectable
        defaultGroupsCollapsed={false}
      />,
    )
    groupByDept(getByText, getAllByText)
    const headers = groupHeaderRows(container)
    expect(headers).toHaveLength(2)
    expect(headers[0].getAttribute('tabindex')).toBe('0')
    expect(headers[1].getAttribute('tabindex')).toBe('-1')
  })

  it('ArrowDown walks through a group’s rows and on to the next group header', () => {
    const { getByText, getAllByText, container } = render(
      <DataTable
        data={GROUP_ROWS}
        columns={GROUP_COLS}
        selectable
        defaultGroupsCollapsed={false}
      />,
    )
    groupByDept(getByText, getAllByText)
    const [firstHeader] = groupHeaderRows(container)
    firstHeader.focus()
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' }) // -> Alice
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' }) // -> Bob
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' }) // -> HR header
    expect(document.activeElement).toBe(groupHeaderRows(container)[1])
  })

  it('Enter toggles collapse on a focused group header, regardless of selectable/onRowClick', () => {
    const { getByText, getAllByText, container, queryByText } = render(
      <DataTable data={GROUP_ROWS} columns={GROUP_COLS} defaultGroupsCollapsed={false} />,
    )
    groupByDept(getByText, getAllByText)
    const [firstHeader] = groupHeaderRows(container)
    firstHeader.focus()
    fireEvent.keyDown(firstHeader, { key: 'Enter' })
    expect(queryByText('Alice')).toBeNull()
    fireEvent.keyDown(document.activeElement!, { key: 'Enter' })
    expect(queryByText('Alice')).toBeTruthy()
  })

  it('Space toggles the group’s own select-all checkbox on a focused group header', () => {
    const { getByText, getAllByText, container } = render(
      <DataTable
        data={GROUP_ROWS}
        columns={GROUP_COLS}
        selectable
        defaultGroupsCollapsed={false}
      />,
    )
    groupByDept(getByText, getAllByText)
    const [firstHeader] = groupHeaderRows(container)
    firstHeader.focus()
    fireEvent.keyDown(firstHeader, { key: ' ' })
    const checkbox = firstHeader
      .closest('tr')!
      .querySelector('input[type="checkbox"]') as HTMLInputElement
    expect(checkbox.checked).toBe(true)
  })

  it('Ctrl+End from a group header jumps to the true last row across all groups', () => {
    const { getByText, getAllByText, container } = render(
      <DataTable
        data={GROUP_ROWS}
        columns={GROUP_COLS}
        selectable
        defaultGroupsCollapsed={false}
      />,
    )
    groupByDept(getByText, getAllByText)
    const [firstHeader] = groupHeaderRows(container)
    firstHeader.focus()
    fireEvent.keyDown(firstHeader, { key: 'End', ctrlKey: true })
    expect(document.activeElement?.textContent).toContain('David')
  })

  it('a collapsed group’s header stays reachable and its rows are skipped', () => {
    const { getByText, getAllByText, container } = render(
      <DataTable
        data={GROUP_ROWS}
        columns={GROUP_COLS}
        selectable
        defaultGroupsCollapsed={false}
      />,
    )
    groupByDept(getByText, getAllByText)
    const [firstHeader] = groupHeaderRows(container)
    firstHeader.focus()
    fireEvent.keyDown(firstHeader, { key: 'Enter' }) // collapse Eng
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' })
    // Eng's rows are hidden, so ArrowDown from its (still focusable) header goes straight to HR's header
    expect(document.activeElement).toBe(groupHeaderRows(container)[1])
  })

  it('starts groups collapsed by default, and Enter expands one', () => {
    const { getByText, getAllByText, container, queryByText } = render(
      <DataTable data={GROUP_ROWS} columns={GROUP_COLS} />,
    )
    groupByDept(getByText, getAllByText)
    expect(queryByText('Alice')).toBeNull()
    const [firstHeader] = groupHeaderRows(container)
    firstHeader.focus()
    fireEvent.keyDown(firstHeader, { key: 'Enter' })
    expect(queryByText('Alice')).toBeTruthy()
  })

  it('defaultGroupsCollapsed={false} starts groups expanded', () => {
    const { getByText, getAllByText, queryByText } = render(
      <DataTable data={GROUP_ROWS} columns={GROUP_COLS} defaultGroupsCollapsed={false} />,
    )
    groupByDept(getByText, getAllByText)
    expect(queryByText('Alice')).toBeTruthy()
  })

  it('counts header rows toward the page budget, so a page never renders more than pageSize rows', () => {
    const { getByText, getAllByText, container } = render(
      <DataTable
        data={GROUP_ROWS}
        columns={GROUP_COLS}
        initialViewState={{ pageSize: 2 }}
        defaultGroupsCollapsed={false}
      />,
    )
    groupByDept(getByText, getAllByText)
    // 2 headers + 4 rows = 6 visible items; pageSize 2 => page 1 is [header Eng, Alice]
    expect(container.querySelectorAll('tbody tr')).toHaveLength(2)
    expect(container.textContent).toContain('Alice')
    expect(container.textContent).not.toContain('Bob')
  })

  it("repeats a split group's header, marked as continued, on the page its rows continue onto", () => {
    const { getByText, getAllByText, container } = render(
      <DataTable
        data={GROUP_ROWS}
        columns={GROUP_COLS}
        initialViewState={{ pageSize: 2 }}
        defaultGroupsCollapsed={false}
      />,
    )
    groupByDept(getByText, getAllByText)
    const nextPageBtn = [...container.querySelectorAll('button')].find(
      (b) => b.textContent === '›',
    )!
    fireEvent.click(nextPageBtn) // -> page 2: [Bob (Eng, continued), header HR (no rows of its own here)]
    expect(container.textContent).toContain('Bob')
    expect(container.textContent).not.toContain('Alice')
    const engHeader = groupHeaderRows(container)
      .find((h) => h.closest('tr')!.textContent?.includes('Eng'))!
      .closest('tr')!
    expect(engHeader.textContent).toContain('cont')
    // HR's header lands as the very last item on this page with none of its own rows following
    // until the next page — it must still render its label (from a full-group sample row) instead
    // of crashing on an empty `rows` array.
    const hrHeader = groupHeaderRows(container)
      .find((h) => h.closest('tr')!.textContent?.includes('HR'))!
      .closest('tr')!
    expect(hrHeader).toBeTruthy()
    expect(hrHeader.textContent).not.toContain('cont')
  })
})

describe('DataTable — computed columns', () => {
  it('renders a cell value produced by col.value instead of row[key]', () => {
    const cols: ColumnDef<Row>[] = [
      ...COLS,
      { key: 'grade', label: 'Grade', value: (row) => (row.score >= 70 ? 'Pass' : 'Fail') },
    ]
    const { getByText } = render(<DataTable data={ROWS} columns={cols} />)
    expect(getByText('Pass')).toBeTruthy()
    expect(getByText('Fail')).toBeTruthy()
  })
})

describe('DataTable — bucketed grouping (groupValue/groupFormat)', () => {
  it('renders the bucket label from groupFormat instead of a sample row’s raw value', () => {
    const cols: ColumnDef<Row>[] = [
      { key: 'name', label: 'Name' },
      {
        key: 'score',
        label: 'Score',
        type: 'number',
        groupable: true,
        groupValue: (v) => Math.floor(Number(v) / 20) * 20,
        groupFormat: (k) => `${k}–${Number(k) + 20}`,
      },
    ]
    const { getByText, getAllByText, container } = render(<DataTable data={ROWS} columns={cols} />)
    fireEvent.click(getByText('Group'))
    fireEvent.click(getAllByText('Score').find((el) => el.closest('th') === null)!)
    // scores 90 and 60 bucket to 80 and 60 -> "80–100" and "60–80"
    expect(container.textContent).toContain('80–100')
    expect(container.textContent).toContain('60–80')
  })

  it("hands groupFormat the table's labels", () => {
    const cols: ColumnDef<Row>[] = [
      {
        key: 'name',
        label: 'Name',
        groupable: true,
        groupValue: (v) => v,
        groupFormat: (k, L) => L.formatDate(new Date(2024, 4, 1), { month: 'long' }) + k,
      },
    ]
    const { container } = render(
      <DataTable
        data={ROWS}
        columns={cols}
        labels={LABELS_FR}
        initialViewState={{ groupBy: ['name'] }}
      />,
    )
    expect(container.querySelector('.dt-group-text')!.textContent).toContain('mai')
  })
})

describe('DataTable — group count (U42)', () => {
  it('counts the groups on every page, like the row count beside it', () => {
    const rows = ['Eng', 'HR', 'Ops', 'Sales'].map((name, id) => ({ id, name, score: id }))
    const cols: ColumnDef<Row>[] = [{ key: 'name', label: 'Name', groupable: true }]
    const { container } = render(
      <DataTable
        data={rows}
        columns={cols}
        initialViewState={{ groupBy: ['name'], pageSize: 2 }}
      />,
    )
    expect(container.querySelectorAll('.dt-group-row')).toHaveLength(2)
    expect(container.querySelector('.dt-stats')!.textContent).toContain('· 4 groups')
  })
})

describe('DataTable — exclusion chip wording (U18)', () => {
  interface DeptRow {
    id: number
    dept: string
  }
  const DEPT_COLS: ColumnDef<DeptRow>[] = [{ key: 'dept', label: 'Dept', filterable: true }]
  const DEPT_ROWS: DeptRow[] = ['Eng', 'HR', 'Ops', 'Sales'].map((dept, id) => ({ id, dept }))
  const chipText = (container: HTMLElement) =>
    [...container.querySelectorAll('button')]
      .map((b) => b.textContent)
      .find((t) => t?.startsWith('Dept:'))

  it('names the one value kept rather than the three hidden', () => {
    const { container } = render(
      <DataTable
        data={DEPT_ROWS}
        columns={DEPT_COLS}
        initialViewState={{ excludeFilters: { dept: ['HR', 'Ops', 'Sales'] } }}
      />,
    )
    expect(chipText(container)).toBe('Dept: Eng')
  })

  it('names the hidden value when fewer are hidden', () => {
    const { container } = render(
      <DataTable
        data={DEPT_ROWS}
        columns={DEPT_COLS}
        initialViewState={{ excludeFilters: { dept: ['HR'] } }}
      />,
    )
    expect(chipText(container)).toBe('Dept: ≠ HR')
  })
})

describe('DataTable — checklist chip in All mode', () => {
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
  const chipText = (container: HTMLElement) =>
    [...container.querySelectorAll('button')]
      .map((b) => b.textContent)
      .find((t) => t?.startsWith('Tags:'))

  it('joins the values with & in All mode, with a comma in Any mode', () => {
    const all = render(
      <DataTable data={TAG_ROWS} columns={TAG_COLS} initialViewState={view({ tags: 'and' })} />,
    )
    expect(chipText(all.container)).toBe('Tags: Action & RPG')
    const any = render(<DataTable data={TAG_ROWS} columns={TAG_COLS} initialViewState={view()} />)
    expect(chipText(any.container)).toBe('Tags: Action, RPG')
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
    const { container, getByText } = render(
      <DataTable
        data={ITEMS}
        columns={ITEM_COLS}
        initialViewState={{
          filters: { code: ['ab'] },
          rangeFilters: { price: { min: '1000', max: '' } },
        }}
      />,
    )
    const texts = [...container.querySelectorAll('button')].map((b) => b.textContent)
    expect(texts).toContain('Code: AB')
    expect(texts).toContain('Price: ≥ $1,000')
    fireEvent.click(getByText('Filter'))
    fireEvent.click(container.querySelector('[data-filter-col-key="code"]')!)
    const labels = [...container.querySelectorAll('input[data-dd-value-row]')].map((i) =>
      i.closest('label')!.textContent!.replace(/\d+$/, '').trim(),
    )
    expect(labels).toEqual(['AB', 'CD'])
  })
})

describe('DataTable — column align', () => {
  it("aligns a column's header, cells and aggregate cells with `align`", () => {
    const cols: ColumnDef<Row>[] = [
      { key: 'name', label: 'Name', groupable: true },
      { key: 'score', label: 'Score', type: 'number', aggregate: 'sum', align: 'end' },
    ]
    const { container, getByRole } = render(
      <DataTable
        data={ROWS}
        columns={cols}
        defaultGroupsCollapsed={false}
        initialViewState={{ groupBy: ['name'] }}
      />,
    )
    expect(
      getByRole('columnheader', { name: /Score/ }).querySelector('.dt-th-spacer'),
    ).not.toBeNull()
    expect(container.querySelectorAll('.dt-th-spacer')).toHaveLength(1)
    // Skips the group header rows, marked by their collapse arrow
    const lastCells = [...container.querySelectorAll('tbody tr')]
      .filter((tr) => !tr.textContent?.includes('▼'))
      .map((tr) => (tr.lastElementChild as HTMLElement).style.textAlign)
    expect(lastCells).toEqual(['end', 'end', 'end', 'end'])
  })

  it("right-aligns a number column by default, unless `align: 'start'`", () => {
    const cols: ColumnDef<Row>[] = [
      { key: 'id', label: 'ID', type: 'number', align: 'start' },
      { key: 'score', label: 'Score', type: 'number' },
    ]
    const { container, getByRole } = render(<DataTable data={ROWS} columns={cols} />)
    expect(
      getByRole('columnheader', { name: /Score/ }).querySelector('.dt-th-spacer'),
    ).not.toBeNull()
    expect(container.querySelectorAll('.dt-th-spacer')).toHaveLength(1)
    const align = (key: string) =>
      [...container.querySelectorAll<HTMLElement>(`td[data-col-key="${key}"]`)].map(
        (td) => td.style.textAlign,
      )
    expect(align('score')).toEqual(['end', 'end'])
    expect(align('id')).toEqual(['', ''])
  })

  it("marks a column's header, cells and aggregate cells with `data-col-key`", () => {
    const cols: ColumnDef<Row>[] = [
      { key: 'name', label: 'Name', groupable: true },
      { key: 'score', label: 'Score', type: 'number', aggregate: 'sum' },
    ]
    const { container } = render(
      <DataTable
        data={ROWS}
        columns={cols}
        defaultGroupsCollapsed={false}
        initialViewState={{ groupBy: ['name'] }}
      />,
    )
    expect(container.querySelector('th[data-col-key="score"]')).not.toBeNull()
    const lastCells = [...container.querySelectorAll('tbody tr:not(.dt-group-row)')].map(
      (tr) => tr.lastElementChild,
    )
    expect(lastCells).toHaveLength(4)
    expect([...container.querySelectorAll('td[data-col-key="score"]')]).toEqual(lastCells)
  })

  it("marks a pinned column's header, cells and aggregate cells, and only those", () => {
    const cols: ColumnDef<Row>[] = [
      { key: 'name', label: 'Name', groupable: true },
      { key: 'id', label: 'ID' },
      { key: 'score', label: 'Score', type: 'number', aggregate: 'sum', pinned: true },
    ]
    const { container } = render(
      <DataTable
        data={ROWS}
        columns={cols}
        defaultGroupsCollapsed={false}
        initialViewState={{ groupBy: ['name'] }}
      />,
    )
    const pinned = [...container.querySelectorAll('.dt-pinned')]
    expect(pinned).toHaveLength(5) // header + 2 rows + 2 aggregates
    expect(pinned.every((el) => el.getAttribute('data-col-key') === 'score')).toBe(true)
  })
})

// U26: a column search matching nothing left the panel blank, or a section heading over nothing
describe('DataTable — column search with no match', () => {
  it.each(['Columns', 'Group', 'Sort', 'Filter'])('%s says no column matches', (dropdown) => {
    const cols: ColumnDef<Row>[] = [
      { key: 'name', label: 'Name', groupable: true },
      { key: 'score', label: 'Score', type: 'number' },
    ]
    const { getByText, container } = render(<DataTable data={ROWS} columns={cols} />)
    fireEvent.click(getByText(dropdown))
    const search = container.querySelector<HTMLInputElement>('input[data-dd-search]')!
    fireEvent.change(search, { target: { value: 'zzzz' } })
    expect(container.querySelector('[data-dd-no-match]')?.textContent).toBe('No matching columns')
    fireEvent.change(search, { target: { value: 'nam' } })
    expect(container.querySelector('[data-dd-no-match]')).toBeNull()
  })
})

describe('DataTable — filter values', () => {
  const values = (container: HTMLElement) =>
    [...container.querySelectorAll('.dt-filter-list .dt-dd-item .dt-flex1')].map(
      (el) => el.textContent,
    )

  it('reads filter checklist values only while their filter pane is open', () => {
    let reads = 0
    // Hidden, so cell rendering doesn't read it; first filterable, so the pane opens on it
    const cols: ColumnDef<Row>[] = [
      { key: 'tag', label: 'Tag', value: (r) => (reads++, `t${r.id}`) },
      ...COLS,
    ]
    const props = {
      columns: cols,
      initialViewState: { visibleCols: ['name'] },
    }
    const { rerender, getByText } = render(<DataTable data={ROWS} {...props} />)
    rerender(<DataTable data={ROWS.map((r) => ({ ...r }))} {...props} />)
    expect(reads).toBe(0)
    fireEvent.click(getByText('Filter'))
    expect(reads).toBeGreaterThan(0)
  })

  it('lists rows with an empty array under the emptyValue label', () => {
    const cols: ColumnDef<Row>[] = [
      { key: 'tags', label: 'Tags', value: (r) => (r.id === 1 ? ['RPG'] : []) },
    ]
    const { getByText, container } = render(
      <DataTable data={ROWS} columns={cols} labels={{ emptyValue: 'N/A' }} />,
    )
    fireEvent.click(getByText('Filter'))
    expect(values(container)).toEqual(['N/A', 'RPG'])
  })

  it('names the empty value of a single-value column in its chip and checklist, not an open bound', () => {
    const cols: ColumnDef<Row>[] = [
      { key: 'status', label: 'Status', value: (r) => [null, 'Finished', 'Abandoned'][r.id - 1] },
      { key: 'rank', label: 'Rank', type: 'number', value: (r) => r.id },
    ]
    const { container } = render(
      <DataTable
        data={[1, 2, 3].map((id) => ({ id, name: `N${id}`, score: id }))}
        columns={cols}
        initialViewState={{
          excludeFilters: { status: ['Finished', 'Abandoned'] },
          rangeFilters: { rank: { min: '', max: '2' } },
        }}
      />,
    )
    const chips = [...container.querySelectorAll('.dt-chip-body')]
    expect(chips.map((el) => el.textContent)).toEqual(['Status: (none)', 'Rank: ≤ 2'])
    fireEvent.click(chips[0])
    expect(values(container)).toEqual(['(none)', 'Abandoned', 'Finished'])
    // The filter still holds the raw value: saved views and links keep working
    expect(container.querySelector('[data-dd-value-row]')!.getAttribute('data-value')).toBe('')
  })

  it('names the column of every × that removes a filter, or its key without a column', () => {
    const cols: ColumnDef<Row>[] = [
      { key: 'name', label: 'Name' },
      { key: 'score', label: 'Score', type: 'number' },
    ]
    const { container } = render(
      <DataTable
        data={[1, 2, 3].map((id) => ({ id, name: `N${id}`, score: id }))}
        columns={cols}
        initialViewState={{
          filters: { id: ['1'] },
          excludeFilters: { name: ['N3'] },
          rangeFilters: { score: { min: '', max: '2' } },
        }}
      />,
    )
    const names = (selector: string) =>
      [...container.querySelectorAll<HTMLElement>(selector)].map((el) => {
        expect(el.title).toBe(el.getAttribute('aria-label'))
        return el.title
      })
    const chips = [...container.querySelectorAll('.dt-chip-body')]
    expect(chips.map((el) => el.textContent)).toEqual(['id: 1', 'Name: ≠ N3', 'Score: ≤ 2'])
    expect(names('.dt-chip-x')).toEqual([
      'Remove filter: id',
      'Remove filter: Name',
      'Remove filter: Score',
    ])
    fireEvent.click(chips[1])
    expect(names('.dt-filter-col-clear')).toEqual(['Remove filter: Name', 'Remove filter: Score'])
  })
})

describe('DataTable — group aggregates', () => {
  // One group of 5, split over pages of 3 items (header + 2 rows, then 3 rows)
  const SPLIT: Row[] = [1, 2, 3, 4, 5].map((id) => ({ id, name: 'A', score: 10 }))
  const AGG_COLS: ColumnDef<Row>[] = [
    { key: 'name', label: 'Name', groupable: true },
    { key: 'score', label: 'Score', type: 'number', aggregate: 'sum' },
  ]
  const renderSplit = (cols = AGG_COLS, onSelectionChange?: (rows: Row[]) => void) =>
    render(
      <DataTable
        data={SPLIT}
        columns={cols}
        selectable={!!onSelectionChange}
        onSelectionChange={onSelectionChange}
        defaultGroupsCollapsed={false}
        initialViewState={{ groupBy: ['name'], pageSize: 3 }}
      />,
    )
  const aggText = (container: HTMLElement) =>
    container.querySelector('.dt-agg-row [data-col-key="score"]')!.textContent
  const countText = (container: HTMLElement) =>
    container.querySelector('.dt-group-count')!.textContent

  it("shows a split group's whole total and row count on every page", () => {
    const { container, getByRole } = renderSplit()
    expect([aggText(container), countText(container)]).toEqual(['50', '5 rows'])
    fireEvent.click(getByRole('button', { name: 'Next page' }))
    expect([aggText(container), countText(container)]).toEqual(['50', '5 rows'])
  })

  it("selects a split group's rows on every page from its checkbox", () => {
    const onSelectionChange = vi.fn()
    const { getByRole } = renderSplit(AGG_COLS, onSelectionChange)
    fireEvent.click(getByRole('checkbox', { name: /Select group/ }))
    expect(onSelectionChange).toHaveBeenLastCalledWith(SPLIT)
  })

  it('formats an aggregate with aggregateFormat instead of the cell format', () => {
    const cols: ColumnDef<Row>[] = [
      AGG_COLS[0],
      {
        ...AGG_COLS[1],
        format: () => 'cell',
        render: () => 'cell',
        aggregateFormat: (v, rows) => `${String(v)} over ${rows.length}`,
      },
    ]
    expect(aggText(renderSplit(cols).container)).toBe('50 over 5')
  })

  it("renders an aggregate through the column's render, given the group's first row", () => {
    const render = vi.fn((v: unknown) => <b>{String(v)}</b>)
    const { container } = renderSplit([AGG_COLS[0], { ...AGG_COLS[1], render }])
    expect(container.querySelector('.dt-agg-row [data-col-key="score"] b')!.textContent).toBe('50')
    expect(render).toHaveBeenCalledWith(50, SPLIT[0])
  })

  it("doesn't render an empty aggregate", () => {
    const render = vi.fn(() => 'cell')
    const { container } = renderSplit([
      AGG_COLS[0],
      { ...AGG_COLS[1], aggregate: () => null, render },
    ])
    expect(aggText(container)).toBe('')
    expect(render).not.toHaveBeenCalledWith(null, expect.anything())
  })
})
