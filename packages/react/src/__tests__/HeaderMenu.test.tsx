import { describe, it, expect, afterEach, beforeEach } from 'vitest'
import { render, cleanup, act, fireEvent } from '@testing-library/react'
import type { TableViewState } from '@vates/data-table-core'
import { useTableState } from '../useTableState'
import { DataTableView } from '../DataTableView'
import type { ColumnDef } from '../types'
import { stubMatchMedia } from '../../../core/src/__tests__/stubMatchMedia'

interface Row {
  id: number
  name: string
  dept: string
  score: number
}

const COLS: ColumnDef<Row>[] = [
  { key: 'name', label: 'Name', groupable: false },
  { key: 'dept', label: 'Dept' },
  {
    key: 'score',
    label: 'Score',
    type: 'number',
    category: 'Metrics',
    sortable: false,
    groupable: false,
  },
]
const ROWS: Row[] = [
  { id: 1, name: 'Alice', dept: 'Eng', score: 90 },
  { id: 2, name: 'Bob', dept: 'HR', score: 60 },
]

afterEach(cleanup)

const tick = () => act(() => new Promise((r) => setTimeout(r)))

function Harness({
  cols,
  initialViewState,
  onReady,
}: {
  cols: ColumnDef<Row>[]
  initialViewState?: TableViewState
  onReady: (table: ReturnType<typeof useTableState<Row>>) => void
}) {
  const table = useTableState(ROWS, cols, { initialViewState })
  onReady(table)
  return <DataTableView table={table} data={ROWS} columns={cols} />
}

function mount(cols = COLS, initialViewState?: TableViewState) {
  let table!: ReturnType<typeof useTableState<Row>>
  const { container } = render(
    <Harness cols={cols} initialViewState={initialViewState} onReady={(t) => (table = t)} />,
  )
  const trigger = (label: string) =>
    container.querySelector<HTMLButtonElement>(`[aria-label^="${label} options"]`)
  const menu = () => container.querySelector<HTMLElement>('[role=dialog]')
  // The panel's own items, not the filter flyout's controls
  const menuItems = () =>
    [...(menu()?.querySelectorAll<HTMLButtonElement>('button') ?? [])].filter(
      (b) => !b.closest('[data-category-submenu]'),
    )
  const items = () => menuItems().map((b) => b.textContent!.trim())
  const item = (name: string) => menuItems().find((b) => b.textContent!.includes(name))!
  const click = async (el: HTMLElement) => {
    act(() => el.click())
    await tick()
  }
  return { container, table: () => table, trigger, items, item, menu, click }
}

const isFiltered = (el: HTMLElement) => el.classList.contains('dt-th-menu--filtered')

describe('HeaderMenu', () => {
  it('offers only the actions a column supports', async () => {
    const { trigger, items, click } = mount()
    await click(trigger('Name')!)
    expect(items()).toEqual(['Filter▸', 'Hide column'])
    await click(trigger('Name')!)
    await click(trigger('Score')!)
    expect(items()).toEqual(['Filter▸', 'Hide column'])
    await click(trigger('Score')!)
    await click(trigger('Dept')!)
    expect(items()).toContain('Group by this column')
  })

  it('shows a sort arrow on sortable headers only', () => {
    const { trigger } = mount()
    const th = (label: string) => trigger(label)!.closest('th')!
    expect(th('Name').textContent).toContain('↕')
    expect(th('Score').textContent).not.toContain('↕')
  })

  it('has no button when nothing applies', () => {
    const { trigger } = mount([
      { key: 'name', label: 'Name', sortable: false, filterable: false, groupable: false },
    ])
    expect(trigger('Name')).toBeNull()
  })

  it('sorts from the header label button, adding with Shift, but not from ▾', async () => {
    const { container, table, trigger, click } = mount()
    const sortButton = (label: string) =>
      [...container.querySelectorAll<HTMLButtonElement>('th button:not([data-col-menu])')].find(
        (b) => b.textContent!.startsWith(label),
      )
    await click(trigger('Name')!)
    expect(table().sort.entries).toEqual([])
    await click(sortButton('Name')!)
    expect(table().sort.entries).toEqual([{ key: 'name', dir: 'asc' }])
    act(() => {
      fireEvent.click(sortButton('Dept')!, { shiftKey: true })
    })
    await tick()
    expect(table().sort.entries).toEqual([
      { key: 'name', dir: 'asc' },
      { key: 'dept', dir: 'asc' },
    ])
    expect(sortButton('Score')).toBeUndefined()
  })

  it('moves focus to the button now in place of a hidden column', async () => {
    const { table, trigger, item, click } = mount()
    await click(trigger('Name')!)
    await click(item('Hide column'))
    expect(table().columns.visible).not.toContain('name')
    expect(document.activeElement).toBe(trigger('Dept'))
  })

  it('groups by the column, then drops the item once grouped', async () => {
    const { table, trigger, items, item, click } = mount()
    await click(trigger('Dept')!)
    await click(item('Group by this column'))
    expect(table().group.by).toEqual(['dept'])
    expect(trigger('Dept')).toBeNull()
    await click(trigger('Name')!)
    expect(items()).not.toContain('Group by this column')
  })

  it('removes the group from a grouped column kept visible', async () => {
    const { table, trigger, item, click } = mount(
      COLS.map((c) => (c.key === 'dept' ? { ...c, keepVisibleWhenGrouped: true } : c)),
      { groupBy: ['dept'] },
    )
    await click(trigger('Dept')!)
    await click(item('Remove group'))
    expect(table().group.by).toEqual([])
  })

  it('U34: a click on an already-open Filter ▸ keeps its flyout open', async () => {
    const { container, trigger, item, click } = mount()
    await click(trigger('Dept')!)
    // The first click stands for the hover that opened it, the second for the click that follows
    await click(item('Filter'))
    await click(item('Filter'))
    expect(container.querySelector('[data-category-submenu]')).not.toBeNull()
  })

  it('filters the column from a flyout', async () => {
    const { container, table, trigger, item, click } = mount()
    await click(trigger('Dept')!)
    await click(item('Filter'))
    const flyout = container.querySelector<HTMLElement>('[data-category-submenu]')!
    expect(document.activeElement).toBe(flyout.querySelector('input[data-dd-value-search]'))
    await click(flyout.querySelector<HTMLInputElement>('input[data-value="HR"]')!)
    expect([...(table().filter.exclude.dept ?? [])]).toEqual(['HR'])
    expect(isFiltered(trigger('Dept')!)).toBe(true)
  })

  it('keeps ← in the flyout search box, and backs out one level per Escape', async () => {
    const { container, trigger, item, menu, click } = mount()
    await click(trigger('Dept')!)
    await click(item('Filter'))
    const search = document.activeElement as HTMLInputElement
    const key = async (k: string) => {
      act(() => {
        fireEvent.keyDown(document.activeElement!, { key: k })
      })
      await tick()
    }
    act(() => {
      fireEvent.change(search, { target: { value: 'E' } })
    })
    await key('ArrowLeft')
    expect(container.querySelector('[data-category-submenu]')).not.toBeNull()
    await key('Escape')
    expect(search.value).toBe('')
    await key('Escape')
    expect(container.querySelector('[data-category-submenu]')).toBeNull()
    expect(document.activeElement).toBe(item('Filter'))
    await key('Escape')
    expect(menu()).toBeNull()
    expect(document.activeElement).toBe(trigger('Dept'))
  })

  it('is a dialog named after its column, with a labelled filter group', async () => {
    const { container, trigger, item, menu, click } = mount()
    await click(trigger('Dept')!)
    expect(trigger('Dept')!.getAttribute('aria-haspopup')).toBe('dialog')
    expect(menu()!.getAttribute('aria-label')).toBe('Dept options')
    await click(item('Filter'))
    const flyout = container.querySelector<HTMLElement>('[data-category-submenu]')!
    expect(flyout.getAttribute('role')).toBe('group')
    expect(flyout.getAttribute('aria-label')).toBe('Filter')
  })

  it('lets Tab move through it, and closes once focus leaves it', async () => {
    const outside = document.createElement('button')
    document.body.appendChild(outside)
    const { trigger, menu, click } = mount()
    await click(trigger('Name')!)
    document.activeElement!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }),
    )
    await tick()
    expect(menu()).not.toBeNull()
    act(() => outside.focus())
    await tick()
    expect(menu()).toBeNull()
    outside.remove()
  })

  it('closes on Escape back to its button and moves between items with arrows', async () => {
    const { trigger, menu, click } = mount()
    await click(trigger('Name')!)
    expect(document.activeElement?.textContent).toContain('Filter')
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowUp' })
    expect(document.activeElement?.textContent).toContain('Hide column')
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
    await tick()
    expect(menu()).toBeNull()
    expect(document.activeElement).toBe(trigger('Name'))
  })

  it('stops its header from dragging while open, so the flyout slider drags its thumb', async () => {
    const { trigger, click } = mount()
    const th = () => trigger('Score')!.closest('th')!
    expect(th().getAttribute('draggable')).toBe('true')
    await click(trigger('Score')!)
    expect(th().getAttribute('draggable')).toBe('false')
    await click(trigger('Score')!)
    expect(th().getAttribute('draggable')).toBe('true')
  })

  it('clears a filtered column from its menu, then refocuses its button', async () => {
    const { table, trigger, items, item, click } = mount(COLS, {
      excludeFilters: { dept: ['HR'] },
    })
    await click(trigger('Name')!)
    expect(items()).not.toContain('Clear filter')
    await click(trigger('Name')!)
    await click(trigger('Dept')!)
    expect(items()).toEqual(['Filter▸', 'Clear filter', 'Group by this column', 'Hide column'])
    await click(item('Clear filter'))
    expect(table().filter.activeCount).toBe(0)
    expect(document.activeElement).toBe(trigger('Dept'))
  })

  it('marks the button of a filtered column', () => {
    const { trigger } = mount(COLS, { filters: { dept: ['Eng'] } })
    expect(isFiltered(trigger('Dept')!)).toBe(true)
    expect(isFiltered(trigger('Name')!)).toBe(false)
    // Named and shaped as filtered, not only colored (U19)
    expect(trigger('Dept')!.getAttribute('aria-label')).toBe('Dept options, filtered')
    expect(trigger('Name')!.getAttribute('aria-label')).toBe('Name options')
    // Both SVG icons so the unfiltered chevron is as legible as the funnel
    const shape = (label: string) => trigger(label)!.querySelector('svg path')?.getAttribute('d')
    expect(shape('Name')).toBeTruthy()
    expect(shape('Dept')).toBeTruthy()
    expect(shape('Dept')).not.toBe(shape('Name'))
  })
})

describe('HeaderMenu — header Tab stop', () => {
  const tabStops = (c: HTMLElement) =>
    [...c.querySelectorAll<HTMLElement>('thead :is(button, input, a[href], [tabindex])')].filter(
      (el) => el.tabIndex === 0,
    )

  it('stays on ▾ after Escape', async () => {
    const { container, trigger, click } = mount()
    await click(trigger('Dept')!)
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
    await tick()
    expect(document.activeElement).toBe(trigger('Dept'))
    expect(tabStops(container)).toEqual([trigger('Dept')])
  })

  it('moves to the ▾ taking the place of a hidden or grouped column', async () => {
    const { container, trigger, item, click } = mount()
    await click(trigger('Name')!)
    await click(item('Hide column'))
    expect(document.activeElement).toBe(trigger('Dept'))
    expect(tabStops(container)).toEqual([trigger('Dept')])
    await click(trigger('Dept')!)
    await click(item('Group by this column'))
    expect(document.activeElement).toBe(trigger('Score'))
    expect(tabStops(container)).toEqual([trigger('Score')])
  })

  it('moves to the new last ▾ when the last column is hidden', async () => {
    const { container, trigger, item, click } = mount()
    await click(trigger('Score')!)
    await click(item('Hide column'))
    expect(document.activeElement).toBe(trigger('Dept'))
    expect(tabStops(container)).toEqual([trigger('Dept')])
  })

  it('stays on ▾ when its menu closes on an outside mousedown, focus having been inside', async () => {
    const { container, trigger, menu, click } = mount()
    await click(trigger('Dept')!)
    expect(menu()!.contains(document.activeElement)).toBe(true)
    fireEvent.mouseDown(document.body)
    await tick()
    expect(menu()).toBeNull()
    expect(tabStops(container)).toEqual([trigger('Dept')])
  })

  it("goes back to the first stop when the stop's column is hidden elsewhere", async () => {
    const { container, table, trigger } = mount()
    trigger('Dept')!.focus()
    trigger('Dept')!.blur()
    act(() => table().columns.toggleVisibility('dept'))
    await tick()
    expect(tabStops(container)).toEqual([container.querySelector('button.dt-th-sort')])
  })
})

describe('HeaderMenu — narrow screen', () => {
  let restore: () => void
  beforeEach(() => {
    restore = stubMatchMedia(true)
  })
  afterEach(() => restore())

  it('swaps its items for the filter pane, focusing the back row, and goes back', async () => {
    const { trigger, items, item, menu, click } = mount()
    await click(trigger('Dept')!)
    await click(item('Filter'))
    const back = menu()!.querySelector<HTMLButtonElement>('[data-menu-back]')!
    expect(back.textContent).toContain('Dept')
    expect(document.activeElement).toBe(back)
    expect(
      menu()!.querySelector('[role=group][aria-label="Filter"] input[data-dd-value-search]'),
    ).not.toBeNull()
    expect(items()).not.toContain('Hide column')
    await click(back)
    expect(items()).toContain('Hide column')
    expect(document.activeElement).toBe(item('Filter'))
  })

  it('goes back to its items on Escape', async () => {
    const { trigger, items, item, menu, click } = mount()
    await click(trigger('Dept')!)
    await click(item('Filter'))
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
    await tick()
    expect(menu()).not.toBeNull()
    expect(items()).toContain('Hide column')
  })
})
