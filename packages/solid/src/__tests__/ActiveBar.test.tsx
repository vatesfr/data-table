import { describe, it, expect } from 'vitest'
import { createRoot } from 'solid-js'
import { render } from 'solid-js/web'
import { createTableState } from '../createTableState'
import { ActiveBar } from '../components/ActiveBar'
import type { ColumnDef } from '../types'
import { LABELS_FR, type DataTableLabels } from '@vates/data-table-core'

interface Row {
  id: number
  name: string
  dept: string
  score: number
}

const COLS: ColumnDef<Row>[] = [
  { key: 'name', label: 'Name', filterable: true },
  { key: 'dept', label: 'Dept', filterable: true, groupable: true },
  { key: 'score', label: 'Score', filterable: true, type: 'number' },
]
const ROWS: Row[] = [
  { id: 1, name: 'Alice', dept: 'Eng', score: 90 },
  { id: 2, name: 'Bob', dept: 'HR', score: 60 },
]

function mount(labels?: Partial<DataTableLabels>) {
  const container = document.createElement('div')
  document.body.appendChild(container)
  let table!: ReturnType<typeof createTableState<Row>>
  const dispose = createRoot((d) => {
    table = createTableState(ROWS, COLS, { labels })
    render(
      () => (
        <ActiveBar
          table={table}
          columns={COLS}
          groupableCols={COLS.filter((c) => c.groupable)}
          totalRows={ROWS.length}
          onOpenGroup={() => {}}
          onOpenFilter={() => {}}
        />
      ),
      container,
    )
    return d
  })
  return { container, table, dispose }
}

// Every ".dt-chip-x" removes something, and (until now) none of them had an accessible name
// beyond the literal "×" glyph — see docs/toolbar.md. These tests cover each
// chip kind's own remove button.
describe('ActiveBar — chip button labels', () => {
  // U28: every sort ×, and every group ×, read alike
  it("a sort chip's remove button names its column", () => {
    const { container, table, dispose } = mount()
    table.sort.toggle('score')
    const btn = container.querySelector<HTMLButtonElement>('.dt-chip .dt-chip-x')!
    expect(btn.title).toBe('Remove sort: Score')
    expect(btn.getAttribute('aria-label')).toBe('Remove sort: Score')
    dispose()
  })

  it("a group chip's remove button names its column, and its body says it's the grouping", () => {
    const { container, table, dispose } = mount()
    table.group.toggle('dept')
    const chip = container.querySelector('.dt-chip')!
    expect(chip.querySelector('.dt-chip-x')!.getAttribute('aria-label')).toBe('Remove group: Dept')
    expect(chip.querySelector('.dt-chip-body')!.getAttribute('aria-label')).toBe('Grouped by Dept')
    dispose()
  })

  // U6: one merged chip showed two identical × removing different things
  it('a sorted and grouped column gets a ⊞ group chip and a separate sort chip, each removing only its own', () => {
    const { container, table, dispose } = mount()
    table.group.toggle('dept') // auto-inserts a matching sort entry (see insertGroupSort)
    const bodies = () => [...container.querySelectorAll('.dt-chip-body')].map((b) => b.textContent)
    expect(bodies()).toEqual(['⊞ Dept', '↑ Dept'])
    const [removeGroupBtn, removeSortBtn] = [
      ...container.querySelectorAll<HTMLButtonElement>('.dt-chip-x'),
    ]
    expect(removeGroupBtn.getAttribute('aria-label')).toBe('Remove group: Dept')
    expect(removeSortBtn.getAttribute('aria-label')).toBe('Remove sort: Dept')
    removeSortBtn.click()
    expect(bodies()).toEqual(['⊞ Dept'])
    table.sort.toggle('dept')
    container.querySelector<HTMLButtonElement>('.dt-chip-x')!.click()
    expect(bodies()).toEqual(['↑ Dept'])
    dispose()
  })

  it('include/exclude/range filter chips all reuse clearColumnFilter for their remove button', () => {
    const { container, table, dispose } = mount()
    table.filter.cycleValue('dept', 'Eng') // include
    table.filter.cycleValue('name', 'Bob') // include then exclude below
    table.filter.cycleValue('name', 'Bob')
    table.filter.setRange('score', 'min', '10')
    table.filter.setRange('score', 'max', '100')
    const buttons = [
      ...container.querySelectorAll<HTMLButtonElement>('.dt-chip--filter .dt-chip-x'),
    ]
    expect(buttons.length).toBeGreaterThanOrEqual(3)
    for (const btn of buttons) {
      expect(btn.title).toBe(table.labels().clearColumnFilter)
      expect(btn.getAttribute('aria-label')).toBe(table.labels().clearColumnFilter)
    }
    dispose()
  })
})

describe('ActiveBar — group count (U42)', () => {
  it('counts the groups on every page, like the row count beside it', () => {
    const rows = ['Eng', 'HR', 'Ops', 'Sales'].map((dept, id) => ({
      id,
      name: `P${id}`,
      dept,
      score: id,
    }))
    const container = document.createElement('div')
    let table!: ReturnType<typeof createTableState<Row>>
    const dispose = createRoot((d) => {
      table = createTableState(rows, COLS, { initialViewState: { groupBy: ['dept'], pageSize: 2 } })
      render(
        () => (
          <ActiveBar
            table={table}
            columns={COLS}
            groupableCols={[]}
            totalRows={rows.length}
            onOpenGroup={() => {}}
            onOpenFilter={() => {}}
          />
        ),
        container,
      )
      return d
    })
    expect(table.groupedData()).toHaveLength(2)
    expect(container.querySelector('.dt-stats')!.textContent).toContain('· 4 groups')
    dispose()
  })
})

describe('ActiveBar — selected-only chip', () => {
  it('shows a localized chip whose × is named for listing every row', () => {
    const { container, table, dispose } = mount(LABELS_FR)
    expect(container.querySelector('.dt-chip--selected-only')).toBeNull()
    table.selection.toggle(ROWS[0])
    table.filter.setSelectedOnly(true)
    const chip = container.querySelector('.dt-chip--selected-only')!
    expect(chip.querySelector('.dt-chip-body')!.textContent).toBe('Sélection uniquement')
    const x = chip.querySelector<HTMLButtonElement>('.dt-chip-x')!
    expect(x.title).toBe('Afficher toutes les lignes')
    expect(x.getAttribute('aria-label')).toBe('Afficher toutes les lignes')
    dispose()
  })

  it('its × turns selected only off and moves focus to the neighbour chip', () => {
    const { container, table, dispose } = mount()
    table.sort.toggle('score')
    table.selection.toggle(ROWS[0])
    table.filter.setSelectedOnly(true)
    container.querySelector<HTMLButtonElement>('.dt-chip--selected-only .dt-chip-x')!.click()
    expect(table.filter.selectedOnly()).toBe(false)
    expect(container.querySelector('.dt-chip--selected-only')).toBeNull()
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Remove sort: Score')
    dispose()
  })

  it('its × moves focus to the search box when it was the only chip', () => {
    const { container, table, dispose } = mount()
    container.classList.add('dt')
    const search = document.createElement('input')
    search.className = 'dt-search-input'
    container.prepend(search)
    table.selection.toggle(ROWS[0])
    table.filter.setSelectedOnly(true)
    container.querySelector<HTMLButtonElement>('.dt-chip--selected-only .dt-chip-x')!.click()
    expect(document.activeElement).toBe(search)
    dispose()
  })
})

describe('ActiveBar — exclusion chip wording (U18)', () => {
  function mountDepts() {
    const rows = ['Eng', 'HR', 'Ops', 'Sales'].map((dept, i) => ({
      id: i,
      name: `P${i}`,
      dept,
      score: i,
    }))
    const container = document.createElement('div')
    document.body.appendChild(container)
    let table!: ReturnType<typeof createTableState<Row>>
    const dispose = createRoot((d) => {
      table = createTableState(rows, COLS)
      render(
        () => (
          <ActiveBar
            table={table}
            columns={COLS}
            groupableCols={[]}
            totalRows={rows.length}
            onOpenGroup={() => {}}
            onOpenFilter={() => {}}
          />
        ),
        container,
      )
      return d
    })
    const chip = () => container.querySelector<HTMLElement>('.dt-chip--filter')!
    return { table, chip, dispose }
  }

  it('names the one value kept rather than the three hidden', () => {
    const { table, chip, dispose } = mountDepts()
    table.filter.setExcludeValues('dept', ['HR', 'Ops', 'Sales'], true)
    expect(chip().querySelector('.dt-chip-body')!.textContent).toBe('Dept: Eng')
    expect(chip().classList.contains('dt-chip--exclude')).toBe(false)
    dispose()
  })

  it('names the hidden value when fewer are hidden', () => {
    const { table, chip, dispose } = mountDepts()
    table.filter.setExcludeValues('dept', ['HR'], true)
    expect(chip().querySelector('.dt-chip-body')!.textContent).toBe('Dept: ≠ HR')
    expect(chip().classList.contains('dt-chip--exclude')).toBe(true)
    dispose()
  })
})
