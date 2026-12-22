import { describe, it, expect, vi } from 'vitest'
import { defineComponent, h, nextTick, ref, shallowRef } from 'vue'
import { mount } from '@vue/test-utils'
import { useTableState } from '../useTableState'
import DataTableViewRaw from '../DataTableView.vue'
import type { ColumnDef } from '../types'
import { LABELS_FR, type DataTableLabels } from '@vates/data-table-core'

// vue-tsc can't carry the SFC's `generic="TRow extends object"` parameter through to
// consumers, so cast once here rather than sprinkling `as any` through every test.
const DataTableView = DataTableViewRaw as unknown as new () => { $props: Record<string, unknown> }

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

type Table = ReturnType<typeof useTableState<Row>>

// Simulates a consumer that owns `useTableState` itself (for persistence, imperative
// selection control, etc.) and renders the built-in UI via `DataTableView` instead of
// `<DataTable>`.
function mountView(
  options: {
    selectable?: boolean
    attachToBody?: boolean
    labels?: Partial<DataTableLabels>
  } = {},
) {
  let table!: Table
  const Comp = defineComponent({
    setup() {
      table = useTableState(ROWS, COLS, { labels: options.labels })
      return () =>
        h(DataTableView, {
          table,
          data: ROWS,
          columns: COLS,
          selectable: options.selectable,
        } as Record<string, unknown>)
    },
  })
  // vue-test-utils renders into a detached fragment by default — real DOM focus (`.focus()`
  // actually moving `document.activeElement`) needs the element connected to `document.body`.
  const wrapper = mount(Comp, options.attachToBody ? { attachTo: document.body } : undefined)
  return { table, wrapper }
}

describe('DataTableView', () => {
  it('U31: announces the row count and page in a polite status region', async () => {
    const { table, wrapper } = mountView()
    const status = () => wrapper.find('[role="status"]').text()
    expect(status()).toBe('2 / 2 rows')
    table.search.setQuery('ali')
    await nextTick()
    expect(status()).toBe('1 / 2 rows')
    table.search.setQuery('zzz')
    await nextTick()
    expect(status()).toBe('No matching rows')
    table.search.setQuery('')
    table.pagination.setPageSize(1)
    await nextTick()
    expect(status()).toBe('2 / 2 rows, Page 1 of 2')
  })

  it('renders the built-in table UI from an externally-owned table', () => {
    const { wrapper } = mountView()
    expect(wrapper.text()).toContain('Alice')
    expect(wrapper.text()).toContain('Bob')
  })

  it('marks rows clickable when given a @row-click listener directly', () => {
    const Comp = defineComponent({
      setup() {
        const table = useTableState(ROWS, COLS)
        return () =>
          h(DataTableView, {
            table,
            data: ROWS,
            columns: COLS,
            onRowClick: () => {},
          } as Record<string, unknown>)
      },
    })
    const wrapper = mount(Comp)
    expect(wrapper.find('tbody tr').classes()).toContain('dt-tr--clickable')
  })

  it("injects core's shared stylesheet once, without theme tokens", () => {
    mountView()
    mountView()
    const styles = document.querySelectorAll('style[data-dt-styles]')
    expect(styles).toHaveLength(1)
    expect(styles[0].textContent).toContain('.dt-dd{')
    expect(styles[0].textContent).not.toContain('--color-background-primary:')
  })

  it('reflects external mutations to the table object (e.g. from a persistence helper)', async () => {
    const { table, wrapper } = mountView()
    // Acts on the table object directly, exactly as usePersistedView/useUrlView would after
    // decoding a stored/URL view — not through any DataTableView UI interaction.
    table.setViewState({ sorts: [{ key: 'score', dir: 'asc' }] })
    await wrapper.vm.$nextTick()
    // A single sorted column shows only the direction arrow, no index number.
    expect(wrapper.text()).toContain('Score ↑')
    expect(wrapper.text()).not.toContain('1↑')
    expect(table.getViewState()).toEqual({ sorts: [{ key: 'score', dir: 'asc' }] })
  })

  it('supports imperative selection control from outside via the table object', () => {
    const { table } = mountView()
    table.selection.toggle(ROWS[0])
    expect(table.selection.rows.value).toEqual([ROWS[0]])
    table.selection.clear()
    expect(table.selection.rows.value).toEqual([])
  })

  it('does not move real DOM focus by default', async () => {
    const { table, wrapper } = mountView({ selectable: true, attachToBody: true })
    table.focus.moveTo(ROWS[1])
    await wrapper.vm.$nextTick()
    await wrapper.vm.$nextTick()
    const bobRow = wrapper.findAll('tr').find((tr) => tr.text().includes('Bob'))!
    expect(document.activeElement).not.toBe(bobRow.element)
    wrapper.unmount()
  })

  it('moves real DOM focus when passed { focus: true }', async () => {
    const { table, wrapper } = mountView({ selectable: true, attachToBody: true })
    table.focus.moveTo(ROWS[1], { focus: true })
    await wrapper.vm.$nextTick()
    await wrapper.vm.$nextTick()
    const bobRow = wrapper.findAll('tr').find((tr) => tr.text().includes('Bob'))!
    expect(document.activeElement).toBe(bobRow.element)
    wrapper.unmount()
  })
  it('exposes each sorted header direction as aria-sort', async () => {
    const { table, wrapper } = mountView()
    table.setViewState({ sorts: [{ key: 'score', dir: 'desc' }] })
    await wrapper.vm.$nextTick()
    const header = (label: string) => wrapper.findAll('th').find((th) => th.text().includes(label))!
    expect(header('Score').attributes('aria-sort')).toBe('descending')
    expect(header('Name').attributes('aria-sort')).toBeUndefined()
  })

  it('names the select-all, group and row checkboxes', async () => {
    const { table, wrapper } = mountView({ selectable: true })
    const names = () =>
      wrapper.findAll('input[type="checkbox"]').map((c) => c.attributes('aria-label'))
    expect(names()).toEqual(['Select all', 'Select row Alice', 'Select row Bob'])
    table.setViewState({ groupBy: ['score'] })
    await wrapper.vm.$nextTick()
    expect(names()).toContain('Select group 90')
  })
})

describe('DataTableView — filter checklist counts', () => {
  it('formats them with the formatCount label', async () => {
    const Comp = defineComponent({
      setup() {
        const table = useTableState(ROWS, COLS, { labels: { formatCount: (n) => `#${n}` } })
        return () =>
          h(DataTableView, { table, data: ROWS, columns: COLS } as Record<string, unknown>)
      },
    })
    const wrapper = mount(Comp, { attachTo: document.body })
    await wrapper
      .findAll('button')
      .find((b) => b.text().startsWith('Filter'))!
      .trigger('click')
    const counts = wrapper.findAll('.dt-filter-count').map((c) => c.text())
    expect(counts.length).toBeGreaterThan(0)
    expect(counts.every((c) => /^#\d+$/.test(c))).toBe(true)
    wrapper.unmount()
  })
})

describe('DataTableView — currentRow', () => {
  it('matches a current row held in a ref, which wraps it in a reactive proxy', () => {
    const current = ref<Row | null>(ROWS[1])
    const Comp = defineComponent({
      setup() {
        const table = useTableState(ROWS, COLS)
        return () =>
          h(DataTableView, {
            table,
            data: ROWS,
            columns: COLS,
            currentRow: current.value,
          } as Record<string, unknown>)
      },
    })
    const wrapper = mount(Comp)
    expect(wrapper.findAll('tbody tr[aria-current="true"]')).toHaveLength(1)
  })

  it('matches the current row by getRowId after a refetch', () => {
    const refetched = ROWS.map((r) => ({ ...r }))
    const Comp = defineComponent({
      setup() {
        const table = useTableState(refetched, COLS, { getRowId: (r) => r.id })
        return () =>
          h(DataTableView, { table, data: refetched, columns: COLS, currentRow: ROWS[1] } as Record<
            string,
            unknown
          >)
      },
    })
    const wrapper = mount(Comp)
    const marked = wrapper.findAll('tbody tr[aria-current="true"]')
    expect(marked).toHaveLength(1)
    expect(marked[0].text()).toContain(ROWS[1].name)
  })

  it('keeps DOM focus on a row that a refetch moves', async () => {
    const data = shallowRef(ROWS)
    let table!: Table
    const Comp = defineComponent({
      setup() {
        table = useTableState(data, COLS, { getRowId: (r) => r.id })
        return () =>
          h(DataTableView, {
            table,
            data: data.value,
            columns: COLS,
            selectable: true,
          } as Record<string, unknown>)
      },
    })
    const wrapper = mount(Comp, { attachTo: document.body })
    table.focus.moveTo(ROWS[1], { focus: true })
    await nextTick()
    await nextTick()
    const row = () => wrapper.findAll('tbody tr').find((tr) => tr.text().includes('Bob'))!.element
    expect(document.activeElement).toBe(row())
    data.value = [...ROWS].reverse().map((r) => ({ ...r }))
    await nextTick()
    await nextTick()
    expect(wrapper.find('tbody tr').text()).toContain('Bob')
    expect(document.activeElement).toBe(row())
    wrapper.unmount()
  })
})

describe('DataTableView — group aggregates', () => {
  // One group of 5, split over pages of 3 items (header + 2 rows, then 3 rows)
  const SPLIT: Row[] = [1, 2, 3, 4, 5].map((id) => ({ id, name: 'A', score: 10 }))
  const AGG_COLS: ColumnDef<Row>[] = [
    { key: 'name', label: 'Name', groupable: true },
    { key: 'score', label: 'Score', type: 'number', aggregate: 'sum' },
  ]
  function mountSplit(cols = AGG_COLS, slots: Record<string, (scope: never) => unknown> = {}) {
    let table!: Table
    const Comp = defineComponent({
      setup() {
        table = useTableState(SPLIT, cols, {
          defaultGroupsCollapsed: false,
          initialViewState: { groupBy: ['name'], pageSize: 3 },
        })
        return () =>
          h(
            DataTableView,
            {
              table,
              data: SPLIT,
              columns: cols,
              selectable: true,
            } as Record<string, unknown>,
            slots,
          )
      },
    })
    const wrapper = mount(Comp)
    const aggText = () => wrapper.find('.dt-agg-row [data-col-key="score"]').text()
    const countText = () => wrapper.find('.dt-group-count').text()
    return { table, wrapper, aggText, countText }
  }

  it("shows a split group's whole total and row count on every page", async () => {
    const { table, aggText, countText } = mountSplit()
    expect([aggText(), countText()]).toEqual(['50', '5 rows'])
    table.pagination.setPage(2)
    await nextTick()
    expect([aggText(), countText()]).toEqual(['50', '5 rows'])
  })

  it("selects a split group's rows on every page from its checkbox", async () => {
    const { table, wrapper } = mountSplit()
    await wrapper.find('input[aria-label^="Select group"]').trigger('change')
    expect(table.selection.rows.value).toEqual(SPLIT)
  })

  it('formats an aggregate with aggregateFormat instead of the cell format', () => {
    const { aggText } = mountSplit([
      AGG_COLS[0],
      {
        ...AGG_COLS[1],
        format: () => 'cell',
        aggregateFormat: (v, rows) => `${String(v)} over ${rows.length}`,
      },
    ])
    expect(aggText()).toBe('50 over 5')
  })

  it('renders an aggregate through the #aggregate-{key} slot, given the whole group', () => {
    const { wrapper } = mountSplit(AGG_COLS, {
      'aggregate-score': ({ value, rows }: { value: unknown; rows: Row[] }) =>
        h('b', `${String(value)} / ${rows.length}`),
    })
    expect(wrapper.find('.dt-agg-row [data-col-key="score"] b').text()).toBe('50 / 5')
  })

  it('prefers aggregateFormat to the #aggregate-{key} slot', () => {
    const slot = vi.fn(() => h('b', 'slot'))
    const { aggText } = mountSplit(
      [AGG_COLS[0], { ...AGG_COLS[1], aggregateFormat: (v) => `=${String(v)}` }],
      { 'aggregate-score': slot },
    )
    expect(aggText()).toBe('=50')
    expect(slot).not.toHaveBeenCalled()
  })

  it("doesn't render an empty aggregate through the #aggregate-{key} slot", () => {
    const slot = vi.fn(() => h('b', 'slot'))
    const { aggText } = mountSplit([AGG_COLS[0], { ...AGG_COLS[1], aggregate: () => null }], {
      'aggregate-score': slot,
    })
    expect(aggText()).toBe('')
    expect(slot).not.toHaveBeenCalled()
  })

  describe('selected only', () => {
    const turnOn = async (table: Table) => {
      table.selection.toggle(ROWS[1])
      table.filter.setSelectedOnly(true)
      await nextTick()
    }

    it('shows a localized chip whose × is named for listing every row', async () => {
      const { table, wrapper } = mountView({ labels: LABELS_FR })
      expect(wrapper.find('.dt-chip--selected-only').exists()).toBe(false)
      await turnOn(table)
      const chip = wrapper.find('.dt-chip--selected-only')
      expect(chip.find('.dt-chip-body').text()).toBe('Sélection uniquement')
      const x = chip.find('.dt-chip-x')
      expect(x.attributes('title')).toBe('Afficher toutes les lignes')
      expect(x.attributes('aria-label')).toBe('Afficher toutes les lignes')
      wrapper.unmount()
    })

    it('its × turns it off and moves focus to the neighbour chip', async () => {
      const { table, wrapper } = mountView({ attachToBody: true })
      table.sort.toggle('score')
      await turnOn(table)
      await wrapper.find('.dt-chip--selected-only .dt-chip-x').trigger('click')
      expect(table.filter.selectedOnly.value).toBe(false)
      expect(document.activeElement?.getAttribute('aria-label')).toBe('Remove sort: Score')
      wrapper.unmount()
    })

    it('its × moves focus to the search box when it was the only chip', async () => {
      const { table, wrapper } = mountView({ attachToBody: true })
      await turnOn(table)
      await wrapper.find('.dt-chip--selected-only .dt-chip-x').trigger('click')
      expect(document.activeElement).toBe(wrapper.find('.dt-search-input').element)
      wrapper.unmount()
    })

    it('shows Clear all for selected only alone, and Clear all turns it off', async () => {
      const { table, wrapper } = mountView()
      const clearAll = () => wrapper.findAll('button').find((b) => b.text() === '× Clear all')
      expect(clearAll()).toBeUndefined()
      await turnOn(table)
      expect(wrapper.findAll('tbody tr.dt-tr')).toHaveLength(1)
      await clearAll()!.trigger('click')
      expect(table.filter.selectedOnly.value).toBe(false)
      expect(clearAll()).toBeUndefined()
      expect(wrapper.findAll('tbody tr.dt-tr')).toHaveLength(2)
      wrapper.unmount()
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

  function mount3() {
    let table!: ReturnType<typeof useTableState<Row3>>
    const Comp = defineComponent({
      setup() {
        table = useTableState(ROWS3, COLS3)
        return () =>
          h(DataTableView, {
            table,
            data: ROWS3,
            columns: COLS3,
            selectable: true,
          } as Record<string, unknown>)
      },
    })
    const wrapper = mount(Comp, { attachTo: document.body })
    return { table, wrapper, el: wrapper.element as HTMLElement }
  }
  const tick = () => nextTick().then(() => Promise.resolve())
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

  it('is one Tab stop, on the first sort button, skipping a non-sortable label', () => {
    const { el, wrapper } = mount3()
    expect(tabStops(el)).toEqual([sortOf(el, 'name')])
    expect(el.querySelector('span.dt-th-sort')!.hasAttribute('tabindex')).toBe(false)
    wrapper.unmount()
  })

  it('moves with ArrowRight, Home and End', () => {
    const { el, wrapper } = mount3()
    press(sortOf(el, 'name'), 'ArrowRight')
    expect(document.activeElement).toBe(menuOf(el, 'name'))
    press(menuOf(el, 'name'), 'ArrowRight')
    expect(document.activeElement).toBe(menuOf(el, 'dept'))
    press(menuOf(el, 'dept'), 'Home')
    expect(document.activeElement).toBe(el.querySelector('thead .dt-check-cell > input'))
    press(document.activeElement as HTMLElement, 'End')
    expect(document.activeElement).toBe(menuOf(el, 'score'))
    expect(tabStops(el)).toEqual([menuOf(el, 'score')])
    wrapper.unmount()
  })

  it('follows a moved column', async () => {
    const { el, table, wrapper } = mount3()
    sortOf(el, 'score').focus()
    table.columns.move('score', 'name')
    await tick()
    expect(tabStops(el)).toEqual([sortOf(el, 'score')])
    // The arrows follow the new order
    press(sortOf(el, 'score'), 'ArrowLeft')
    expect(document.activeElement).toBe(el.querySelector('thead .dt-check-cell > input'))
    press(menuOf(el, 'score'), 'ArrowRight')
    expect(document.activeElement).toBe(sortOf(el, 'name'))
    wrapper.unmount()
  })
})

describe('DataTableView — U49: Esc in the search box', () => {
  async function pressEsc(input: HTMLInputElement, init: KeyboardEventInit = {}) {
    let reachedDocument = false
    const spy = () => (reachedDocument = true)
    document.addEventListener('keydown', spy)
    const event = new KeyboardEvent('keydown', {
      key: 'Escape',
      bubbles: true,
      cancelable: true,
      ...init,
    })
    input.dispatchEvent(event)
    document.removeEventListener('keydown', spy)
    await nextTick()
    return { prevented: event.defaultPrevented, reachedDocument }
  }

  async function setup(query: string) {
    const { table, wrapper } = mountView({ attachToBody: true })
    // Set through the state, not typed: a query from setViewState must clear too
    table.search.setQuery(query)
    await nextTick()
    const input = wrapper.find<HTMLInputElement>('.dt-search-input').element
    input.focus()
    return { table, wrapper, input }
  }

  it('clears a non-empty query, consumes the key and keeps focus', async () => {
    const { table, wrapper, input } = await setup(' ')
    expect(await pressEsc(input)).toEqual({ prevented: true, reachedDocument: false })
    expect(table.search.query.value).toBe('')
    expect(document.activeElement).toBe(input)
    wrapper.unmount()
  })

  it('lets Esc through on an empty box', async () => {
    const { wrapper, input } = await setup('')
    expect(await pressEsc(input)).toEqual({ prevented: false, reachedDocument: true })
    wrapper.unmount()
  })

  it('leaves the query alone while an IME composition is cancelled', async () => {
    const { table, wrapper, input } = await setup('ali')
    expect(await pressEsc(input, { isComposing: true })).toEqual({
      prevented: false,
      reachedDocument: true,
    })
    expect(table.search.query.value).toBe('ali')
    wrapper.unmount()
  })
})
