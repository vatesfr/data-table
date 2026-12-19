import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { defineComponent, h, nextTick } from 'vue'
import { mount } from '@vue/test-utils'
import { useTableState } from '../useTableState'
import DataTableViewRaw from '../DataTableView.vue'
import type { ColumnDef } from '../types'
import type { TableViewState } from '@vates/data-table-core'
import { stubMatchMedia } from '../../../core/src/__tests__/stubMatchMedia'

const DataTableView = DataTableViewRaw as unknown as new () => { $props: Record<string, unknown> }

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

// 10 ms, not 0: Vue drops a key event sent within a few ms of a menu opening
// (docs/pitfalls.md); 5 ms already passed 80/80 runs
const tick = () => new Promise((r) => setTimeout(r, 10))

function mountView(cols = COLS, initialViewState?: TableViewState) {
  let table!: ReturnType<typeof useTableState<Row>>
  const Comp = defineComponent({
    setup() {
      table = useTableState(ROWS, cols, { initialViewState })
      return () => h(DataTableView, { table, data: ROWS, columns: cols } as Record<string, unknown>)
    },
  })
  const wrapper = mount(Comp, { attachTo: document.body })
  const el = wrapper.element as HTMLElement
  const trigger = (label: string) =>
    el.querySelector<HTMLButtonElement>(`[aria-label^="${label} options"]`)
  const menu = () => el.querySelector<HTMLElement>('[role=dialog]')
  // The panel's own items, not the filter flyout's controls
  const menuItems = () =>
    [...(menu()?.querySelectorAll<HTMLButtonElement>('button') ?? [])].filter(
      (b) => !b.closest('.dt-th-filter-flyout'),
    )
  const items = () => menuItems().map((b) => b.textContent!.trim())
  const item = (name: string) => menuItems().find((b) => b.textContent!.includes(name))!
  return { table, el, trigger, items, item, menu, unmount: () => wrapper.unmount() }
}

describe('HeaderMenu', () => {
  it('offers only the actions a column supports', async () => {
    const { trigger, items, unmount } = mountView()
    trigger('Name')!.click()
    await tick()
    expect(items()).toEqual(['Filter▸', 'Hide column'])
    trigger('Name')!.click()
    trigger('Score')!.click()
    await tick()
    expect(items()).toEqual(['Filter▸', 'Hide column'])
    trigger('Score')!.click()
    trigger('Dept')!.click()
    await tick()
    expect(items()).toContain('Group by this column')
    unmount()
  })

  it('shows a sort arrow on sortable headers only', () => {
    const { trigger, unmount } = mountView()
    const th = (label: string) => trigger(label)!.closest('th')!
    expect(th('Name').textContent).toContain('↕')
    expect(th('Score').textContent).not.toContain('↕')
    unmount()
  })

  it('has no button when nothing applies', () => {
    const { trigger, unmount } = mountView([
      { key: 'name', label: 'Name', sortable: false, filterable: false, groupable: false },
    ])
    expect(trigger('Name')).toBeNull()
    unmount()
  })

  it('sorts from the header label button, adding with Shift, but not from ▾', async () => {
    const { el, table, trigger, unmount } = mountView()
    const sortButton = (label: string) =>
      [...el.querySelectorAll<HTMLButtonElement>('button.dt-th-sort')].find((b) =>
        b.textContent!.trim().startsWith(label),
      )
    trigger('Name')!.click()
    await tick()
    expect(table.sort.entries.value).toEqual([])
    sortButton('Name')!.click()
    expect(table.sort.entries.value).toEqual([{ key: 'name', dir: 'asc' }])
    sortButton('Dept')!.dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey: true }))
    expect(table.sort.entries.value).toEqual([
      { key: 'name', dir: 'asc' },
      { key: 'dept', dir: 'asc' },
    ])
    expect(sortButton('Score')).toBeUndefined()
    unmount()
  })

  it('moves focus to the button now in place of a hidden column', async () => {
    const { table, trigger, item, unmount } = mountView()
    trigger('Name')!.click()
    await tick()
    item('Hide column').click()
    await tick()
    expect(table.columns.visible.value).not.toContain('name')
    expect(document.activeElement).toBe(trigger('Dept'))
    unmount()
  })

  it('groups by the column, then drops the item once grouped', async () => {
    const { table, trigger, items, item, unmount } = mountView()
    trigger('Dept')!.click()
    await tick()
    item('Group by this column').click()
    await tick()
    expect(table.group.by.value).toEqual(['dept'])
    expect(trigger('Dept')).toBeNull()
    trigger('Name')!.click()
    await tick()
    expect(items()).not.toContain('Group by this column')
    unmount()
  })

  it('removes the group from a grouped column kept visible', async () => {
    const cols = COLS.map((c) => (c.key === 'dept' ? { ...c, keepVisibleWhenGrouped: true } : c))
    const { table, trigger, item, unmount } = mountView(cols, { groupBy: ['dept'] })
    trigger('Dept')!.click()
    await tick()
    item('Remove group').click()
    await tick()
    expect(table.group.by.value).toEqual([])
    unmount()
  })

  it('U34: a click on an already-open Filter ▸ keeps its flyout open', async () => {
    const { el, trigger, item, unmount } = mountView()
    trigger('Dept')!.click()
    await tick()
    // The first click stands for the hover that opened it, the second for the click that follows
    item('Filter').click()
    await tick()
    item('Filter').click()
    await tick()
    expect(el.querySelector('.dt-th-filter-flyout')).not.toBeNull()
    unmount()
  })

  it('filters the column from a flyout', async () => {
    const { el, table, trigger, item, unmount } = mountView()
    trigger('Dept')!.click()
    await tick()
    item('Filter').click()
    await tick()
    const flyout = el.querySelector<HTMLElement>('.dt-th-filter-flyout')!
    expect(document.activeElement).toBe(flyout.querySelector('input.dt-dd-search'))
    flyout.querySelector<HTMLInputElement>('input[data-value="HR"]')!.click()
    await tick()
    expect([...(table.filter.exclude.value.dept ?? [])]).toEqual(['HR'])
    expect(trigger('Dept')!.classList.contains('dt-th-menu--filtered')).toBe(true)
    unmount()
  })

  it('unchecks a value hidden from a single-value column, and rechecks it', async () => {
    const { el, trigger, item, unmount } = mountView()
    trigger('Dept')!.click()
    await tick()
    item('Filter').click()
    await tick()
    const hr = () => el.querySelector<HTMLInputElement>('input[data-value="HR"]')!
    expect(hr().checked).toBe(true)
    // A browser reverts a prevented click after Vue's write; jsdom doesn't, so do it by hand
    hr().click()
    await nextTick()
    hr().checked = true
    await tick()
    expect(hr().checked).toBe(false)
    hr().click()
    await nextTick()
    hr().checked = false
    await tick()
    expect(hr().checked).toBe(true)
    unmount()
  })

  it('keeps ← in the flyout search box, and backs out one level per Escape', async () => {
    const { el, trigger, item, menu, unmount } = mountView()
    trigger('Dept')!.click()
    await tick()
    item('Filter').click()
    await tick()
    const search = document.activeElement as HTMLInputElement
    const key = (k: string) =>
      document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }))
    search.value = 'E'
    search.dispatchEvent(new Event('input', { bubbles: true }))
    await tick()
    key('ArrowLeft')
    await tick()
    expect(el.querySelector('.dt-th-filter-flyout')).not.toBeNull()
    key('Escape')
    await tick()
    expect(search.value).toBe('')
    key('Escape')
    await tick()
    expect(el.querySelector('.dt-th-filter-flyout')).toBeNull()
    expect(document.activeElement).toBe(item('Filter'))
    key('Escape')
    await tick()
    expect(menu()).toBeNull()
    expect(document.activeElement).toBe(trigger('Dept'))
    unmount()
  })

  it('is a dialog named after its column, with a labelled filter group', async () => {
    const { el, trigger, item, menu, unmount } = mountView()
    trigger('Dept')!.click()
    await tick()
    expect(trigger('Dept')!.getAttribute('aria-haspopup')).toBe('dialog')
    expect(menu()!.getAttribute('aria-label')).toBe('Dept options')
    item('Filter').click()
    await tick()
    const flyout = el.querySelector<HTMLElement>('.dt-th-filter-flyout')!
    expect(flyout.getAttribute('role')).toBe('group')
    expect(flyout.getAttribute('aria-label')).toBe('Filter')
    unmount()
  })

  it('lets Tab move through it, and closes once focus leaves it', async () => {
    const outside = document.createElement('button')
    document.body.appendChild(outside)
    const { trigger, menu, unmount } = mountView()
    trigger('Name')!.click()
    await tick()
    document.activeElement!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }),
    )
    await tick()
    expect(menu()).not.toBeNull()
    outside.focus()
    await tick()
    expect(menu()).toBeNull()
    outside.remove()
    unmount()
  })

  it('closes on Escape back to its button and moves between items with arrows', async () => {
    const { trigger, menu, unmount } = mountView()
    trigger('Name')!.click()
    await tick()
    expect(document.activeElement?.textContent).toContain('Filter')
    document.activeElement!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }),
    )
    expect(document.activeElement?.textContent).toContain('Hide column')
    document.activeElement!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    )
    await tick()
    expect(menu()).toBeNull()
    expect(document.activeElement).toBe(trigger('Name'))
    unmount()
  })

  it('stops its header from dragging while open, so the flyout slider drags its thumb', async () => {
    const { trigger, unmount } = mountView()
    const th = () => trigger('Score')!.closest('th')!
    expect(th().getAttribute('draggable')).toBe('true')
    trigger('Score')!.click()
    await tick()
    expect(th().getAttribute('draggable')).toBe('false')
    trigger('Score')!.click()
    await tick()
    expect(th().getAttribute('draggable')).toBe('true')
    unmount()
  })

  it('clears a filtered column from its menu, then refocuses its button', async () => {
    const { table, trigger, items, item, unmount } = mountView(COLS, {
      excludeFilters: { dept: ['HR'] },
    })
    trigger('Name')!.click()
    await tick()
    expect(items()).not.toContain('Clear filter')
    trigger('Name')!.click()
    trigger('Dept')!.click()
    await tick()
    expect(items()).toEqual(['Filter▸', 'Clear filter', 'Group by this column', 'Hide column'])
    item('Clear filter').click()
    await tick()
    expect(table.filter.activeCount.value).toBe(0)
    expect(document.activeElement).toBe(trigger('Dept'))
    unmount()
  })

  it('marks the button of a filtered column', () => {
    const { trigger, unmount } = mountView(COLS, { filters: { dept: ['Eng'] } })
    expect(trigger('Dept')!.classList.contains('dt-th-menu--filtered')).toBe(true)
    expect(trigger('Name')!.classList.contains('dt-th-menu--filtered')).toBe(false)
    // Named and shaped as filtered, not only colored (U19)
    expect(trigger('Dept')!.getAttribute('aria-label')).toBe('Dept options, filtered')
    expect(trigger('Name')!.getAttribute('aria-label')).toBe('Name options')
    // Both SVG icons so the unfiltered chevron is as legible as the funnel
    const shape = (label: string) => trigger(label)!.querySelector('svg path')?.getAttribute('d')
    expect(shape('Name')).toBeTruthy()
    expect(shape('Dept')).toBeTruthy()
    expect(shape('Dept')).not.toBe(shape('Name'))
    unmount()
  })
})

describe('HeaderMenu — header Tab stop', () => {
  const tabStops = (c: HTMLElement) =>
    [...c.querySelectorAll<HTMLElement>('thead :is(button, input, a[href], [tabindex])')].filter(
      (el) => el.tabIndex === 0,
    )

  it('stays on ▾ after Escape', async () => {
    const { el, trigger, unmount } = mountView()
    trigger('Dept')!.click()
    await tick()
    document.activeElement!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    )
    await tick()
    expect(document.activeElement).toBe(trigger('Dept'))
    expect(tabStops(el)).toEqual([trigger('Dept')])
    unmount()
  })

  it('moves to the ▾ taking the place of a hidden or grouped column', async () => {
    const { el, trigger, item, unmount } = mountView()
    trigger('Name')!.click()
    await tick()
    item('Hide column').click()
    await tick()
    expect(document.activeElement).toBe(trigger('Dept'))
    expect(tabStops(el)).toEqual([trigger('Dept')])
    trigger('Dept')!.click()
    await tick()
    item('Group by this column').click()
    await tick()
    expect(document.activeElement).toBe(trigger('Score'))
    expect(tabStops(el)).toEqual([trigger('Score')])
    unmount()
  })

  it('moves to the new last ▾ when the last column is hidden', async () => {
    const { el, trigger, item, unmount } = mountView()
    trigger('Score')!.click()
    await tick()
    item('Hide column').click()
    await tick()
    expect(document.activeElement).toBe(trigger('Dept'))
    expect(tabStops(el)).toEqual([trigger('Dept')])
    unmount()
  })

  it('stays on ▾ when its menu closes on an outside mousedown, focus having been inside', async () => {
    const { el, trigger, menu, unmount } = mountView()
    trigger('Dept')!.click()
    await tick()
    expect(menu()!.contains(document.activeElement)).toBe(true)
    document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
    await tick()
    expect(menu()).toBeNull()
    expect(tabStops(el)).toEqual([trigger('Dept')])
    unmount()
  })

  it("goes back to the first stop when the stop's column is hidden elsewhere", async () => {
    const { el, table, trigger, unmount } = mountView()
    trigger('Dept')!.focus()
    trigger('Dept')!.blur()
    table.columns.toggleVisibility('dept')
    await tick()
    expect(tabStops(el)).toEqual([el.querySelector('button.dt-th-sort')])
    unmount()
  })
})

describe('HeaderMenu — narrow screen', () => {
  let restore: () => void
  beforeEach(() => {
    restore = stubMatchMedia(true)
  })
  afterEach(() => restore())

  it('swaps its items for the filter pane, focusing the back row, and goes back', async () => {
    const { trigger, items, item, menu, unmount } = mountView()
    trigger('Dept')!.click()
    await tick()
    item('Filter').click()
    await tick()
    const back = menu()!.querySelector<HTMLButtonElement>('[data-menu-back]')!
    expect(back.textContent).toContain('Dept')
    expect(document.activeElement).toBe(back)
    expect(
      menu()!.querySelector('[role=group][aria-label="Filter"] input[data-dd-value-search]'),
    ).not.toBeNull()
    expect(items()).not.toContain('Hide column')
    back.click()
    await tick()
    expect(items()).toContain('Hide column')
    expect(document.activeElement).toBe(item('Filter'))
    unmount()
  })

  it('goes back to its items on Escape', async () => {
    const { trigger, items, item, menu, unmount } = mountView()
    trigger('Dept')!.click()
    await tick()
    item('Filter').click()
    await tick()
    document.activeElement!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    )
    await tick()
    expect(menu()).not.toBeNull()
    expect(items()).toContain('Hide column')
    unmount()
  })
})
