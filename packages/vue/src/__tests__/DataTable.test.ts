import { describe, it, expect, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import DataTableRaw from '../DataTable.vue'
import type { ColumnDef } from '../types'
import { LABELS_FR } from '@vates/data-table-core'
import { stubMatchMedia } from '../../../core/src/__tests__/stubMatchMedia'

// vue-tsc can't carry the SFC's `generic="TRow extends object"` parameter through
// to consumers, so `mount()` sees props typed for the unbounded default — cast once
// here rather than sprinkling `as any` through every test.
const DataTable = DataTableRaw as unknown as new () => { $props: Record<string, unknown> }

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

describe('DataTable — row checkbox name', () => {
  it('comes from the first column with text, skipping a picture column', () => {
    const wrapper = mount(DataTable, {
      props: {
        data: ROWS,
        columns: [{ key: 'avatar', label: 'Avatar', value: () => null }, ...COLS],
        selectable: true,
      },
    })
    const names = wrapper.findAll('input[type="checkbox"]').map((c) => c.attributes('aria-label'))
    expect(names).toContain('Select row Alice')
  })
})

describe('DataTable — rowClick', () => {
  it('calls onRowClick with the row and the click event', async () => {
    const onRowClick = vi.fn()
    const wrapper = mount(DataTable, {
      props: { data: ROWS, columns: COLS, onRowClick },
    })
    await wrapper.find('tbody tr').trigger('click')
    expect(onRowClick).toHaveBeenCalledWith(ROWS[0], expect.any(MouseEvent))
  })

  it('does not add the clickable class when no rowClick listener is attached', () => {
    const wrapper = mount(DataTable, {
      props: { data: ROWS, columns: COLS },
    })
    expect(wrapper.find('tbody tr').classes()).not.toContain('dt-tr--clickable')
  })

  it('adds the clickable class when a rowClick listener is attached', () => {
    const wrapper = mount(DataTable, {
      props: { data: ROWS, columns: COLS, onRowClick: vi.fn() },
    })
    expect(wrapper.find('tbody tr').classes()).toContain('dt-tr--clickable')
  })

  it('clicking the selection checkbox does not call onRowClick', async () => {
    const onRowClick = vi.fn()
    const wrapper = mount(DataTable, {
      props: { data: ROWS, columns: COLS, selectable: true, onRowClick },
    })
    await wrapper.find('tbody tr input[type="checkbox"]').trigger('click')
    expect(onRowClick).not.toHaveBeenCalled()
  })

  it('adds the clickable class once a rowClick listener is attached after mount', async () => {
    const wrapper = mount(DataTable, {
      props: { data: ROWS, columns: COLS },
    })
    expect(wrapper.find('tbody tr').classes()).not.toContain('dt-tr--clickable')
    await wrapper.setProps({ onRowClick: vi.fn() })
    expect(wrapper.find('tbody tr').classes()).toContain('dt-tr--clickable')
  })
})

describe('DataTable — v-model:page / v-model:search-query', () => {
  it('emits the initial page and searchQuery once at mount, even with no interaction', () => {
    const wrapper = mount(DataTable, {
      props: { data: ROWS, columns: COLS },
    })
    expect(wrapper.emitted('update:page')![0]).toEqual([1])
    expect(wrapper.emitted('update:searchQuery')![0]).toEqual([''])
  })

  it('says no rows match, with a way out clearing search and filters', async () => {
    const wrapper = mount(DataTable, { props: { data: ROWS, columns: COLS } })
    await wrapper.find('input.dt-search-input').setValue('zzz')
    expect(wrapper.find('tbody').text()).toContain('No matching rows')
    const btn = wrapper
      .findAll('tbody button')
      .find((b) => b.text() === 'Clear search and filters')!
    await btn.trigger('click')
    expect((wrapper.find('input.dt-search-input').element as HTMLInputElement).value).toBe('')
    expect(wrapper.findAll('tbody tr')).toHaveLength(ROWS.length)
  })

  it('says "No rows", with no button, when there is no data at all', () => {
    const wrapper = mount(DataTable, { props: { data: [], columns: COLS } })
    expect(wrapper.find('tbody').text()).toBe('No rows')
    expect(wrapper.find('tbody button').exists()).toBe(false)
  })

  it('moves focus to the search box when a clear button removes itself', async () => {
    const wrapper = mount(DataTable, {
      props: { data: ROWS, columns: COLS },
      attachTo: document.body,
    })
    const search = wrapper.find('input.dt-search-input')
    for (const name of ['× Clear all', 'Clear search', 'Clear search and filters']) {
      await search.setValue('zzz')
      const btn = wrapper
        .findAll('button')
        .find((b) => b.text() === name || b.attributes('aria-label') === name)!
      ;(btn.element as HTMLElement).focus()
      await btn.trigger('click')
      expect(document.activeElement).toBe(search.element)
    }
    wrapper.unmount()
  })

  it('moves focus to the first toolbar button after Clear all when search is hidden', async () => {
    const wrapper = mount(DataTable, {
      props: {
        data: ROWS,
        columns: COLS,
        showSearch: false,
        initialViewState: { sorts: [{ key: 'name', dir: 'asc' }] },
      },
      attachTo: document.body,
    })
    await wrapper.find('th[data-col-key="score"]').trigger('click')
    const clearAll = wrapper.findAll('button').find((b) => b.text() === '× Clear all')!
    ;(clearAll.element as HTMLElement).focus()
    await clearAll.trigger('click')
    expect(document.activeElement).toBe(wrapper.find('button').element)
    wrapper.unmount()
  })

  it('names the pagination buttons from the labels', () => {
    const wrapper = mount(DataTable, {
      props: { data: ROWS, columns: COLS, initialViewState: { pageSize: 1 } },
    })
    expect(wrapper.findAll('.dt-page-btn').map((b) => b.attributes('aria-label'))).toEqual([
      'First page',
      'Previous page',
      'Next page',
      'Last page',
    ])
  })

  it('emits update:page when the page changes via pagination controls', async () => {
    const manyRows: Row[] = Array.from({ length: 25 }, (_, i) => ({
      id: i,
      name: `Row ${i}`,
      score: i,
    }))
    const wrapper = mount(DataTable, {
      props: { data: manyRows, columns: COLS, initialViewState: { pageSize: 10 } },
    })
    const nextBtn = wrapper.findAll('.dt-page-btn').find((b) => b.text() === '›')!
    await nextBtn.trigger('click')
    const pageEmits = wrapper.emitted('update:page')!
    expect(pageEmits[pageEmits.length - 1]).toEqual([2])
  })

  it('emits update:searchQuery when typing in the search box', async () => {
    const wrapper = mount(DataTable, { props: { data: ROWS, columns: COLS } })
    await wrapper.find('input.dt-search-input').setValue('ali')
    const queryEmits = wrapper.emitted('update:searchQuery')!
    expect(queryEmits[queryEmits.length - 1]).toEqual(['ali'])
  })

  it('binding :page jumps the table to that page at mount', () => {
    const manyRows: Row[] = Array.from({ length: 25 }, (_, i) => ({
      id: i,
      name: `Row ${i}`,
      score: i,
    }))
    const wrapper = mount(DataTable, {
      props: {
        data: manyRows,
        columns: COLS,
        initialViewState: { pageSize: 10 },
        page: 3,
      },
    })
    expect(wrapper.find('.dt-page-info').text()).toBe('Page 3 of 3')
  })

  it('binding :search-query pre-filters rows at mount', () => {
    const wrapper = mount(DataTable, {
      props: { data: ROWS, columns: COLS, searchQuery: 'ali' },
    })
    const names = wrapper.findAll('tbody tr td:first-child').map((td) => td.text())
    expect(names).toEqual(['Alice'])
  })

  it('changing the :page prop later re-syncs the table to that page', async () => {
    const manyRows: Row[] = Array.from({ length: 25 }, (_, i) => ({
      id: i,
      name: `Row ${i}`,
      score: i,
    }))
    const wrapper = mount(DataTable, {
      props: {
        data: manyRows,
        columns: COLS,
        initialViewState: { pageSize: 10 },
        page: 1,
      },
    })
    await wrapper.setProps({ page: 2 })
    expect(wrapper.find('.dt-page-info').text()).toContain('2')
  })
})

describe('DataTable — aggregate row', () => {
  it('does not render an aggregate row when there is no grouping', () => {
    const cols: ColumnDef<Row>[] = [
      { key: 'name', label: 'Name' },
      { key: 'score', label: 'Score', type: 'number', aggregate: 'sum' },
    ]
    const wrapper = mount(DataTable, { props: { data: ROWS, columns: cols } })
    expect(wrapper.find('.dt-agg-row').exists()).toBe(false)
  })

  it('renders an aggregate row per group when grouping is active', async () => {
    const cols: ColumnDef<Row>[] = [
      { key: 'name', label: 'Name', groupable: true },
      { key: 'score', label: 'Score', type: 'number', aggregate: 'sum' },
    ]
    const wrapper = mount(DataTable, { props: { data: ROWS, columns: cols } })
    const groupBtn = wrapper.findAll('button').find((b) => b.text() === 'Group')!
    await groupBtn.trigger('click')
    const nameItem = wrapper.findAll('.dt-dd-item').find((el) => el.text().includes('Name'))!
    await nameItem.trigger('click')
    expect(wrapper.find('.dt-agg-row').exists()).toBe(true)
  })
})

describe('DataTable — column align', () => {
  it("aligns a column's header, cells and aggregate cells with `align`", () => {
    const cols: ColumnDef<Row>[] = [
      { key: 'name', label: 'Name', groupable: true },
      { key: 'score', label: 'Score', type: 'number', aggregate: 'sum', align: 'end' },
    ]
    const wrapper = mount(DataTable, {
      props: {
        data: ROWS,
        columns: cols,
        defaultGroupsCollapsed: false,
        initialViewState: { groupBy: ['name'] },
      },
    })
    const ths = wrapper.findAll('th')
    expect(ths[ths.length - 1].find('.dt-th-spacer').exists()).toBe(true)
    expect(wrapper.findAll('.dt-th-spacer')).toHaveLength(1)
    const lastCells = wrapper
      .findAll('tbody tr')
      .filter((tr) => !tr.classes('dt-group-row'))
      .map((tr) => (tr.element.lastElementChild as HTMLElement).style.textAlign)
    expect(lastCells).toEqual(['end', 'end', 'end', 'end'])
  })

  it("right-aligns a number column by default, unless `align: 'start'`", () => {
    const cols: ColumnDef<Row>[] = [
      { key: 'id', label: 'ID', type: 'number', align: 'start' },
      { key: 'score', label: 'Score', type: 'number' },
    ]
    const wrapper = mount(DataTable, { props: { data: ROWS, columns: cols } })
    expect(wrapper.find('th[data-col-key="score"] .dt-th-spacer').exists()).toBe(true)
    expect(wrapper.findAll('.dt-th-spacer')).toHaveLength(1)
    const align = (key: string) =>
      wrapper
        .findAll(`td[data-col-key="${key}"]`)
        .map((td) => (td.element as HTMLElement).style.textAlign)
    expect(align('score')).toEqual(['end', 'end'])
    expect(align('id')).toEqual(['', ''])
  })

  it("sets a column's `width` on its header only, as a minimum", () => {
    const cols: ColumnDef<Row>[] = [{ key: 'name', label: 'Name', width: 160 }]
    const wrapper = mount(DataTable, { props: { data: ROWS, columns: cols } })
    const th = wrapper.find('th[data-col-key="name"]').element as HTMLElement
    expect([th.style.width, th.style.minWidth]).toEqual(['160px', '160px'])
    const tdWidths = wrapper
      .findAll('td[data-col-key="name"]')
      .map((td) => (td.element as HTMLElement).style.width)
    expect(tdWidths).toEqual(['', ''])
  })

  it("marks a column's header, cells and aggregate cells with `data-col-key`", () => {
    const cols: ColumnDef<Row>[] = [
      { key: 'name', label: 'Name', groupable: true },
      { key: 'score', label: 'Score', type: 'number', aggregate: 'sum' },
    ]
    const wrapper = mount(DataTable, {
      props: {
        data: ROWS,
        columns: cols,
        defaultGroupsCollapsed: false,
        initialViewState: { groupBy: ['name'] },
      },
    })
    expect(wrapper.find('th[data-col-key="score"]').exists()).toBe(true)
    const lastCells = [...wrapper.element.querySelectorAll('tbody tr:not(.dt-group-row)')].map(
      (tr) => tr.lastElementChild,
    )
    expect(lastCells).toHaveLength(4)
    expect([...wrapper.element.querySelectorAll('td[data-col-key="score"]')]).toEqual(lastCells)
  })

  it("marks a pinned column's header, cells and aggregate cells, and only those", () => {
    const cols: ColumnDef<Row>[] = [
      { key: 'name', label: 'Name', groupable: true },
      { key: 'id', label: 'ID' },
      { key: 'score', label: 'Score', type: 'number', aggregate: 'sum', pinned: true },
    ]
    const wrapper = mount(DataTable, {
      props: {
        data: ROWS,
        columns: cols,
        defaultGroupsCollapsed: false,
        initialViewState: { groupBy: ['name'] },
      },
    })
    const pinned = wrapper.findAll('.dt-pinned')
    expect(pinned).toHaveLength(5) // header + 2 rows + 2 aggregates
    expect(pinned.every((el) => el.attributes('data-col-key') === 'score')).toBe(true)
  })
})

describe('DataTable — bucketed grouping (groupValue/groupFormat)', () => {
  it("renders the bucket label from groupFormat instead of a sample row's raw value", async () => {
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
    const wrapper = mount(DataTable, { props: { data: ROWS, columns: cols } })
    const groupBtn = wrapper.findAll('button').find((b) => b.text() === 'Group')!
    await groupBtn.trigger('click')
    const scoreItem = wrapper.findAll('.dt-dd-item').find((el) => el.text().includes('Score'))!
    await scoreItem.trigger('click')
    // scores 90 and 60 bucket to 80 and 60 -> "80–100" and "60–80"
    expect(wrapper.text()).toContain('80–100')
    expect(wrapper.text()).toContain('60–80')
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
    const wrapper = mount(DataTable, {
      props: {
        data: ROWS,
        columns: cols,
        labels: LABELS_FR,
        initialViewState: { groupBy: ['name'] },
      },
    })
    expect(wrapper.find('.dt-group-text').text()).toContain('mai')
  })
})

describe('DataTable — filter dropdown', () => {
  const FILTER_COLS: ColumnDef<Row>[] = [
    { key: 'name', label: 'Name', filterable: true },
    { key: 'score', label: 'Score', type: 'number', filterable: true },
  ]

  it('defaults the detail pane to the first filterable column', async () => {
    const wrapper = mount(DataTable, { props: { data: ROWS, columns: FILTER_COLS } })
    const filterBtn = wrapper.findAll('button').find((b) => b.text() === 'Filter')!
    await filterBtn.trigger('click')
    expect(
      wrapper
        .findAll('.dt-filter-col-item')
        .find((el) => el.text().includes('Name'))!
        .classes(),
    ).toContain('dt-filter-col-item--active')
    expect(wrapper.findAll('.dt-dd-item').some((el) => el.text().includes('Alice'))).toBe(true)
    expect(wrapper.find('input[type="number"]').exists()).toBe(false)
  })

  it('clicking a column in the list switches the detail pane to it', async () => {
    const wrapper = mount(DataTable, { props: { data: ROWS, columns: FILTER_COLS } })
    const filterBtn = wrapper.findAll('button').find((b) => b.text() === 'Filter')!
    await filterBtn.trigger('click')
    const scoreItem = wrapper
      .findAll('.dt-filter-col-item')
      .find((el) => el.text().includes('Score'))!
    await scoreItem.trigger('click')
    expect(wrapper.find('input[type="number"]').exists()).toBe(true)
    expect(wrapper.findAll('.dt-dd-item')).toHaveLength(0)
  })

  // Regression: filterEscapeClearable used to check only the active column's own search term,
  // with no check on where focus actually was — so Escape pressed anywhere else in the panel
  // (e.g. a left-pane column button) could still silently clear that column's value search.
  it("Escape clears the active column's value search only when focus is inside the detail pane", async () => {
    const wrapper = mount(DataTable, {
      props: { data: ROWS, columns: FILTER_COLS },
      attachTo: document.body,
    })
    const filterBtn = wrapper.findAll('button').find((b) => b.text() === 'Filter')!
    await filterBtn.trigger('click')
    const valueSearch = wrapper.find('.dt-filter-detail input.dt-dd-search')
    await valueSearch.setValue('9')
    ;(valueSearch.element as HTMLElement).focus()
    await valueSearch.trigger('keydown', { key: 'Escape' })
    expect((valueSearch.element as HTMLInputElement).value).toBe('')
    wrapper.unmount()
  })

  it('the left-pane column search has a labeled clear button, shown only once it has a value', async () => {
    const wrapper = mount(DataTable, { props: { data: ROWS, columns: FILTER_COLS } })
    const filterBtn = wrapper.findAll('button').find((b) => b.text() === 'Filter')!
    await filterBtn.trigger('click')
    const search = wrapper.find('.dt-filter-cols-search')
    expect(wrapper.find('.dt-filter-cols-search-wrap .dt-dd-search-clear').exists()).toBe(false)
    await search.setValue('sco')
    const clearBtn = wrapper.find('.dt-filter-cols-search-wrap .dt-dd-search-clear')
    expect(clearBtn.exists()).toBe(true)
    await clearBtn.trigger('click')
    expect((wrapper.find('.dt-filter-cols-search').element as HTMLInputElement).value).toBe('')
  })

  it('the value search has a labeled clear button, shown only once it has a value', async () => {
    const wrapper = mount(DataTable, { props: { data: ROWS, columns: FILTER_COLS } })
    const filterBtn = wrapper.findAll('button').find((b) => b.text() === 'Filter')!
    await filterBtn.trigger('click')
    const valueSearch = wrapper.find('.dt-filter-detail input.dt-dd-search')
    expect(wrapper.find('.dt-filter-detail .dt-dd-search-clear').exists()).toBe(false)
    await valueSearch.setValue('ali')
    const clearBtn = wrapper.find('.dt-filter-detail .dt-dd-search-clear')
    expect(clearBtn.exists()).toBe(true)
    await clearBtn.trigger('click')
    expect(
      (wrapper.find('.dt-filter-detail input.dt-dd-search').element as HTMLInputElement).value,
    ).toBe('')
  })

  it('does not clear the value search when focus is elsewhere in the panel (e.g. the left pane)', async () => {
    const wrapper = mount(DataTable, {
      props: { data: ROWS, columns: FILTER_COLS },
      attachTo: document.body,
    })
    const filterBtn = wrapper.findAll('button').find((b) => b.text() === 'Filter')!
    await filterBtn.trigger('click')
    const valueSearch = wrapper.find('.dt-filter-detail input.dt-dd-search')
    await valueSearch.setValue('9')
    const nameColBtn = wrapper
      .findAll('.dt-filter-col-item')
      .find((el) => el.text().includes('Name'))!
    ;(nameColBtn.element as HTMLElement).focus()
    await nameColBtn.trigger('keydown', { key: 'Escape' })
    expect((valueSearch.element as HTMLInputElement).value).toBe('9') // untouched
    wrapper.unmount()
  })

  it('hides a value with zero rows matching under other active filters', async () => {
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
    const wrapper = mount(DataTable, { props: { data: ROWS2, columns: COLS2 } })
    const filterBtn = wrapper.findAll('button').find((b) => b.text() === 'Filter')!
    await filterBtn.trigger('click')
    // Narrow to Alice only: `name` is checked-by-default (see docs/filter-dropdown.md's "Filter dropdown"), so
    // exclude everyone via select-all, then re-check just Alice.
    await wrapper.find('.dt-filter-search-row > input[type=checkbox]').trigger('change')
    await checklistCheckbox(wrapper, 'Alice').trigger('click')
    const deptItem = wrapper
      .findAll('.dt-filter-col-item')
      .find((el) => el.text().includes('Dept'))!
    await deptItem.trigger('click')
    const labels = wrapper.findAll('.dt-dd-item').map((el) => el.text())
    expect(labels.some((t) => t.startsWith('Eng'))).toBe(true)
    expect(labels.some((t) => t.startsWith('HR'))).toBe(false)
  })

  it('keeps an excluded value visible even when its live count drops to 0', async () => {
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
    const wrapper = mount(DataTable, { props: { data: ROWS2, columns: COLS2 } })
    const filterBtn = wrapper.findAll('button').find((b) => b.text() === 'Filter')!
    await filterBtn.trigger('click')
    const deptItem = wrapper
      .findAll('.dt-filter-col-item')
      .find((el) => el.text().includes('Dept'))!
    await deptItem.trigger('click')
    // Exclude (uncheck) dept=HR (Bob) while it's still visible to click — this is what makes it
    // "already touched" (see filterValuesByCount's exclude-model counterpart).
    await checklistCheckbox(wrapper, 'HR').trigger('click')
    const scoreItem = wrapper
      .findAll('.dt-filter-col-item')
      .find((el) => el.text().includes('Score'))!
    await scoreItem.trigger('click')
    // A min-score range filter that excludes Bob (score 60) zeroes HR's live facet count —
    // range filters, unlike a column's own checklist filter, are never excluded from a facet.
    await wrapper.find('input[type="number"][aria-label$=" Min"]').setValue('100')
    await deptItem.trigger('click')
    expect((checklistCheckbox(wrapper, 'HR').element as HTMLInputElement).checked).toBe(false)
  })

  it('search narrows the checklist to matching values', async () => {
    const wrapper = mount(DataTable, { props: { data: ROWS, columns: FILTER_COLS } })
    const filterBtn = wrapper.findAll('button').find((b) => b.text() === 'Filter')!
    await filterBtn.trigger('click')
    await valueSearchInput(wrapper).setValue('ali')
    const labels = wrapper.findAll('.dt-dd-item').map((el) => el.text())
    expect(labels.some((t) => t.includes('Alice'))).toBe(true)
    expect(labels.some((t) => t.includes('Bob'))).toBe(false)
  })

  function checklistCheckbox(wrapper: ReturnType<typeof mount>, value: string) {
    return wrapper
      .findAll('.dt-dd-item')
      .find((el) => el.text().startsWith(value))!
      .find('input[type="checkbox"]')
  }

  // The Filter dropdown's own value-search box shares the `.dt-dd-search` class with the left
  // column pane's newer column-search box (see "Dropdown column search and keyboard navigation")
  // — the column-search box renders first in DOM order, so grab the *last* match, not the first.
  function valueSearchInput(wrapper: ReturnType<typeof mount>) {
    const all = wrapper.findAll('.dt-dd-search')
    return all[all.length - 1]
  }

  it('select-all checkbox excludes (unchecks) every currently listed value', async () => {
    // `name` is checked-by-default (see docs/filter-dropdown.md's "Filter dropdown") — nothing excluded yet,
    // so clicking the master checkbox excludes everyone.
    const wrapper = mount(DataTable, { props: { data: ROWS, columns: FILTER_COLS } })
    const filterBtn = wrapper.findAll('button').find((b) => b.text() === 'Filter')!
    await filterBtn.trigger('click')
    await wrapper.find('.dt-filter-search-row > input[type=checkbox]').trigger('change')
    expect((checklistCheckbox(wrapper, 'Alice').element as HTMLInputElement).checked).toBe(false)
    expect((checklistCheckbox(wrapper, 'Bob').element as HTMLInputElement).checked).toBe(false)
  })

  it('shows and edits an include filter from view state, without ≠ toggles, until it empties', async () => {
    const wrapper = mount(DataTable, {
      props: {
        data: ROWS,
        columns: FILTER_COLS,
        initialViewState: { filters: { name: ['Alice'] } },
      },
    })
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Filter')!
      .trigger('click')
    const checked = () =>
      ['Alice', 'Bob'].map(
        (v) => (checklistCheckbox(wrapper, v).element as HTMLInputElement).checked,
      )
    const click = (v: string) => checklistCheckbox(wrapper, v).trigger('click')
    expect(checked()).toEqual([true, false])
    expect(wrapper.find('[data-dd-value-exclude]').exists()).toBe(false)
    await click('Bob')
    expect(checked()).toEqual([true, true])
    await click('Alice')
    await click('Bob')
    // No filter left: back to the checked-by-default model
    expect(checked()).toEqual([true, true])
    await click('Bob')
    expect(checked()).toEqual([true, false])
    expect(wrapper.find('[data-dd-value-exclude]').exists()).toBe(false)
  })

  it('select-all checkbox re-checks every value when all are already excluded', async () => {
    const wrapper = mount(DataTable, { props: { data: ROWS, columns: FILTER_COLS } })
    const filterBtn = wrapper.findAll('button').find((b) => b.text() === 'Filter')!
    await filterBtn.trigger('click')
    const selectAll = wrapper.find('.dt-filter-search-row > input[type=checkbox]')
    await selectAll.trigger('change')
    await selectAll.trigger('change')
    expect((checklistCheckbox(wrapper, 'Alice').element as HTMLInputElement).checked).toBe(true)
    expect((checklistCheckbox(wrapper, 'Bob').element as HTMLInputElement).checked).toBe(true)
  })

  it('the Filter toolbar button has no clear-filters button until a filter is active', async () => {
    const wrapper = mount(DataTable, { props: { data: ROWS, columns: FILTER_COLS } })
    expect(wrapper.find('[title="Clear filters"]').exists()).toBe(false)
  })

  it('the toolbar clear-filters button clears all filters without opening the dropdown', async () => {
    const wrapper = mount(DataTable, { props: { data: ROWS, columns: FILTER_COLS } })
    const filterToggle = () => wrapper.findAll('button').find((b) => b.text().startsWith('Filter'))!
    await filterToggle().trigger('click')
    await checklistCheckbox(wrapper, 'Alice').trigger('click')
    await filterToggle().trigger('click') // close it

    await wrapper.find('[title="Clear filters"]').trigger('click')
    expect(wrapper.find('.dt-dd').exists()).toBe(false) // still closed, not reopened
    expect(wrapper.findAll('tbody tr')).toHaveLength(2)
  })

  it('select-all checkbox only affects the search-narrowed values', async () => {
    const wrapper = mount(DataTable, { props: { data: ROWS, columns: FILTER_COLS } })
    const filterBtn = wrapper.findAll('button').find((b) => b.text() === 'Filter')!
    await filterBtn.trigger('click')
    await valueSearchInput(wrapper).setValue('ali')
    await wrapper.find('.dt-filter-search-row > input[type=checkbox]').trigger('change')
    expect((checklistCheckbox(wrapper, 'Alice').element as HTMLInputElement).checked).toBe(false)
    await valueSearchInput(wrapper).setValue('')
    expect((checklistCheckbox(wrapper, 'Bob').element as HTMLInputElement).checked).toBe(true)
  })

  it('shift-clicking a checklist value range-excludes from the last-clicked value', async () => {
    const ROWS4: Row[] = [
      { id: 1, name: 'Alice', score: 90 },
      { id: 2, name: 'Bob', score: 60 },
      { id: 3, name: 'Clara', score: 80 },
      { id: 4, name: 'David', score: 70 },
    ]
    const wrapper = mount(DataTable, { props: { data: ROWS4, columns: FILTER_COLS } })
    const filterBtn = wrapper.findAll('button').find((b) => b.text() === 'Filter')!
    await filterBtn.trigger('click')
    await checklistCheckbox(wrapper, 'Alice').trigger('click') // exclude Alice, becomes the anchor
    // Direction mirrors what a plain click on Clara (currently checked) would do: exclude the
    // whole Alice..Clara range (alphabetized: Alice, Bob, Clara, David).
    await checklistCheckbox(wrapper, 'Clara').trigger('click', { shiftKey: true })
    expect((checklistCheckbox(wrapper, 'Alice').element as HTMLInputElement).checked).toBe(false)
    expect((checklistCheckbox(wrapper, 'Bob').element as HTMLInputElement).checked).toBe(false)
    expect((checklistCheckbox(wrapper, 'Clara').element as HTMLInputElement).checked).toBe(false)
    expect((checklistCheckbox(wrapper, 'David').element as HTMLInputElement).checked).toBe(true)
  })

  it('shift-clicking an already-excluded checklist value re-checks the range', async () => {
    const ROWS4: Row[] = [
      { id: 1, name: 'Alice', score: 90 },
      { id: 2, name: 'Bob', score: 60 },
      { id: 3, name: 'Clara', score: 80 },
      { id: 4, name: 'David', score: 70 },
    ]
    const wrapper = mount(DataTable, { props: { data: ROWS4, columns: FILTER_COLS } })
    const filterBtn = wrapper.findAll('button').find((b) => b.text() === 'Filter')!
    await filterBtn.trigger('click')
    await wrapper.find('.dt-filter-search-row > input[type=checkbox]').trigger('change') // exclude everyone
    await checklistCheckbox(wrapper, 'Alice').trigger('click') // re-check Alice
    await checklistCheckbox(wrapper, 'Alice').trigger('click') // re-exclude Alice, becomes anchor
    // Clara is still excluded (from select-all), so this shift-click's target-based direction
    // re-checks the whole range — David's own (untouched-since-select-all) exclusion is unaffected.
    await checklistCheckbox(wrapper, 'Clara').trigger('click', { shiftKey: true })
    expect((checklistCheckbox(wrapper, 'Alice').element as HTMLInputElement).checked).toBe(true)
    expect((checklistCheckbox(wrapper, 'Bob').element as HTMLInputElement).checked).toBe(true)
    expect((checklistCheckbox(wrapper, 'Clara').element as HTMLInputElement).checked).toBe(true)
    expect((checklistCheckbox(wrapper, 'David').element as HTMLInputElement).checked).toBe(false)
  })

  it('hides the select-all checkbox when search matches no values', async () => {
    const wrapper = mount(DataTable, { props: { data: ROWS, columns: FILTER_COLS } })
    const filterBtn = wrapper.findAll('button').find((b) => b.text() === 'Filter')!
    await filterBtn.trigger('click')
    await valueSearchInput(wrapper).setValue('zzz')
    expect(wrapper.find('.dt-filter-search-row > input[type=checkbox]').exists()).toBe(false)
    expect(wrapper.find('.dt-dd-search').exists()).toBe(true)
  })

  it("renders a range slider with bounds matching the numeric column's actual min/max", async () => {
    const wrapper = mount(DataTable, { props: { data: ROWS, columns: FILTER_COLS } })
    const filterBtn = wrapper.findAll('button').find((b) => b.text() === 'Filter')!
    await filterBtn.trigger('click')
    const scoreItem = wrapper
      .findAll('.dt-filter-col-item')
      .find((el) => el.text().includes('Score'))!
    await scoreItem.trigger('click')
    const thumbs = wrapper.findAll('.dt-range-slider-thumb')
    expect(thumbs).toHaveLength(2)
    expect((thumbs[0].element as HTMLInputElement).min).toBe('60')
    expect((thumbs[0].element as HTMLInputElement).max).toBe('90')
    expect((thumbs[0].element as HTMLInputElement).value).toBe('60')
    expect((thumbs[1].element as HTMLInputElement).value).toBe('90')
  })

  it("shows the column's data bounds through its format as placeholders, and names the inputs", async () => {
    const cols = FILTER_COLS.map((c) =>
      c.key === 'score' ? { ...c, format: (v: unknown) => `${v} pts` } : c,
    )
    const wrapper = mount(DataTable, { props: { data: ROWS, columns: cols } })
    const filterBtn = wrapper.findAll('button').find((b) => b.text() === 'Filter')!
    await filterBtn.trigger('click')
    const scoreItem = wrapper
      .findAll('.dt-filter-col-item')
      .find((el) => el.text().includes('Score'))!
    await scoreItem.trigger('click')
    const min = wrapper.find('input[type="number"][aria-label="Score Min"]')
    expect((min.element as HTMLInputElement).value).toBe('')
    expect(min.attributes('placeholder')).toBe('60 pts') // Bob
    expect(
      wrapper.find('input[type="number"][aria-label="Score Max"]').attributes('placeholder'),
    ).toBe('90 pts') // Alice
    expect(wrapper.findAll('input[type="range"]').map((t) => t.attributes('aria-label'))).toEqual([
      'Score Min',
      'Score Max',
    ])
    // Bounds are a display-only default — no filter is actually active yet.
    expect(wrapper.findAll('tbody tr')).toHaveLength(2)
    expect(scoreItem.find('.dt-filter-col-dot').exists()).toBe(false)
  })

  it('dragging a slider thumb updates the plain min/max inputs and filters rows', async () => {
    const wrapper = mount(DataTable, { props: { data: ROWS, columns: FILTER_COLS } })
    const filterBtn = wrapper.findAll('button').find((b) => b.text() === 'Filter')!
    await filterBtn.trigger('click')
    const scoreItem = wrapper
      .findAll('.dt-filter-col-item')
      .find((el) => el.text().includes('Score'))!
    await scoreItem.trigger('click')
    const low = wrapper.findAll('.dt-range-slider-thumb')[0]
    await low.setValue('75')
    expect(
      (wrapper.find('input[type="number"][aria-label$=" Min"]').element as HTMLInputElement).value,
    ).toBe('75')
    expect(wrapper.findAll('tbody tr')).toHaveLength(1) // only Alice (90) remains
  })

  it('marks the column with a clear button and an active-bar chip once a range filter is set', async () => {
    const wrapper = mount(DataTable, { props: { data: ROWS, columns: FILTER_COLS } })
    const filterBtn = wrapper.findAll('button').find((b) => b.text() === 'Filter')!
    await filterBtn.trigger('click')
    const scoreItem = wrapper
      .findAll('.dt-filter-col-item')
      .find((el) => el.text().includes('Score'))!
    await scoreItem.trigger('click')
    await wrapper.find('input[type="number"][aria-label$=" Min"]').setValue('80')
    const scoreRow = wrapper
      .findAll('.dt-filter-col-row')
      .find((el) => el.text().includes('Score'))!
    expect(scoreRow.find('.dt-filter-col-clear').exists()).toBe(true)
    const chip = wrapper.findAll('.dt-chip--filter').find((el) => el.text().includes('Score'))
    expect(chip?.text()).toContain('80')
  })

  it("clicking a range filter's active-bar chip clears it and unfilters the rows", async () => {
    const wrapper = mount(DataTable, { props: { data: ROWS, columns: FILTER_COLS } })
    const filterBtn = wrapper.findAll('button').find((b) => b.text() === 'Filter')!
    await filterBtn.trigger('click')
    const scoreItem = wrapper
      .findAll('.dt-filter-col-item')
      .find((el) => el.text().includes('Score'))!
    await scoreItem.trigger('click')
    await wrapper.find('input[type="number"][aria-label$=" Min"]').setValue('80')
    expect(wrapper.findAll('tbody tr')).toHaveLength(1) // only Alice (90) remains
    const chip = wrapper.findAll('.dt-chip--filter').find((el) => el.text().includes('Score'))!
    await chip.find('.dt-chip-x').trigger('click')
    expect(
      (wrapper.find('input[type="number"][aria-label$=" Min"]').element as HTMLInputElement).value,
    ).toBe('')
    expect(wrapper.findAll('tbody tr')).toHaveLength(2)
  })

  it('a non-multi-value checklist item explains the plain hide/show toggle, not the tri-state cycle', async () => {
    const wrapper = mount(DataTable, { props: { data: ROWS, columns: FILTER_COLS } })
    const filterBtn = wrapper.findAll('button').find((b) => b.text() === 'Filter')!
    await filterBtn.trigger('click')
    const alice = checklistCheckbox(wrapper, 'Alice')
    expect(alice.attributes('title')).toBe('Click to hide this value')
    await alice.trigger('click')
    expect(alice.attributes('title')).toBe('Hidden — click to show again')
  })

  it('Escape on the Others row clears the search and keeps focus in the pane (U17)', async () => {
    const wrapper = mount(DataTable, {
      props: { data: ROWS, columns: FILTER_COLS },
      attachTo: document.body,
    })
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Filter')!
      .trigger('click')
    await valueSearchInput(wrapper).setValue('ali')
    const others = wrapper.find('.dt-filter-others input[type="checkbox"]')
    ;(others.element as HTMLElement).focus()
    await others.trigger('keydown', { key: 'Escape' })
    await new Promise((r) => setTimeout(r))
    expect(wrapper.find('.dt-filter-others').exists()).toBe(false)
    expect(document.activeElement).toBe(valueSearchInput(wrapper).element)
    wrapper.unmount()
  })

  it('an "Others" row appears once the value search narrows the list, bulk-(un)checking everything it hides', async () => {
    const wrapper = mount(DataTable, { props: { data: ROWS, columns: FILTER_COLS } })
    const filterBtn = wrapper.findAll('button').find((b) => b.text() === 'Filter')!
    await filterBtn.trigger('click')
    expect(wrapper.find('.dt-filter-others').exists()).toBe(false)
    await valueSearchInput(wrapper).setValue('ali')
    const others = wrapper.find('.dt-filter-others input[type="checkbox"]')
    // Nothing excluded yet — Others (Bob) starts checked.
    expect((others.element as HTMLInputElement).checked).toBe(true)
    await others.trigger('click')
    expect((checklistCheckbox(wrapper, 'Alice').element as HTMLInputElement).checked).toBe(true)
    await valueSearchInput(wrapper).setValue('')
    expect((checklistCheckbox(wrapper, 'Bob').element as HTMLInputElement).checked).toBe(false)
  })

  it('caches isMultiValueColumn per column instead of rescanning the dataset on every revisit', async () => {
    // isMultiValueColumn's own scan never short-circuits for a scalar column (no array value to
    // find), so without a per-column cache, revisiting an already-checked column reran the full
    // dataset scan every time. Counting real invocations of `.some` on the data array (via a
    // Proxy) proves the cache actually avoids the repeat scan, not just that behavior stays
    // correct.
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
    const wrapper = mount(DataTable, { props: { data, columns: cols } })
    const filterBtn = wrapper.findAll('button').find((b) => b.text() === 'Filter')!
    await filterBtn.trigger('click')
    const selectCol = async (label: string) => {
      await wrapper
        .findAll('.dt-filter-col-item')
        .find((el) => el.text().includes(label))!
        .trigger('click')
    }
    await selectCol('Dept')
    await selectCol('Name')
    expect(someCalls).toBe(2)
    await selectCol('Dept')
    await selectCol('Name')
    expect(someCalls).toBe(2)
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

  function tagCheckbox(wrapper: ReturnType<typeof mount>, value: string) {
    return wrapper
      .findAll('.dt-dd-item')
      .find((el) => el.text().startsWith(value))!
      .find('input[type="checkbox"]')
  }

  function excludeButton(wrapper: ReturnType<typeof mount>, value: string) {
    return wrapper.find(`button[data-dd-value-exclude][data-value="${value}"]`)
  }

  function names(wrapper: ReturnType<typeof mount>): string[] {
    return wrapper.findAll('tbody tr td:first-child').map((td) => td.text())
  }

  // The Filter dropdown's own value-search box shares the `.dt-dd-search` class with the left
  // column pane's column-search box — grab the *last* match, not the first (see the identical
  // helper in the "filter dropdown" describe block above).
  function valueSearchInput(wrapper: ReturnType<typeof mount>) {
    const all = wrapper.findAll('.dt-dd-search')
    return all[all.length - 1]
  }

  it('the checkbox includes a value and the ≠ button excludes it, each dropping the other', async () => {
    const wrapper = mount(DataTable, { props: { data: GAMES, columns: GAME_COLS } })
    const filterBtn = wrapper.findAll('button').find((b) => b.text() === 'Filter')!
    await filterBtn.trigger('click')
    const rpg = () => tagCheckbox(wrapper, 'RPG').element as HTMLInputElement

    await tagCheckbox(wrapper, 'RPG').trigger('click')
    expect(rpg().checked).toBe(true)
    expect(names(wrapper)).toEqual(['Game A'])

    await excludeButton(wrapper, 'RPG').trigger('click')
    expect(rpg().checked).toBe(false)
    expect(rpg().indeterminate).toBe(false)
    expect(excludeButton(wrapper, 'RPG').attributes('aria-pressed')).toBe('true')
    expect(excludeButton(wrapper, 'RPG').attributes('aria-label')).toBe('Exclude RPG')
    expect(names(wrapper)).toEqual(['Game B']) // Game A has RPG, now excluded

    await tagCheckbox(wrapper, 'RPG').trigger('click')
    expect(rpg().checked).toBe(true)
    expect(excludeButton(wrapper, 'RPG').attributes('aria-pressed')).toBe('false')

    await tagCheckbox(wrapper, 'RPG').trigger('click')
    expect(names(wrapper)).toEqual(['Game A', 'Game B'])
  })

  it('reaches the ≠ buttons by keyboard: → from a checkbox, ↓ along them, ← back', async () => {
    const wrapper = mount(DataTable, {
      props: { data: GAMES, columns: GAME_COLS },
      attachTo: document.body,
    })
    const filterBtn = wrapper.findAll('button').find((b) => b.text() === 'Filter')!
    await filterBtn.trigger('click')
    ;(tagCheckbox(wrapper, 'Action').element as HTMLInputElement).focus()
    await tagCheckbox(wrapper, 'Action').trigger('keydown', { key: 'ArrowRight' })
    expect(document.activeElement).toBe(excludeButton(wrapper, 'Action').element)
    await excludeButton(wrapper, 'Action').trigger('keydown', { key: 'ArrowDown' })
    await flushPromises()
    expect(document.activeElement).toBe(excludeButton(wrapper, 'Adventure').element)
    await excludeButton(wrapper, 'Adventure').trigger('keydown', { key: 'ArrowLeft' })
    expect(document.activeElement).toBe(tagCheckbox(wrapper, 'Adventure').element)
    wrapper.unmount()
  })

  it('renders an exclude filter as its own chip, distinct from an include chip', async () => {
    const wrapper = mount(DataTable, { props: { data: GAMES, columns: GAME_COLS } })
    const filterBtn = wrapper.findAll('button').find((b) => b.text() === 'Filter')!
    await filterBtn.trigger('click')
    await excludeButton(wrapper, 'RPG').trigger('click')

    const chip = wrapper.findAll('.dt-chip--exclude').find((el) => el.text().includes('RPG'))
    expect(chip).toBeTruthy()
    expect(chip!.text()).toContain('≠')
  })

  it("clearing an include chip on a column doesn't clear that same column's exclude chip, and vice versa", async () => {
    const wrapper = mount(DataTable, { props: { data: GAMES, columns: GAME_COLS } })
    const filterBtn = wrapper.findAll('button').find((b) => b.text() === 'Filter')!
    await filterBtn.trigger('click')
    await tagCheckbox(wrapper, 'Action').trigger('click') // include Action
    await excludeButton(wrapper, 'RPG').trigger('click')

    const includeChip = wrapper
      .findAll('.dt-chip--filter')
      .find((el) => el.text().includes('Action'))!
    await includeChip.find('.dt-chip-x').trigger('click')

    expect(wrapper.findAll('.dt-chip--filter').some((el) => el.text().includes('Action'))).toBe(
      false,
    )
    expect(excludeButton(wrapper, 'RPG').attributes('aria-pressed')).toBe('true')

    const excludeChip = wrapper
      .findAll('.dt-chip--exclude')
      .find((el) => el.text().includes('RPG'))!
    await excludeChip.find('.dt-chip-x').trigger('click')
    expect((tagCheckbox(wrapper, 'Action').element as HTMLInputElement).checked).toBe(false)
  })

  it('select-all moves listed values into the include set, clearing any that were excluded', async () => {
    const wrapper = mount(DataTable, { props: { data: GAMES, columns: GAME_COLS } })
    const filterBtn = wrapper.findAll('button').find((b) => b.text() === 'Filter')!
    await filterBtn.trigger('click')
    await excludeButton(wrapper, 'RPG').trigger('click')

    await wrapper.find('.dt-filter-search-row > input[type=checkbox]').trigger('change')
    expect((tagCheckbox(wrapper, 'RPG').element as HTMLInputElement).checked).toBe(true)
    expect(excludeButton(wrapper, 'RPG').attributes('aria-pressed')).toBe('false')
  })

  it("select-all's deselect branch only clears the include set, leaving an unrelated exclude untouched", async () => {
    const wrapper = mount(DataTable, { props: { data: GAMES, columns: GAME_COLS } })
    const filterBtn = wrapper.findAll('button').find((b) => b.text() === 'Filter')!
    await filterBtn.trigger('click')
    await tagCheckbox(wrapper, 'Action').trigger('click') // include Action
    await excludeButton(wrapper, 'RPG').trigger('click')

    const selectAll = wrapper.find('.dt-filter-search-row > input[type=checkbox]')
    expect((selectAll.element as HTMLInputElement).indeterminate).toBe(true)
    await selectAll.trigger('change')

    expect((tagCheckbox(wrapper, 'Action').element as HTMLInputElement).checked).toBe(false)
    expect((tagCheckbox(wrapper, 'RPG').element as HTMLInputElement).checked).toBe(false)
    expect(excludeButton(wrapper, 'RPG').attributes('aria-pressed')).toBe('true')
    expect(names(wrapper)).toEqual(['Game B'])
  })

  it("a multi-value column's checkbox has no tooltip; the excluded row is marked", async () => {
    const wrapper = mount(DataTable, { props: { data: GAMES, columns: GAME_COLS } })
    const filterBtn = wrapper.findAll('button').find((b) => b.text() === 'Filter')!
    await filterBtn.trigger('click')
    expect(tagCheckbox(wrapper, 'Action').attributes('title')).toBeUndefined()
    await excludeButton(wrapper, 'Action').trigger('click')
    const row = wrapper.findAll('.dt-dd-item').find((el) => el.text().startsWith('Action'))!
    expect(row.classes()).toContain('dt-dd-item--exclude')
  })

  it('bulk-(de)selects hidden values via the include set for a multi-value column', async () => {
    const wrapper = mount(DataTable, { props: { data: GAMES, columns: GAME_COLS } })
    const filterBtn = wrapper.findAll('button').find((b) => b.text() === 'Filter')!
    await filterBtn.trigger('click')
    await valueSearchInput(wrapper).setValue('action')
    const others = wrapper.find('.dt-filter-others input[type="checkbox"]')
    // None of the non-matching values (RPG, Adventure) are included yet.
    expect((others.element as HTMLInputElement).checked).toBe(false)
    await others.trigger('click')
    await valueSearchInput(wrapper).setValue('')
    expect((tagCheckbox(wrapper, 'RPG').element as HTMLInputElement).checked).toBe(true)
    expect((tagCheckbox(wrapper, 'Adventure').element as HTMLInputElement).checked).toBe(true)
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

  function tagCheckbox(wrapper: ReturnType<typeof mount>, value: string) {
    return wrapper
      .findAll('.dt-dd-item')
      .find((el) => el.text().startsWith(value))!
      .find('input[type="checkbox"]')
  }

  function names(wrapper: ReturnType<typeof mount>): string[] {
    return wrapper.findAll('tbody tr td:first-child').map((td) => td.text())
  }

  function matchModeBtn(wrapper: ReturnType<typeof mount>, label: 'Any' | 'All') {
    return wrapper.findAll('.dt-filter-match-mode').find((el) => el.text() === label)!
  }

  function selectFilterCol(wrapper: ReturnType<typeof mount>, label: string) {
    return wrapper
      .findAll('.dt-filter-col-item')
      .find((el) => el.text() === label)!
      .trigger('click')
  }

  it('is shown as a segmented Any/All control for an array-valued column, both options always present', async () => {
    const wrapper = mount(DataTable, { props: { data: GAMES, columns: GAME_COLS } })
    const filterBtn = wrapper.findAll('button').find((b) => b.text() === 'Filter')!
    await filterBtn.trigger('click')

    const anyBtn = matchModeBtn(wrapper, 'Any')
    const allBtn = matchModeBtn(wrapper, 'All')
    // "Any" (the default) starts engaged, "All" doesn't — neither is a passive non-state, so
    // both remain visible the whole time, unlike a single button whose label/state would change.
    expect(anyBtn.attributes('aria-pressed')).toBe('true')
    expect(allBtn.attributes('aria-pressed')).toBe('false')

    await tagCheckbox(wrapper, 'Action').trigger('click')
    await tagCheckbox(wrapper, 'RPG').trigger('click')
    expect(names(wrapper).sort()).toEqual(['Game A', 'Game B', 'Game C'])

    await allBtn.trigger('click')
    expect(matchModeBtn(wrapper, 'Any').attributes('aria-pressed')).toBe('false')
    expect(matchModeBtn(wrapper, 'All').attributes('aria-pressed')).toBe('true')
    expect(names(wrapper)).toEqual(['Game A'])

    // Clicking "Any" again sets it back directly (not a re-click-to-cycle-back toggle).
    await matchModeBtn(wrapper, 'Any').trigger('click')
    expect(names(wrapper).sort()).toEqual(['Game A', 'Game B', 'Game C'])
  })

  it('is not shown for a plain scalar column', async () => {
    const cols: ColumnDef<Game>[] = [{ key: 'name', label: 'Name', filterable: true }]
    const wrapper = mount(DataTable, { props: { data: GAMES, columns: cols } })
    const filterBtn = wrapper.findAll('button').find((b) => b.text() === 'Filter')!
    await filterBtn.trigger('click')
    expect(wrapper.findAll('.dt-filter-match-mode')).toHaveLength(0)
  })

  it("flipping one column's match mode updates another column's facet counts", async () => {
    const cols: ColumnDef<Game>[] = [
      { key: 'name', label: 'Name', filterable: true },
      { key: 'tags', label: 'Tags', filterable: true },
    ]
    const wrapper = mount(DataTable, { props: { data: GAMES, columns: cols } })
    const filterBtn = wrapper.findAll('button').find((b) => b.text() === 'Filter')!
    await filterBtn.trigger('click')
    await selectFilterCol(wrapper, 'Tags')
    await tagCheckbox(wrapper, 'Action').trigger('click')
    await tagCheckbox(wrapper, 'RPG').trigger('click')

    await matchModeBtn(wrapper, 'All').trigger('click')
    await selectFilterCol(wrapper, 'Name')
    // Only Game A has both Action and RPG, so Game B/C never match the "all" narrowing and
    // drop out of Name's faceted checklist entirely.
    expect(wrapper.findAll('.dt-dd-item').some((el) => el.text().startsWith('Game B'))).toBe(false)

    await selectFilterCol(wrapper, 'Tags')
    await matchModeBtn(wrapper, 'Any').trigger('click')
    await selectFilterCol(wrapper, 'Name')
    expect(wrapper.findAll('.dt-dd-item').some((el) => el.text().startsWith('Game B'))).toBe(true)
  })
})

describe('DataTable — virtualized filter checklist', () => {
  const MANY_COLS: ColumnDef<Row>[] = [{ key: 'name', label: 'Name', filterable: true }]
  const MANY_ROWS: Row[] = Array.from({ length: 500 }, (_, i) => ({
    id: i,
    name: `Value ${String(i).padStart(4, '0')}`,
    score: i,
  }))

  it('only mounts the rows scrolled into view, not every distinct value', async () => {
    const wrapper = mount(DataTable, {
      props: { data: MANY_ROWS, columns: MANY_COLS },
    })
    const filterBtn = wrapper.findAll('button').find((b) => b.text() === 'Filter')!
    await filterBtn.trigger('click')
    const items = wrapper.findAll('.dt-filter-list .dt-dd-item')
    expect(items.length).toBeGreaterThan(0)
    expect(items.length).toBeLessThan(50)
  })

  it('renders a different slice of values after scrolling', async () => {
    const wrapper = mount(DataTable, {
      props: {
        data: MANY_ROWS,
        columns: MANY_COLS,
        initialViewState: { pageSize: 10 },
      },
    })
    const filterBtn = wrapper.findAll('button').find((b) => b.text() === 'Filter')!
    await filterBtn.trigger('click')
    const list = wrapper.find('.dt-filter-list')
    expect(list.text()).toContain('Value 0000')

    Object.defineProperty(list.element, 'scrollTop', { value: 32 * 200, writable: true })
    await list.trigger('scroll')
    // scrollTop updates are throttled via requestAnimationFrame before the re-render.
    await new Promise((resolve) => requestAnimationFrame(resolve))
    await new Promise((resolve) => requestAnimationFrame(resolve))
    await wrapper.vm.$nextTick()

    const listAfter = wrapper.find('.dt-filter-list')
    expect(listAfter.text()).not.toContain('Value 0000')
    expect(listAfter.text()).toContain('Value 0200')
  })

  it('select-all still excludes every matching value, not just the rendered window', async () => {
    // `name` is a plain scalar column: checked-by-default, so select-all excludes every value.
    const wrapper = mount(DataTable, {
      props: { data: MANY_ROWS, columns: MANY_COLS },
    })
    const filterBtn = wrapper.findAll('button').find((b) => b.text() === 'Filter')!
    await filterBtn.trigger('click')
    await wrapper.find('.dt-filter-search-row > input[type=checkbox]').trigger('change')
    expect(wrapper.text()).toContain('0 / 500 rows')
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

  function checklistValueOrder(wrapper: ReturnType<typeof mount>): string[] {
    return wrapper
      .findAll('.dt-dd-item')
      .map((el) => el.text().match(/^[A-Za-z]+/)?.[0])
      .filter((v): v is string => !!v)
  }

  async function openTagsFilter(wrapper: ReturnType<typeof mount>) {
    const filterBtn = wrapper.findAll('button').find((b) => b.text() === 'Filter')!
    await filterBtn.trigger('click')
  }

  it('sorts checklist values alphabetically ascending by default', async () => {
    const wrapper = mount(DataTable, { props: { data: TAG_ROWS, columns: TAG_COLS } })
    await openTagsFilter(wrapper)
    expect(checklistValueOrder(wrapper)).toEqual(['Action', 'Adventure', 'RPG'])
  })

  it('cycles to alphabetical descending on the first click', async () => {
    const wrapper = mount(DataTable, { props: { data: TAG_ROWS, columns: TAG_COLS } })
    await openTagsFilter(wrapper)
    await wrapper.find('.dt-value-sort-btn').trigger('click')
    expect(checklistValueOrder(wrapper)).toEqual(['RPG', 'Adventure', 'Action'])
  })

  it('cycles to count descending (tie-broken alphabetically) on the second click', async () => {
    const wrapper = mount(DataTable, { props: { data: TAG_ROWS, columns: TAG_COLS } })
    await openTagsFilter(wrapper)
    await wrapper.find('.dt-value-sort-btn').trigger('click')
    await wrapper.find('.dt-value-sort-btn').trigger('click')
    expect(checklistValueOrder(wrapper)).toEqual(['Action', 'Adventure', 'RPG'])
  })

  it('cycles to count ascending (tie-broken alphabetically) on the third click', async () => {
    const wrapper = mount(DataTable, { props: { data: TAG_ROWS, columns: TAG_COLS } })
    await openTagsFilter(wrapper)
    await wrapper.find('.dt-value-sort-btn').trigger('click')
    await wrapper.find('.dt-value-sort-btn').trigger('click')
    await wrapper.find('.dt-value-sort-btn').trigger('click')
    expect(checklistValueOrder(wrapper)).toEqual(['Adventure', 'RPG', 'Action'])
  })

  it('cycles back to alphabetical ascending on the fourth click', async () => {
    const wrapper = mount(DataTable, { props: { data: TAG_ROWS, columns: TAG_COLS } })
    await openTagsFilter(wrapper)
    await wrapper.find('.dt-value-sort-btn').trigger('click')
    await wrapper.find('.dt-value-sort-btn').trigger('click')
    await wrapper.find('.dt-value-sort-btn').trigger('click')
    await wrapper.find('.dt-value-sort-btn').trigger('click')
    expect(checklistValueOrder(wrapper)).toEqual(['Action', 'Adventure', 'RPG'])
  })

  it("starts at a column's defaultValueSort instead of alpha-ascending", async () => {
    const cols: ColumnDef<TagRow>[] = [
      {
        key: 'tags',
        label: 'Tags',
        filterable: true,
        defaultValueSort: { by: 'alpha', dir: 'desc' },
      },
    ]
    const wrapper = mount(DataTable, { props: { data: TAG_ROWS, columns: cols } })
    await openTagsFilter(wrapper)
    expect(checklistValueOrder(wrapper)).toEqual(['RPG', 'Adventure', 'Action'])
    // The cycle still advances through all 4 states from that starting point — alpha-desc's next
    // state is count-desc.
    await wrapper.find('.dt-value-sort-btn').trigger('click')
    expect(checklistValueOrder(wrapper)).toEqual(['Action', 'Adventure', 'RPG'])
  })

  it('toggles the date tree between chronologically ascending and descending', async () => {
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
    function yearOrder(wrapper: ReturnType<typeof mount>): string[] {
      return wrapper
        .findAll('.dt-date-tree-item')
        .map((el) => el.text().match(/\d{4}/)?.[0])
        .filter((v): v is string => !!v)
    }
    const wrapper = mount(DataTable, {
      props: { data: DATE_ROWS, columns: DATE_COLS },
    })
    await openTagsFilter(wrapper)
    expect(yearOrder(wrapper)).toEqual(['2021', '2023'])
    await wrapper.find('.dt-value-sort-btn').trigger('click')
    expect(yearOrder(wrapper)).toEqual(['2023', '2021'])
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

  function treeItem(wrapper: ReturnType<typeof mount>, text: string) {
    return wrapper.findAll('.dt-date-tree-item').find((el) => el.text().includes(text))!
  }

  // Day leaves have no `.dt-date-tree-toggle--branch` span (only year/month branches do), and
  // their rendered text has the hidden facet count glued on with no separator (e.g. day "20"
  // renders as "201"), so a plain substring match on a year like "2024" would also match "20" —
  // filtering to leaf rows first disambiguates cleanly.
  function dayTreeItem(wrapper: ReturnType<typeof mount>, day: string) {
    return wrapper
      .findAll('.dt-date-tree-item')
      .find((el) => !el.find('.dt-date-tree-toggle--branch').exists() && el.text().startsWith(day))!
  }

  it('renders year nodes collapsed by default, with months hidden until expanded', async () => {
    const wrapper = mount(DataTable, {
      props: { data: DATE_ROWS, columns: DATE_COLS },
    })
    const filterBtn = wrapper.findAll('button').find((b) => b.text() === 'Filter')!
    await filterBtn.trigger('click')
    expect(wrapper.text()).toContain('2023')
    expect(wrapper.text()).toContain('2021')
    expect(wrapper.text()).not.toContain('May')
  })

  // Regression guard: the tree used to render with no wrapper at all — no height bound, no
  // overflow — so an expanded tree could bleed past the filter panel onto the page instead of
  // scrolling. It must now sit inside its own bounded, scrollable container.
  it('bounds the date tree in a scrollable, flex-filling container', async () => {
    const wrapper = mount(DataTable, {
      props: { data: DATE_ROWS, columns: DATE_COLS },
    })
    const filterBtn = wrapper.findAll('button').find((b) => b.text() === 'Filter')!
    await filterBtn.trigger('click')
    const wrap = wrapper.find('.dt-date-tree-wrap')
    expect(wrap.exists()).toBe(true)
    expect(wrap.text()).toContain('2023')
  })

  it('expanding a year reveals its months, expanding a month reveals its days', async () => {
    const wrapper = mount(DataTable, {
      props: { data: DATE_ROWS, columns: DATE_COLS },
    })
    const filterBtn = wrapper.findAll('button').find((b) => b.text() === 'Filter')!
    await filterBtn.trigger('click')
    await treeItem(wrapper, '2023').find('.dt-date-tree-toggle--branch').trigger('click')
    expect(wrapper.text()).toContain('May')
    await treeItem(wrapper, 'May').find('.dt-date-tree-toggle--branch').trigger('click')
    expect(treeItem(wrapper, '14').exists()).toBe(true)
    expect(treeItem(wrapper, '20').exists()).toBe(true)
  })

  it('checking a year node selects every date under it and filters rows accordingly', async () => {
    const wrapper = mount(DataTable, {
      props: { data: DATE_ROWS, columns: DATE_COLS },
    })
    const filterBtn = wrapper.findAll('button').find((b) => b.text() === 'Filter')!
    await filterBtn.trigger('click')
    await treeItem(wrapper, '2023').find('input[type="checkbox"]').trigger('click')
    expect(wrapper.text()).toContain('Game A')
    expect(wrapper.text()).toContain('Game B')
    expect(wrapper.text()).not.toContain('Game C')
  })

  it('unchecking an already fully-selected year deselects every date under it', async () => {
    const wrapper = mount(DataTable, {
      props: { data: DATE_ROWS, columns: DATE_COLS },
    })
    const filterBtn = wrapper.findAll('button').find((b) => b.text() === 'Filter')!
    await filterBtn.trigger('click')
    const yearCheckbox = treeItem(wrapper, '2023').find('input[type="checkbox"]')
    await yearCheckbox.trigger('click')
    await yearCheckbox.trigger('click')
    expect(wrapper.text()).toContain('Game C')
  })

  it('is indeterminate on a month node when only some of its days are selected', async () => {
    const wrapper = mount(DataTable, {
      props: { data: DATE_ROWS, columns: DATE_COLS },
    })
    const filterBtn = wrapper.findAll('button').find((b) => b.text() === 'Filter')!
    await filterBtn.trigger('click')
    await treeItem(wrapper, '2023').find('.dt-date-tree-toggle--branch').trigger('click')
    await treeItem(wrapper, 'May').find('.dt-date-tree-toggle--branch').trigger('click')
    await treeItem(wrapper, '14').find('input[type="checkbox"]').trigger('click')
    const monthCheckbox = treeItem(wrapper, 'May').find('input[type="checkbox"]')
      .element as HTMLInputElement
    expect(monthCheckbox.indeterminate).toBe(true)
  })

  it('caps the active-filter chip at 3 values, summarizing the rest as "+N more"', async () => {
    const rows: GameRow[] = [
      { id: 1, name: 'Game A', released: '2023-01-01' },
      { id: 2, name: 'Game B', released: '2023-02-01' },
      { id: 3, name: 'Game C', released: '2023-03-01' },
      { id: 4, name: 'Game D', released: '2023-04-01' },
    ]
    const wrapper = mount(DataTable, { props: { data: rows, columns: DATE_COLS } })
    const filterBtn = wrapper.findAll('button').find((b) => b.text() === 'Filter')!
    await filterBtn.trigger('click')
    await treeItem(wrapper, '2023').find('input[type="checkbox"]').trigger('click')
    expect(wrapper.find('.dt-chip--filter').text()).toContain(
      '2023-01-01, 2023-02-01, 2023-03-01, +1 more',
    )
  })

  it('shift-clicking two day nodes selects the range between them, not other years', async () => {
    const rows: GameRow[] = [
      { id: 1, name: 'Game A', released: '2023-05-14' },
      { id: 2, name: 'Game B', released: '2023-05-20' },
      { id: 3, name: 'Game C', released: '2021-01-02' },
      { id: 4, name: 'Game D', released: '2024-07-01' },
    ]
    const wrapper = mount(DataTable, { props: { data: rows, columns: DATE_COLS } })
    const filterBtn = wrapper.findAll('button').find((b) => b.text() === 'Filter')!
    await filterBtn.trigger('click')
    await treeItem(wrapper, '2023').find('.dt-date-tree-toggle--branch').trigger('click')
    await treeItem(wrapper, 'May').find('.dt-date-tree-toggle--branch').trigger('click')
    await dayTreeItem(wrapper, '14').find('input[type="checkbox"]').trigger('click')
    await dayTreeItem(wrapper, '20')
      .find('input[type="checkbox"]')
      .trigger('click', { shiftKey: true })
    expect(wrapper.text()).toContain('Game A')
    expect(wrapper.text()).toContain('Game B')
    expect(wrapper.text()).not.toContain('Game C')
    expect(wrapper.text()).not.toContain('Game D')
  })

  it('shift-clicking from a year down to a specific day does not pull in a later sibling day', async () => {
    const rows: GameRow[] = [
      { id: 1, name: 'Game A', released: '2023-05-14' },
      { id: 2, name: 'Game B', released: '2023-05-20' },
      { id: 3, name: 'Game C', released: '2021-01-02' },
      { id: 4, name: 'Game D', released: '2024-07-01' },
    ]
    const wrapper = mount(DataTable, { props: { data: rows, columns: DATE_COLS } })
    const filterBtn = wrapper.findAll('button').find((b) => b.text() === 'Filter')!
    await filterBtn.trigger('click')
    await treeItem(wrapper, '2023').find('.dt-date-tree-toggle--branch').trigger('click')
    await treeItem(wrapper, 'May').find('.dt-date-tree-toggle--branch').trigger('click')
    await treeItem(wrapper, '2021').find('input[type="checkbox"]').trigger('click')
    await dayTreeItem(wrapper, '14')
      .find('input[type="checkbox"]')
      .trigger('click', { shiftKey: true })
    // The range is a chronological interval (2021-01-02 through 2023-05-14), not a sweep over
    // rendered rows — so day 20 (chronologically after the target) must stay excluded even
    // though the "2023" year row sits between the anchor and the target.
    expect(wrapper.text()).toContain('Game A')
    expect(wrapper.text()).toContain('Game C')
    expect(wrapper.text()).not.toContain('Game B')
    expect(wrapper.text()).not.toContain('Game D')
  })

  it('renders 2 native date inputs above the tree for a date column', async () => {
    const wrapper = mount(DataTable, {
      props: { data: DATE_ROWS, columns: DATE_COLS },
    })
    const filterBtn = wrapper.findAll('button').find((b) => b.text() === 'Filter')!
    await filterBtn.trigger('click')
    const dateInputs = wrapper.findAll('input[type="date"]')
    expect(dateInputs).toHaveLength(2)
  })

  it("defaults the date inputs to the column's earliest/latest date when no filter is set", async () => {
    const wrapper = mount(DataTable, {
      props: { data: DATE_ROWS, columns: DATE_COLS },
    })
    const filterBtn = wrapper.findAll('button').find((b) => b.text() === 'Filter')!
    await filterBtn.trigger('click')
    const dateInputs = wrapper.findAll('input[type="date"]')
    expect((dateInputs[0].element as HTMLInputElement).value).toBe('2021-01-02') // Game C
    expect((dateInputs[1].element as HTMLInputElement).value).toBe('2023-05-20') // Game B
  })

  it('a date range narrows the tree itself and filters rows, without needing a checkbox ticked', async () => {
    const wrapper = mount(DataTable, {
      props: { data: DATE_ROWS, columns: DATE_COLS },
    })
    const filterBtn = wrapper.findAll('button').find((b) => b.text() === 'Filter')!
    await filterBtn.trigger('click')
    await wrapper.findAll('input[type="date"]')[0].setValue('2022-01-01')
    // The 2021 year (Game C) drops out of the tree entirely — narrowed like a search term, not
    // merely ANDed onto the final result once a checkbox is ticked.
    expect(wrapper.findAll('.dt-date-tree-item').some((el) => el.text().includes('2021'))).toBe(
      false,
    )
    expect(wrapper.text()).toContain('2023')
    expect(wrapper.findAll('tbody tr')).toHaveLength(2) // Game A, Game B
  })

  it("a date range slider has epoch-based bounds matching the column's actual min/max date", async () => {
    const wrapper = mount(DataTable, {
      props: { data: DATE_ROWS, columns: DATE_COLS },
    })
    const filterBtn = wrapper.findAll('button').find((b) => b.text() === 'Filter')!
    await filterBtn.trigger('click')
    const thumbs = wrapper.findAll('.dt-range-slider-thumb')
    expect(thumbs).toHaveLength(2)
    expect(Number((thumbs[0].element as HTMLInputElement).min)).toBe(new Date(2021, 0, 2).getTime())
    expect(Number((thumbs[0].element as HTMLInputElement).max)).toBe(
      new Date(2023, 4, 20).getTime(),
    )
  })

  it('marks the date column with a clear button and an active-bar chip once a range filter is set, with no checkbox ticked', async () => {
    const wrapper = mount(DataTable, {
      props: { data: DATE_ROWS, columns: DATE_COLS },
    })
    const filterBtn = wrapper.findAll('button').find((b) => b.text() === 'Filter')!
    await filterBtn.trigger('click')
    await wrapper.findAll('input[type="date"]')[0].setValue('2022-01-01')
    const releasedRow = wrapper
      .findAll('.dt-filter-col-row')
      .find((el) => el.text().includes('Released'))!
    expect(releasedRow.find('.dt-filter-col-clear').exists()).toBe(true)
    const chip = wrapper.findAll('.dt-chip--filter').find((el) => el.text().includes('Released'))
    expect(chip?.text()).toContain('2022-01-01')
  })

  it("clicking a date range filter's active-bar chip clears it, restoring the full tree and rows", async () => {
    const wrapper = mount(DataTable, {
      props: { data: DATE_ROWS, columns: DATE_COLS },
    })
    const filterBtn = wrapper.findAll('button').find((b) => b.text() === 'Filter')!
    await filterBtn.trigger('click')
    await wrapper.findAll('input[type="date"]')[0].setValue('2022-01-01')
    expect(wrapper.findAll('.dt-date-tree-item').some((el) => el.text().includes('2021'))).toBe(
      false,
    )
    const chip = wrapper.findAll('.dt-chip--filter').find((el) => el.text().includes('Released'))!
    await chip.find('.dt-chip-x').trigger('click')
    expect(wrapper.findAll('.dt-date-tree-item').some((el) => el.text().includes('2021'))).toBe(
      true,
    )
    expect(wrapper.findAll('tbody tr')).toHaveLength(3)
  })
})

describe('DataTable — search clear button', () => {
  it('does not render a clear button when the search query is empty', () => {
    const wrapper = mount(DataTable, { props: { data: ROWS, columns: COLS } })
    expect(wrapper.find('.dt-search-clear').exists()).toBe(false)
  })

  it('renders and wires up a clear button once the search query is non-empty', async () => {
    const wrapper = mount(DataTable, {
      props: { data: ROWS, columns: COLS },
      attachTo: document.body,
    })
    const input = wrapper.find('input.dt-search-input')
    await input.setValue('ali')
    expect((input.element as HTMLInputElement).value).toBe('ali')
    await wrapper.find('.dt-search-clear').trigger('click')
    expect((input.element as HTMLInputElement).value).toBe('')
    expect(wrapper.find('.dt-search-clear').exists()).toBe(false)
    expect(document.activeElement).toBe(input.element)
    wrapper.unmount()
  })
})

describe('DataTable — showSearch', () => {
  it('hides the search box when show-search is false', () => {
    const wrapper = mount(DataTable, {
      props: { data: ROWS, columns: COLS, showSearch: false },
    })
    expect(wrapper.find('input.dt-search-input').exists()).toBe(false)
  })

  it('shows the search box by default', () => {
    const wrapper = mount(DataTable, { props: { data: ROWS, columns: COLS } })
    expect(wrapper.find('input.dt-search-input').exists()).toBe(true)
  })
})

describe('DataTable — range presets', () => {
  it('sets the range from a preset, names the chip after it, and clears on a second click', async () => {
    const cols: ColumnDef<Row>[] = [
      { key: 'name', label: 'Name' },
      { key: 'score', label: 'Score', type: 'number', rangePresets: [{ label: 'top', min: 80 }] },
    ]
    const wrapper = mount(DataTable, { props: { data: ROWS, columns: cols } })
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Filter')!
      .trigger('click')
    await wrapper
      .findAll('.dt-filter-col-item')
      .find((el) => el.text().includes('Score'))!
      .trigger('click')
    const top = () => wrapper.findAll('.dt-range-presets button').find((b) => b.text() === 'top')!
    await top().trigger('click')
    expect(wrapper.findAll('tbody tr')).toHaveLength(1) // Alice (90)
    expect(top().attributes('aria-pressed')).toBe('true')
    expect(wrapper.find('.dt-chip--filter .dt-chip-body').text()).toBe('Score: top')
    await top().trigger('click')
    expect(wrapper.findAll('tbody tr')).toHaveLength(2)
    expect(top().attributes('aria-pressed')).toBe('false')
  })
})

describe('DataTable — checkbox cells as hit areas', () => {
  const ROWS3: Row[] = [...ROWS, { id: 3, name: 'Clara', score: 75 }]
  const cellOf = (wrapper: ReturnType<typeof mount>, label: string) =>
    wrapper.find(`input[aria-label="${label}"]`).element.closest('.dt-check-cell')!
  const lastSelection = (wrapper: ReturnType<typeof mount>) => {
    const events = wrapper.emitted('selectionChange')!
    return events[events.length - 1]
  }
  const click = (el: Element, shiftKey = false) =>
    el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, shiftKey }))

  it("a click anywhere in a row's checkbox cell toggles it; shift-click selects the range", async () => {
    const onRowClick = vi.fn()
    const wrapper = mount(DataTable, {
      props: { data: ROWS3, columns: COLS, selectable: true, onRowClick },
    })
    click(cellOf(wrapper, 'Select row Alice'))
    await wrapper.vm.$nextTick()
    click(cellOf(wrapper, 'Select row Clara'), true)
    await wrapper.vm.$nextTick()
    expect(lastSelection(wrapper)).toEqual([ROWS3])
    expect(onRowClick).not.toHaveBeenCalled()
  })

  it("the select-all checkbox's cell selects all", async () => {
    const wrapper = mount(DataTable, {
      props: { data: ROWS, columns: COLS, selectable: true },
    })
    click(cellOf(wrapper, 'Select all'))
    await wrapper.vm.$nextTick()
    expect(lastSelection(wrapper)).toEqual([ROWS])
  })

  it("a group header's checkbox cell selects the group without collapsing it", async () => {
    const wrapper = mount(DataTable, {
      props: {
        data: ROWS,
        columns: COLS.map((c) => ({ ...c, groupable: true })),
        selectable: true,
        defaultGroupsCollapsed: false,
        initialViewState: { groupBy: ['name'] },
      },
    })
    const cell = cellOf(wrapper, 'Select group Alice')
    click(cell)
    await wrapper.vm.$nextTick()
    expect(lastSelection(wrapper)).toEqual([[ROWS[0]]])
    expect(
      cell.closest('tr')!.querySelector('.dt-group-toggle')!.getAttribute('aria-expanded'),
    ).toBe('true')
  })
})

describe('DataTable — currentRow', () => {
  it('marks the current row with aria-current and dt-tr--current, following the prop', async () => {
    const wrapper = mount(DataTable, {
      props: { data: ROWS, columns: COLS, currentRow: ROWS[1] },
    })
    const marked = () => wrapper.findAll('tbody tr[aria-current="true"]')
    expect(marked()).toHaveLength(1)
    expect(marked()[0].text()).toContain(ROWS[1].name)
    expect(marked()[0].classes()).toContain('dt-tr--current')
    await wrapper.setProps({ currentRow: null })
    expect(marked()).toHaveLength(0)
    expect(wrapper.find('.dt-tr--current').exists()).toBe(false)
  })

  it('adds rowClass after the built-in row classes, following the prop', async () => {
    const wrapper = mount(DataTable, {
      props: {
        data: ROWS,
        columns: COLS,
        currentRow: ROWS[1],
        rowClass: (r: Row) => (r.name === 'Bob' ? 'is-expired dimmed' : undefined),
      },
    })
    const rows = wrapper.findAll('tbody tr.dt-tr')
    expect(rows.map((tr) => tr.classes())).toEqual([
      ['dt-tr'],
      ['dt-tr', 'dt-tr--odd', 'dt-tr--current', 'is-expired', 'dimmed'],
    ])
    await wrapper.setProps({ rowClass: () => undefined })
    expect(wrapper.find('.is-expired').exists()).toBe(false)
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
    const wrapper = mount(DataTable, {
      props: { data: ROWS, columns: BARE, showSearch: false },
    })
    expect(wrapper.find('.dt-toolbar').exists()).toBe(false)
    expect(wrapper.find('.dt-active-bar').exists()).toBe(true)
  })

  it('renders it for the toolbar-end slot, not for an initial view alone, without a lone divider', () => {
    const withEnd = mount(DataTable, {
      props: { data: ROWS, columns: BARE, showSearch: false },
      slots: { 'toolbar-end': '<button class="share">Share</button>' },
    })
    expect(withEnd.find('.dt-toolbar-end').exists()).toBe(true)
    expect(withEnd.find('.dt-toolbar-divider').exists()).toBe(false)
    // An initial view is what "Clear all" returns to: nothing to clear yet
    const initial = mount(DataTable, {
      props: {
        data: ROWS,
        columns: BARE,
        showSearch: false,
        initialViewState: { searchQuery: 'a' },
      },
    })
    expect(initial.find('.dt-toolbar').exists()).toBe(false)
  })

  it('draws the divider only with controls on both sides', () => {
    const wrapper = mount(DataTable, {
      props: { data: ROWS, columns: SORT_ONLY, showSearch: false },
    })
    expect(wrapper.find('.dt-toolbar').exists()).toBe(true)
    expect(wrapper.find('.dt-toolbar-divider').exists()).toBe(false)
  })
})

describe('DataTable — toolbar-end slot', () => {
  it('renders the slot as the last child of the toolbar actions row', () => {
    const wrapper = mount(DataTable, {
      props: { data: ROWS, columns: COLS },
      slots: { 'toolbar-end': '<button class="share">Share</button>' },
    })
    const end = wrapper.find('.dt-toolbar-actions > .dt-toolbar-end:last-child')
    expect(end.find('.share').exists()).toBe(true)
  })

  it('renders no toolbar-end wrapper when the slot is absent', () => {
    const wrapper = mount(DataTable, { props: { data: ROWS, columns: COLS } })
    expect(wrapper.find('.dt-toolbar-end').exists()).toBe(false)
  })

  it('moves the slot before the search box on a phone, so it ends the first line', async () => {
    const restore = stubMatchMedia(true)
    try {
      const wrapper = mount(DataTable, {
        props: { data: ROWS, columns: COLS },
        slots: { 'toolbar-end': '<button class="share">Share</button>' },
      })
      await wrapper.vm.$nextTick()
      const end = wrapper.find('.dt-toolbar-end').element
      const search = wrapper.find('.dt-search-wrap').element
      expect(end.compareDocumentPosition(search) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      expect(wrapper.find('.dt-toolbar-divider').exists()).toBe(false)
    } finally {
      restore()
    }
  })
})

describe('DataTable — sort dropdown', () => {
  const SORT_COLS: ColumnDef<Row>[] = [
    { key: 'name', label: 'Name' },
    { key: 'score', label: 'Score', type: 'number' },
  ]

  it('excludes a sortable: false column from the addable list', async () => {
    const cols: ColumnDef<Row>[] = [
      { key: 'name', label: 'Name', sortable: false },
      { key: 'score', label: 'Score', type: 'number' },
    ]
    const wrapper = mount(DataTable, { props: { data: ROWS, columns: cols } })
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Sort')!
      .trigger('click')
    expect(wrapper.findAll('.dt-dd-item--click').some((el) => el.text() === 'Name')).toBe(false)
    expect(wrapper.findAll('.dt-dd-item--click').some((el) => el.text() === 'Score')).toBe(true)
  })

  it('lists a not-yet-sorted column under the add section as a real button', async () => {
    const wrapper = mount(DataTable, { props: { data: ROWS, columns: SORT_COLS } })
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Sort')!
      .trigger('click')
    const scoreItem = wrapper.findAll('.dt-dd-item--click').find((el) => el.text() === 'Score')!
    expect(scoreItem.element.tagName).toBe('BUTTON')
  })

  it('clicking an add-list column adds it ascending, and clicking the active row toggles direction', async () => {
    const wrapper = mount(DataTable, { props: { data: ROWS, columns: SORT_COLS } })
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Sort')!
      .trigger('click')
    await wrapper
      .findAll('.dt-dd-item--click')
      .find((el) => el.text() === 'Score')!
      .trigger('click')
    let names = wrapper.findAll('tbody tr td:first-child').map((td) => td.text())
    expect(names).toEqual(['Bob', 'Alice']) // 60, 90 — ascending

    await wrapper.find('.dt-dd-item--sortrow').trigger('click')
    names = wrapper.findAll('tbody tr td:first-child').map((td) => td.text())
    expect(names).toEqual(['Alice', 'Bob']) // 90, 60 — descending
  })

  it('the × button removes the sort and moves the column back to the add section', async () => {
    const wrapper = mount(DataTable, { props: { data: ROWS, columns: SORT_COLS } })
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Sort')!
      .trigger('click')
    await wrapper
      .findAll('.dt-dd-item--click')
      .find((el) => el.text() === 'Score')!
      .trigger('click')
    await wrapper.find('.dt-dd-item--sortrow .dt-item-remove').trigger('click')
    expect(wrapper.find('.dt-dd-item--sortrow').exists()).toBe(false)
    const names = wrapper.findAll('tbody tr td:first-child').map((td) => td.text())
    expect(names).toEqual(['Alice', 'Bob']) // original order, no longer sorted
  })

  it('an active row has a drag-handle icon and a labeled remove button', async () => {
    const wrapper = mount(DataTable, { props: { data: ROWS, columns: SORT_COLS } })
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Sort')!
      .trigger('click')
    await wrapper
      .findAll('.dt-dd-item--click')
      .find((el) => el.text() === 'Score')!
      .trigger('click')
    const row = wrapper.find('.dt-dd-item--sortrow')
    expect(row.find('.dt-dd-drag-handle').exists()).toBe(true)
    const removeBtn = row.find('.dt-item-remove')
    expect(removeBtn.attributes('title')).toBe('Remove sort: Score')
    expect(removeBtn.attributes('aria-label')).toBe('Remove sort: Score')
  })

  it('names what each toolbar clear button clears in a modifier class, for locale-proof styling', () => {
    const wrapper = mount(DataTable, {
      props: {
        data: ROWS,
        columns: COLS.map((c) => ({ ...c, groupable: true })),
        initialViewState: {
          groupBy: ['name'],
          sorts: [{ key: 'score', dir: 'asc' }],
          filters: { name: ['Alice'] },
        },
      },
    })
    const classes = wrapper.findAll('.dt-btn-clear').map((b) => b.classes()[1])
    expect(classes).toEqual([
      'dt-btn-clear--groups',
      'dt-btn-clear--sorts',
      'dt-btn-clear--filters',
    ])
  })

  it('the Sort toolbar button has no clear-sorts button until a sort is active', async () => {
    const wrapper = mount(DataTable, { props: { data: ROWS, columns: SORT_COLS } })
    expect(wrapper.find('[title="Clear sorts"]').exists()).toBe(false)
  })

  it('the toolbar clear-sorts button clears all sorts without opening the dropdown', async () => {
    const wrapper = mount(DataTable, { props: { data: ROWS, columns: SORT_COLS } })
    const sortToggle = () => wrapper.findAll('button').find((b) => b.text().startsWith('Sort'))!
    await sortToggle().trigger('click')
    await wrapper
      .findAll('.dt-dd-item--click')
      .find((el) => el.text() === 'Score')!
      .trigger('click')
    await sortToggle().trigger('click') // close it

    await wrapper.find('[title="Clear sorts"]').trigger('click')
    expect(wrapper.find('.dt-dd-item--sortrow').exists()).toBe(false)
    expect(wrapper.find('.dt-dd').exists()).toBe(false) // still closed, not reopened
    const names = wrapper.findAll('tbody tr td:first-child').map((td) => td.text())
    expect(names).toEqual(['Alice', 'Bob']) // original order, no longer sorted
  })

  it('dragging an active sort row onto another reorders priority', async () => {
    const wrapper = mount(DataTable, { props: { data: ROWS, columns: SORT_COLS } })
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Sort')!
      .trigger('click')
    await wrapper
      .findAll('.dt-dd-item--click')
      .find((el) => el.text() === 'Name')!
      .trigger('click')
    await wrapper
      .findAll('.dt-dd-item--click')
      .find((el) => el.text() === 'Score')!
      .trigger('click')

    const rows = wrapper.findAll('.dt-dd-item--sortrow')
    await rows[1].trigger('dragstart')
    await rows[0].trigger('dragover')
    await rows[0].trigger('drop')
    const after = wrapper.findAll('.dt-dd-item--sortrow')
    expect(after[0].text()).toContain('Score')
    expect(after[1].text()).toContain('Name')
  })

  it('dropping past the last active sort row moves the dragged row to the end', async () => {
    const cols: ColumnDef<Row>[] = [...SORT_COLS, { key: 'id', label: 'Id', type: 'number' }]
    const wrapper = mount(DataTable, { props: { data: ROWS, columns: cols } })
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Sort')!
      .trigger('click')
    await wrapper
      .findAll('.dt-dd-item--click')
      .find((el) => el.text() === 'Name')!
      .trigger('click')
    await wrapper
      .findAll('.dt-dd-item--click')
      .find((el) => el.text() === 'Score')!
      .trigger('click')
    await wrapper
      .findAll('.dt-dd-item--click')
      .find((el) => el.text() === 'Id')!
      .trigger('click')

    const rows = wrapper.findAll('.dt-dd-item--sortrow')
    // jsdom has no layout engine — getBoundingClientRect() returns all zeros unless stubbed.
    rows[2].element.getBoundingClientRect = () => ({ top: 20, bottom: 40, height: 20 }) as DOMRect
    const panel = wrapper.find('.dt-dd')

    await rows[0].trigger('dragstart')
    // Pointer is well below the last active row (id), over dead space (blank space in the
    // dropdown panel below the last row) that carries no active-row identity of its own — this
    // used to silently reject the drop entirely.
    await panel.trigger('dragover', { clientY: 100 })
    await panel.trigger('drop', { clientY: 100 })

    const after = wrapper.findAll('.dt-dd-item--sortrow')
    expect(after.map((r) => r.text())).toEqual([
      expect.stringContaining('Score'),
      expect.stringContaining('Id'),
      expect.stringContaining('Name'),
    ])
  })

  it('dropping on the bottom half of the last active sort row moves the dragged row after it', async () => {
    const wrapper = mount(DataTable, { props: { data: ROWS, columns: SORT_COLS } })
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Sort')!
      .trigger('click')
    await wrapper
      .findAll('.dt-dd-item--click')
      .find((el) => el.text() === 'Name')!
      .trigger('click')
    await wrapper
      .findAll('.dt-dd-item--click')
      .find((el) => el.text() === 'Score')!
      .trigger('click')

    const rows = wrapper.findAll('.dt-dd-item--sortrow')
    rows[1].element.getBoundingClientRect = () => ({ top: 20, bottom: 40, height: 20 }) as DOMRect

    await rows[0].trigger('dragstart')
    // clientY 35 falls in scoreRow's bottom half (30–40) — should insert name *after* score,
    // not before it (which "insert before" alone could never express for the last row).
    await rows[1].trigger('dragover', { clientY: 35 })
    await rows[1].trigger('drop', { clientY: 35 })

    const after = wrapper.findAll('.dt-dd-item--sortrow')
    expect(after[0].text()).toContain('Score')
    expect(after[1].text()).toContain('Name')
  })

  it('Alt+ArrowUp on a focused active sort row reorders priority', async () => {
    const wrapper = mount(DataTable, { props: { data: ROWS, columns: SORT_COLS } })
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Sort')!
      .trigger('click')
    await wrapper
      .findAll('.dt-dd-item--click')
      .find((el) => el.text() === 'Name')!
      .trigger('click')
    await wrapper
      .findAll('.dt-dd-item--click')
      .find((el) => el.text() === 'Score')!
      .trigger('click')

    const rows = wrapper.findAll('.dt-dd-item--sortrow')
    await rows[1].trigger('keydown', { key: 'ArrowUp', altKey: true })
    const after = wrapper.findAll('.dt-dd-item--sortrow')
    expect(after[0].text()).toContain('Score')
    expect(after[1].text()).toContain('Name')
  })
  it("Alt+ArrowUp on the first active sort row isn't default-prevented (no neighbor)", async () => {
    const wrapper = mount(DataTable, { props: { data: ROWS, columns: SORT_COLS } })
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Sort')!
      .trigger('click')
    await wrapper
      .findAll('.dt-dd-item--click')
      .find((el) => el.text() === 'Name')!
      .trigger('click')
    await wrapper
      .findAll('.dt-dd-item--click')
      .find((el) => el.text() === 'Score')!
      .trigger('click')

    const event = new KeyboardEvent('keydown', { key: 'ArrowUp', altKey: true, cancelable: true })
    wrapper.findAll('.dt-dd-item--sortrow')[0].element.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(false)
  })
})

function headerOf(wrapper: ReturnType<typeof mount>, label: string) {
  return wrapper.findAll('th').find((th) => th.text().includes(label))!
}

describe('DataTable — header click sort', () => {
  const SORT_COLS: ColumnDef<Row>[] = [
    { key: 'name', label: 'Name' },
    { key: 'score', label: 'Score', type: 'number' },
  ]

  it('clicking a header sorts ascending, clicking again reverses to descending', async () => {
    const wrapper = mount(DataTable, { props: { data: ROWS, columns: SORT_COLS } })
    await headerOf(wrapper, 'Score').trigger('click')
    let names = wrapper.findAll('tbody tr td:first-child').map((td) => td.text())
    expect(names).toEqual(['Bob', 'Alice']) // 60, 90 — ascending

    await headerOf(wrapper, 'Score').trigger('click')
    names = wrapper.findAll('tbody tr td:first-child').map((td) => td.text())
    expect(names).toEqual(['Alice', 'Bob']) // 90, 60 — descending
  })

  it('clicking a third time clears the sort', async () => {
    const wrapper = mount(DataTable, { props: { data: ROWS, columns: SORT_COLS } })
    await headerOf(wrapper, 'Score').trigger('click')
    await headerOf(wrapper, 'Score').trigger('click')
    await headerOf(wrapper, 'Score').trigger('click')
    const names = wrapper.findAll('tbody tr td:first-child').map((td) => td.text())
    expect(names).toEqual(['Alice', 'Bob']) // original order, no longer sorted
  })

  it('plain-clicking a different header replaces the sort instead of appending to it', async () => {
    const wrapper = mount(DataTable, { props: { data: ROWS, columns: SORT_COLS } })
    await headerOf(wrapper, 'Name').trigger('click')
    await headerOf(wrapper, 'Score').trigger('click')
    // Only Score's arrow shows — Name is no longer sorted.
    expect(headerOf(wrapper, 'Name').text()).not.toMatch(/[↑↓]/)
    const names = wrapper.findAll('tbody tr td:first-child').map((td) => td.text())
    expect(names).toEqual(['Bob', 'Alice']) // sorted by score alone, ascending
  })

  it('shift-clicking a header appends it to the existing sort instead of replacing it', async () => {
    const wrapper = mount(DataTable, { props: { data: ROWS, columns: SORT_COLS } })
    await headerOf(wrapper, 'Name').trigger('click')
    await headerOf(wrapper, 'Score').trigger('click', { shiftKey: true })
    expect(headerOf(wrapper, 'Name').text()).toMatch(/[↑↓]/)
    expect(headerOf(wrapper, 'Score').text()).toMatch(/[↑↓]/)
    const names = wrapper.findAll('tbody tr td:first-child').map((td) => td.text())
    expect(names).toEqual(['Alice', 'Bob']) // sorted by name asc (score is only a tiebreaker)
  })

  it('shift-clicking an already-sorted column flips its direction in place, without removing it', async () => {
    const wrapper = mount(DataTable, { props: { data: ROWS, columns: SORT_COLS } })
    await headerOf(wrapper, 'Name').trigger('click')
    await headerOf(wrapper, 'Score').trigger('click', { shiftKey: true })
    await headerOf(wrapper, 'Score').trigger('click', { shiftKey: true })
    expect(headerOf(wrapper, 'Score').text()).toContain('2↓')
    // A third shift-click flips it back to asc rather than removing it from the stack.
    await headerOf(wrapper, 'Score').trigger('click', { shiftKey: true })
    expect(headerOf(wrapper, 'Score').text()).toContain('2↑')
  })

  it('sortable: false makes a header click/shift-click a no-op', async () => {
    const cols: ColumnDef<Row>[] = [
      { key: 'name', label: 'Name', sortable: false },
      { key: 'score', label: 'Score', type: 'number' },
    ]
    const wrapper = mount(DataTable, { props: { data: ROWS, columns: cols } })
    await headerOf(wrapper, 'Name').trigger('click')
    await headerOf(wrapper, 'Name').trigger('click', { shiftKey: true })
    expect(headerOf(wrapper, 'Name').text()).not.toMatch(/[↑↓]/)
    const names = wrapper.findAll('tbody tr td:first-child').map((td) => td.text())
    expect(names).toEqual(['Alice', 'Bob']) // unchanged, original order
  })

  it('hides the Sort toolbar button entirely when every column is sortable: false', () => {
    const cols: ColumnDef<Row>[] = [
      { key: 'name', label: 'Name', sortable: false },
      { key: 'score', label: 'Score', type: 'number', sortable: false },
    ]
    const wrapper = mount(DataTable, { props: { data: ROWS, columns: cols } })
    expect(wrapper.findAll('button').find((b) => b.text() === 'Sort')).toBeUndefined()
  })

  it('hides the Columns toolbar button when showColumns is false', () => {
    const wrapper = mount(DataTable, {
      props: { data: ROWS, columns: COLS, showColumns: false },
    })
    expect(wrapper.findAll('button').find((b) => b.text() === 'Columns')).toBeUndefined()
  })

  it('hides the Columns toolbar button entirely when there are fewer than 2 columns', () => {
    const oneCol: ColumnDef<Row>[] = [{ key: 'name', label: 'Name' }]
    const wrapper = mount(DataTable, { props: { data: ROWS, columns: oneCol } })
    expect(wrapper.findAll('button').find((b) => b.text() === 'Columns')).toBeUndefined()
  })

  it('a single sorted column shows only the direction arrow, no index number', async () => {
    const wrapper = mount(DataTable, { props: { data: ROWS, columns: SORT_COLS } })
    await headerOf(wrapper, 'Score').trigger('click')
    expect(headerOf(wrapper, 'Score').text()).toContain('↑')
    expect(headerOf(wrapper, 'Score').text()).not.toMatch(/\d/)
  })

  it('shows an index number on each header once more than one column is sorted', async () => {
    const wrapper = mount(DataTable, { props: { data: ROWS, columns: SORT_COLS } })
    await headerOf(wrapper, 'Name').trigger('click')
    await headerOf(wrapper, 'Score').trigger('click', { shiftKey: true })
    expect(headerOf(wrapper, 'Name').text()).toContain('1↑')
    expect(headerOf(wrapper, 'Score').text()).toContain('2↑')
  })

  it('a sort on a grouped-out column is not numbered and does not shift visible headers’ numbers', async () => {
    interface DeptRow extends Row {
      dept: string
    }
    const cols: ColumnDef<DeptRow>[] = [
      { key: 'name', label: 'Name' },
      { key: 'score', label: 'Score', type: 'number' },
      { key: 'dept', label: 'Dept', groupable: true },
    ]
    const rows: DeptRow[] = ROWS.map((r) => ({ ...r, dept: r.name === 'Alice' ? 'Eng' : 'HR' }))
    const wrapper = mount(DataTable, { props: { data: rows, columns: cols } })
    // Sort by dept while it still has a header, then group by it — its sort entry (used to order
    // the groups) stays in `sorts`, but dept no longer has a header to show a number on.
    await headerOf(wrapper, 'Dept').trigger('click')
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Group')!
      .trigger('click')
    await wrapper
      .findAll('.dt-dd-item--click')
      .find((el) => el.text() === 'Dept')!
      .trigger('click')
    await headerOf(wrapper, 'Score').trigger('click', { shiftKey: true })
    // Only Score has a visible header, so no number — not "2", which would imply a missing "1".
    expect(headerOf(wrapper, 'Score').text()).toContain('↑')
    expect(headerOf(wrapper, 'Score').text()).not.toMatch(/\d/)
    expect(wrapper.findAll('th').some((th) => th.text().includes('Dept'))).toBe(false) // header removed by grouping
  })
})

describe('DataTable — group dropdown', () => {
  const GROUP_COLS: ColumnDef<Row>[] = [
    { key: 'name', label: 'Name', groupable: true },
    { key: 'score', label: 'Score', type: 'number', groupable: true },
    { key: 'note', label: 'Note', value: () => '', groupable: false },
  ]

  it('offers every column unless it sets groupable: false', async () => {
    const columns: ColumnDef<Row>[] = [
      { key: 'name', label: 'Name' },
      { key: 'score', label: 'Score', type: 'number', groupable: false },
    ]
    const wrapper = mount(DataTable, { props: { data: ROWS, columns } })
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Group')!
      .trigger('click')
    const items = wrapper.findAll('.dt-dd-item--click').map((el) => el.text())
    expect(items).toContain('Name')
    expect(items).not.toContain('Score')
  })

  it('offers no grouping that would leave no column shown', () => {
    const columns: ColumnDef<Row>[] = [{ key: 'name', label: 'Name' }]
    const wrapper = mount(DataTable, { props: { data: ROWS, columns } })
    expect(wrapper.findAll('button').some((b) => b.text() === 'Group')).toBe(false)
  })

  it('lists a not-yet-grouped column under the add section as a real button', async () => {
    const wrapper = mount(DataTable, { props: { data: ROWS, columns: GROUP_COLS } })
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Group')!
      .trigger('click')
    const scoreItem = wrapper.findAll('.dt-dd-item--click').find((el) => el.text() === 'Score')!
    expect(scoreItem.element.tagName).toBe('BUTTON')
  })

  it('the × button removes the group and moves the column back to the add section', async () => {
    const wrapper = mount(DataTable, { props: { data: ROWS, columns: GROUP_COLS } })
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Group')!
      .trigger('click')
    await wrapper
      .findAll('.dt-dd-item--click')
      .find((el) => el.text() === 'Score')!
      .trigger('click')
    expect(wrapper.find('.dt-dd-item--grouprow').exists()).toBe(true)
    await wrapper.find('.dt-dd-item--grouprow .dt-item-remove').trigger('click')
    expect(wrapper.find('.dt-dd-item--grouprow').exists()).toBe(false)
  })

  it('the Group toolbar button has no clear-groups button until a group is active', async () => {
    const wrapper = mount(DataTable, { props: { data: ROWS, columns: GROUP_COLS } })
    expect(wrapper.find('[title="Clear groups"]').exists()).toBe(false)
  })

  it('the toolbar clear-groups button clears all groups without opening the dropdown', async () => {
    const wrapper = mount(DataTable, { props: { data: ROWS, columns: GROUP_COLS } })
    const groupToggle = () => wrapper.findAll('button').find((b) => b.text().startsWith('Group'))!
    await groupToggle().trigger('click')
    await wrapper
      .findAll('.dt-dd-item--click')
      .find((el) => el.text() === 'Score')!
      .trigger('click')
    await groupToggle().trigger('click') // close it

    await wrapper.find('[title="Clear groups"]').trigger('click')
    expect(wrapper.find('.dt-dd-item--grouprow').exists()).toBe(false)
    expect(wrapper.find('.dt-dd').exists()).toBe(false) // still closed, not reopened
  })

  it('dragging an active group row onto another reorders priority', async () => {
    const wrapper = mount(DataTable, { props: { data: ROWS, columns: GROUP_COLS } })
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Group')!
      .trigger('click')
    await wrapper
      .findAll('.dt-dd-item--click')
      .find((el) => el.text() === 'Name')!
      .trigger('click')
    await wrapper
      .findAll('.dt-dd-item--click')
      .find((el) => el.text() === 'Score')!
      .trigger('click')

    const rows = wrapper.findAll('.dt-dd-item--grouprow')
    await rows[1].trigger('dragstart')
    await rows[0].trigger('dragover')
    await rows[0].trigger('drop')
    const after = wrapper.findAll('.dt-dd-item--grouprow')
    expect(after[0].text()).toContain('Score')
    expect(after[1].text()).toContain('Name')
  })

  it('dropping past the last active group row moves the dragged row to the end', async () => {
    const cols: ColumnDef<Row>[] = [
      ...GROUP_COLS,
      { key: 'id', label: 'Id', type: 'number', groupable: true },
    ]
    const wrapper = mount(DataTable, { props: { data: ROWS, columns: cols } })
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Group')!
      .trigger('click')
    await wrapper
      .findAll('.dt-dd-item--click')
      .find((el) => el.text() === 'Name')!
      .trigger('click')
    await wrapper
      .findAll('.dt-dd-item--click')
      .find((el) => el.text() === 'Score')!
      .trigger('click')
    await wrapper
      .findAll('.dt-dd-item--click')
      .find((el) => el.text() === 'Id')!
      .trigger('click')

    const rows = wrapper.findAll('.dt-dd-item--grouprow')
    // jsdom has no layout engine — getBoundingClientRect() returns all zeros unless stubbed.
    rows[2].element.getBoundingClientRect = () => ({ top: 20, bottom: 40, height: 20 }) as DOMRect
    const panel = wrapper.find('.dt-dd')

    await rows[0].trigger('dragstart')
    // Pointer is well below the last active row (id), over dead space (blank space in the
    // dropdown panel below the last row) that carries no active-row identity of its own — this
    // used to silently reject the drop entirely.
    await panel.trigger('dragover', { clientY: 100 })
    await panel.trigger('drop', { clientY: 100 })

    const after = wrapper.findAll('.dt-dd-item--grouprow')
    expect(after.map((r) => r.text())).toEqual([
      expect.stringContaining('Score'),
      expect.stringContaining('Id'),
      expect.stringContaining('Name'),
    ])
  })

  it('dropping on the bottom half of the last active group row moves the dragged row after it', async () => {
    const cols: ColumnDef<Row>[] = [
      ...GROUP_COLS,
      { key: 'id', label: 'Id', type: 'number', groupable: true },
    ]
    const wrapper = mount(DataTable, { props: { data: ROWS, columns: cols } })
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Group')!
      .trigger('click')
    await wrapper
      .findAll('.dt-dd-item--click')
      .find((el) => el.text() === 'Name')!
      .trigger('click')
    await wrapper
      .findAll('.dt-dd-item--click')
      .find((el) => el.text() === 'Score')!
      .trigger('click')
    await wrapper
      .findAll('.dt-dd-item--click')
      .find((el) => el.text() === 'Id')!
      .trigger('click')

    const rows = wrapper.findAll('.dt-dd-item--grouprow')
    rows[2].element.getBoundingClientRect = () => ({ top: 20, bottom: 40, height: 20 }) as DOMRect

    await rows[0].trigger('dragstart')
    // clientY 35 falls in idRow's bottom half (30–40) — should insert name *after* id,
    // not before it (which "insert before" alone could never express for the last row).
    await rows[2].trigger('dragover', { clientY: 35 })
    await rows[2].trigger('drop', { clientY: 35 })

    const after = wrapper.findAll('.dt-dd-item--grouprow')
    expect(after.map((r) => r.text())).toEqual([
      expect.stringContaining('Score'),
      expect.stringContaining('Id'),
      expect.stringContaining('Name'),
    ])
  })
})

describe('DataTable — columns dropdown', () => {
  it('column rows are draggable and reorder headers on drop, with no ▲▼ buttons', async () => {
    const wrapper = mount(DataTable, { props: { data: ROWS, columns: COLS } })
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Columns')!
      .trigger('click')
    const rows = wrapper.findAll('.dt-dd-item--colrow')
    expect(rows).toHaveLength(COLS.length)
    expect(wrapper.findAll('button').some((b) => b.text() === '▲')).toBe(false)

    await rows[1].trigger('dragstart')
    await rows[0].trigger('dragover')
    await rows[0].trigger('drop')
    const headers = wrapper.findAll('th').map((th) => th.text())
    expect(headers[0]).toContain('Score')
    expect(headers[1]).toContain('Name')
  })

  it('Alt+ArrowUp on a focused visible-column row reorders headers, its × still hides the column', async () => {
    const wrapper = mount(DataTable, { props: { data: ROWS, columns: COLS } })
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Columns')!
      .trigger('click')
    const rows = wrapper.findAll('.dt-dd-item--colrow')
    await rows[1].trigger('keydown', { key: 'ArrowUp', altKey: true })
    let headers = wrapper.findAll('th').map((th) => th.text())
    expect(headers[0]).toContain('Score')

    await wrapper.findAll('.dt-dd-item--colrow')[0].find('.dt-item-remove').trigger('click')
    headers = wrapper.findAll('th').map((th) => th.text())
    expect(headers.some((h) => h.includes('Score'))).toBe(false)
  })

  it('dropping past the last column row moves the dragged row to the end', async () => {
    const cols: ColumnDef<Row>[] = [...COLS, { key: 'id', label: 'Id', type: 'number' }]
    const wrapper = mount(DataTable, { props: { data: ROWS, columns: cols } })
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Columns')!
      .trigger('click')
    const rows = wrapper.findAll('.dt-dd-item--colrow')
    // jsdom has no layout engine — getBoundingClientRect() returns all zeros unless stubbed.
    rows[2].element.getBoundingClientRect = () => ({ top: 20, bottom: 40, height: 20 }) as DOMRect
    const panel = wrapper.find('.dt-dd')

    await rows[0].trigger('dragstart')
    await panel.trigger('dragover', { clientY: 100 })
    await panel.trigger('drop', { clientY: 100 })

    const headers = wrapper.findAll('th').map((th) => th.text())
    expect(headers[0]).toContain('Score')
    expect(headers[1]).toContain('Id')
    expect(headers[2]).toContain('Name')
  })

  it('dropping on the bottom half of the last column row moves the dragged row after it', async () => {
    const cols: ColumnDef<Row>[] = [...COLS, { key: 'id', label: 'Id', type: 'number' }]
    const wrapper = mount(DataTable, { props: { data: ROWS, columns: cols } })
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Columns')!
      .trigger('click')
    const rows = wrapper.findAll('.dt-dd-item--colrow')
    rows[2].element.getBoundingClientRect = () => ({ top: 20, bottom: 40, height: 20 }) as DOMRect

    await rows[0].trigger('dragstart')
    // clientY 35 falls in idRow's bottom half (30–40) — should insert name *after* id,
    // not before it (which "insert before" alone could never express for the last row).
    await rows[2].trigger('dragover', { clientY: 35 })
    await rows[2].trigger('drop', { clientY: 35 })

    const headers = wrapper.findAll('th').map((th) => th.text())
    expect(headers[0]).toContain('Score')
    expect(headers[1]).toContain('Id')
    expect(headers[2]).toContain('Name')
  })
})

describe('DataTable — filter column selector keyboard access', () => {
  const FILTER_COLS: ColumnDef<Row>[] = [
    { key: 'name', label: 'Name', filterable: true },
    { key: 'score', label: 'Score', type: 'number', filterable: true },
  ]

  it('renders each column selector as a real, focusable <button>', async () => {
    const wrapper = mount(DataTable, { props: { data: ROWS, columns: FILTER_COLS } })
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Filter')!
      .trigger('click')
    const nameItem = wrapper
      .findAll('.dt-filter-col-item')
      .find((el) => el.text().includes('Name'))!
    expect(nameItem.element.tagName).toBe('BUTTON')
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

  function filterColLabels(wrapper: ReturnType<typeof mount>): string[] {
    return wrapper
      .findAll('.dt-filter-col-row')
      .map((row) => row.find('.dt-filter-col-item').text())
  }

  function rowFor(wrapper: ReturnType<typeof mount>, label: string) {
    return wrapper.findAll('.dt-filter-col-row').find((row) => row.text().includes(label))!
  }

  async function openFilter(wrapper: ReturnType<typeof mount>) {
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Filter')!
      .trigger('click')
  }

  it('is plain alphabetical order with nothing active', async () => {
    const wrapper = mount(DataTable, {
      props: { data: ORDER_ROWS, columns: ORDER_COLS },
    })
    await openFilter(wrapper)
    expect(filterColLabels(wrapper)).toEqual(['Dept', 'Joined', 'Name', 'Score'])
  })

  it('does not reorder mid-session when a filter is toggled while the panel stays open', async () => {
    const wrapper = mount(DataTable, {
      props: { data: ORDER_ROWS, columns: ORDER_COLS },
    })
    await openFilter(wrapper)
    await rowFor(wrapper, 'Score').find('.dt-filter-col-item').trigger('click')
    await wrapper.find('input[type="number"][aria-label$=" Min"]').setValue('80')
    expect(filterColLabels(wrapper)).toEqual(['Dept', 'Joined', 'Name', 'Score'])
  })

  it('moves active-filter columns to the top on the next open', async () => {
    const wrapper = mount(DataTable, {
      props: { data: ORDER_ROWS, columns: ORDER_COLS },
    })
    await openFilter(wrapper)
    await rowFor(wrapper, 'Score').find('.dt-filter-col-item').trigger('click')
    await wrapper.find('input[type="number"][aria-label$=" Min"]').setValue('80')
    await openFilter(wrapper) // close
    await openFilter(wrapper) // reopen — snapshot re-taken
    expect(filterColLabels(wrapper)).toEqual(['Score', 'Dept', 'Joined', 'Name'])
  })

  it('shows a clear button only for a column with an active filter', async () => {
    const wrapper = mount(DataTable, {
      props: { data: ORDER_ROWS, columns: ORDER_COLS },
    })
    await openFilter(wrapper)
    expect(rowFor(wrapper, 'Score').find('.dt-filter-col-clear').exists()).toBe(false)
    await rowFor(wrapper, 'Score').find('.dt-filter-col-item').trigger('click')
    await wrapper.find('input[type="number"][aria-label$=" Min"]').setValue('80')
    expect(rowFor(wrapper, 'Score').find('.dt-filter-col-clear').exists()).toBe(true)
  })

  it('clear button removes the filter without opening that column', async () => {
    const wrapper = mount(DataTable, {
      props: { data: ORDER_ROWS, columns: ORDER_COLS },
    })
    await openFilter(wrapper)
    await rowFor(wrapper, 'Score').find('.dt-filter-col-item').trigger('click')
    await wrapper.find('input[type="number"][aria-label$=" Min"]').setValue('80')
    await rowFor(wrapper, 'Name').find('.dt-filter-col-item').trigger('click') // switch away
    await rowFor(wrapper, 'Score').find('.dt-filter-col-clear').trigger('click')
    expect(rowFor(wrapper, 'Score').find('.dt-filter-col-clear').exists()).toBe(false)
    // Still showing Name's pane (a checklist, no Min/Max inputs), not reopened onto Score's.
    expect(wrapper.find('input[type="number"][aria-label$=" Min"]').exists()).toBe(false)
  })

  it('Delete on a focused, active column row clears its filter', async () => {
    const wrapper = mount(DataTable, {
      props: { data: ORDER_ROWS, columns: ORDER_COLS },
    })
    await openFilter(wrapper)
    const scoreBtn = rowFor(wrapper, 'Score').find('.dt-filter-col-item')
    await scoreBtn.trigger('click')
    await wrapper.find('input[type="number"][aria-label$=" Min"]').setValue('80')
    await scoreBtn.trigger('keydown', { key: 'Delete' })
    expect(rowFor(wrapper, 'Score').find('.dt-filter-col-clear').exists()).toBe(false)
  })

  it('Backspace on a focused, inactive column row is a no-op', async () => {
    const wrapper = mount(DataTable, {
      props: { data: ORDER_ROWS, columns: ORDER_COLS },
    })
    await openFilter(wrapper)
    const deptBtn = rowFor(wrapper, 'Dept').find('.dt-filter-col-item')
    await deptBtn.trigger('keydown', { key: 'Backspace' })
    expect(rowFor(wrapper, 'Dept').find('.dt-filter-col-clear').exists()).toBe(false)
  })
})

describe('DataTable — active state bar', () => {
  it('U30: removing a chip focuses the next chip, else the previous one, else the search box', async () => {
    const wrapper = mount(DataTable, {
      props: {
        data: ROWS,
        columns: COLS,
        initialViewState: {
          sorts: [
            { key: 'name', dir: 'asc' },
            { key: 'score', dir: 'asc' },
          ],
        },
      },
      attachTo: document.body,
    })
    const x = (label: string) => wrapper.find(`[aria-label="Remove sort: ${label}"]`)
    await x('Name').trigger('click')
    expect(document.activeElement).toBe(x('Score').element)
    await x('Score').trigger('click')
    expect(document.activeElement).toBe(wrapper.find('.dt-search-input').element)
    wrapper.unmount()
  })

  it('renders with just the row-count stats when nothing is active', () => {
    const wrapper = mount(DataTable, { props: { data: ROWS, columns: COLS } })
    expect(wrapper.find('.dt-active-bar').exists()).toBe(true)
    expect(wrapper.find('.dt-active-bar .dt-chip').exists()).toBe(false)
    expect(wrapper.find('.dt-stats').text()).toContain('2 / 2 rows')
  })

  it('shows sort, group, and filter chips together, each removable on its own', async () => {
    const chipCols: ColumnDef<Row>[] = [
      { key: 'name', label: 'Name', filterable: true, groupable: true },
      { key: 'score', label: 'Score', type: 'number', groupable: true },
    ]
    const wrapper = mount(DataTable, { props: { data: ROWS, columns: chipCols } })
    await wrapper
      .findAll('button')
      .find((b) => b.text() === 'Sort')!
      .trigger('click')
    await wrapper
      .findAll('.dt-dd-item--click')
      .find((el) => el.text() === 'Score')!
      .trigger('click')
    await wrapper
      .findAll('button')
      .find((b) => b.text().startsWith('Group'))!
      .trigger('click')
    await wrapper
      .findAll('.dt-dd-item--click')
      .find((el) => el.text() === 'Name')!
      .trigger('click')
    await wrapper
      .findAll('button')
      .find((b) => b.text().startsWith('Filter'))!
      .trigger('click')
    await wrapper
      .findAll('input[type="checkbox"]')
      .find((el) => el.element.closest('.dt-dd-item')?.textContent?.includes('Alice'))!
      .trigger('click')

    // Sort/group chips now get the same at-a-glance treatment the filter chip always had — no
    // more bare count badge on the toolbar button itself.
    expect(wrapper.findAll('button').find((b) => b.text() === 'Sort')).toBeTruthy()
    const bar = wrapper.find('.dt-active-bar')
    expect(bar.text()).toContain('Score')
    // `name` is checked-by-default (see docs/filter-dropdown.md's "Filter dropdown"): clicking Alice's
    // checkbox excludes her, rendering as the exclude chip rather than an include one.
    expect(bar.text()).toContain('Name: ≠ Alice')

    const scoreChip = bar.findAll('.dt-chip').find((c) => c.text().includes('Score'))!
    await scoreChip.find('.dt-chip-x').trigger('click')
    expect(wrapper.find('.dt-active-bar').text()).not.toContain('Score')
  })
})

describe('DataTable — keyboard navigation', () => {
  const ROWS3: Row[] = [
    { id: 1, name: 'Alice', score: 90 },
    { id: 2, name: 'Bob', score: 60 },
    { id: 3, name: 'Clara', score: 80 },
  ]

  function dataRows(wrapper: ReturnType<typeof mount>) {
    return wrapper.findAll('tbody tr')
  }

  it('does not add a tabindex to rows when neither selectable nor onRowClick is set', () => {
    const wrapper = mount(DataTable, { props: { data: ROWS3, columns: COLS } })
    for (const row of dataRows(wrapper)) expect(row.attributes('tabindex')).toBeUndefined()
  })

  it('makes the first row the sole tab stop by default, the rest tabindex -1', () => {
    const wrapper = mount(DataTable, {
      props: { data: ROWS3, columns: COLS, selectable: true },
    })
    const [first, ...rest] = dataRows(wrapper)
    expect(first.attributes('tabindex')).toBe('0')
    for (const row of rest) expect(row.attributes('tabindex')).toBe('-1')
  })

  it('excludes the row checkbox from the tab sequence', () => {
    const wrapper = mount(DataTable, {
      props: { data: ROWS3, columns: COLS, selectable: true },
    })
    expect(wrapper.find('tbody tr input[type="checkbox"]').attributes('tabindex')).toBe('-1')
  })

  // document.activeElement only reflects focus() for elements connected to `document` — mount()
  // renders into a detached fragment by default, so these need `attachTo: document.body`.
  it('ArrowDown moves the roving tabindex to the next row', async () => {
    const wrapper = mount(DataTable, {
      props: { data: ROWS3, columns: COLS, selectable: true },
      attachTo: document.body,
    })
    const [first, second] = dataRows(wrapper)
    ;(first.element as HTMLElement).focus()
    await first.trigger('keydown', { key: 'ArrowDown' })
    expect(first.attributes('tabindex')).toBe('-1')
    expect(second.attributes('tabindex')).toBe('0')
    expect(document.activeElement).toBe(second.element)
    wrapper.unmount()
  })

  it('ArrowUp/Home on the first row is a no-op, leaving the key to the page', async () => {
    const wrapper = mount(DataTable, {
      props: { data: ROWS3, columns: COLS, selectable: true },
      attachTo: document.body,
    })
    const [first] = dataRows(wrapper)
    ;(first.element as HTMLElement).focus()
    for (const key of ['ArrowUp', 'Home'])
      expect(
        first.element.dispatchEvent(
          new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }),
        ),
      ).toBe(true)
    await flushPromises()
    expect(first.attributes('tabindex')).toBe('0')
    expect(document.activeElement).toBe(first.element)
    wrapper.unmount()
  })

  it('End moves the roving tabindex to the last row', async () => {
    const wrapper = mount(DataTable, {
      props: { data: ROWS3, columns: COLS, selectable: true },
      attachTo: document.body,
    })
    const rows = dataRows(wrapper)
    const first = rows[0]
    const last = rows[rows.length - 1]
    ;(first.element as HTMLElement).focus()
    await first.trigger('keydown', { key: 'End' })
    expect(last.attributes('tabindex')).toBe('0')
    expect(document.activeElement).toBe(last.element)
    wrapper.unmount()
  })

  it('Space toggles selection on the focused row', async () => {
    const wrapper = mount(DataTable, {
      props: { data: ROWS3, columns: COLS, selectable: true },
    })
    const [first] = dataRows(wrapper)
    const checkbox = first.find('input[type="checkbox"]')
    ;(first.element as HTMLElement).focus()
    await first.trigger('keydown', { key: ' ' })
    expect((checkbox.element as HTMLInputElement).checked).toBe(true)
    await first.trigger('keydown', { key: ' ' })
    expect((checkbox.element as HTMLInputElement).checked).toBe(false)
  })

  it('Shift+ArrowDown extends the selection range like a shift-click would', async () => {
    const wrapper = mount(DataTable, {
      props: { data: ROWS3, columns: COLS, selectable: true },
      attachTo: document.body,
    })
    const [first, second] = dataRows(wrapper)
    const firstCheckbox = first.find('input[type="checkbox"]')
    const secondCheckbox = second.find('input[type="checkbox"]')
    await firstCheckbox.trigger('click') // selects Alice, sets the anchor
    ;(first.element as HTMLElement).focus()
    await first.trigger('keydown', { key: 'ArrowDown', shiftKey: true })
    expect((firstCheckbox.element as HTMLInputElement).checked).toBe(true)
    expect((secondCheckbox.element as HTMLInputElement).checked).toBe(true)
    expect(document.activeElement).toBe(second.element)
    wrapper.unmount()
  })

  it('Enter calls onRowClick with the row and the keyboard event', async () => {
    const onRowClick = vi.fn()
    const wrapper = mount(DataTable, {
      props: { data: ROWS3, columns: COLS, onRowClick },
    })
    const [first] = dataRows(wrapper)
    ;(first.element as HTMLElement).focus()
    await first.trigger('keydown', { key: 'Enter' })
    expect(onRowClick).toHaveBeenCalledWith(ROWS3[0], expect.any(KeyboardEvent))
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

  function dataRows(wrapper: ReturnType<typeof mount>) {
    return wrapper.findAll('tbody tr')
  }

  async function clickNextPage(wrapper: ReturnType<typeof mount>): Promise<void> {
    const btn = wrapper.findAll('button').find((b) => b.text() === '›')!
    await btn.trigger('click')
  }

  it('hides the pager when no page size would split the rows into pages', () => {
    const wrapper = mount(DataTable, {
      props: { data: ROWS6, columns: COLS, initialViewState: { pageSize: 10 } },
    })
    expect(wrapper.find('select').exists()).toBe(false)
    expect(wrapper.find('button[aria-label="Next page"]').exists()).toBe(false)
  })

  it('shows only the rows-per-page select when every row fits on one page', () => {
    const rows = [...ROWS6, ...ROWS6].map((r, i) => ({ ...r, id: i + 1 }))
    const wrapper = mount(DataTable, {
      props: { data: rows, columns: COLS, initialViewState: { pageSize: 20 } },
    })
    expect(wrapper.find('select').exists()).toBe(true)
    expect(wrapper.find('button[aria-label="Next page"]').exists()).toBe(false)
  })

  // U27: picking a larger size hid the whole pager, and the starting size with it
  it('keeps the pager and the starting page size after picking a larger one', async () => {
    const rows = [...ROWS6, ROWS6[0]].map((r, i) => ({ ...r, id: i + 1 }))
    const wrapper = mount(DataTable, {
      props: { data: rows, columns: COLS, initialViewState: { pageSize: 5 } },
    })
    await wrapper.find('select').setValue('10')
    expect(wrapper.find('select').exists()).toBe(true)
    expect(wrapper.findAll('select option').map((o) => o.text())).toEqual([
      '5',
      '10',
      '20',
      '50',
      '100',
    ])
  })

  it('names the rows-per-page select after its visible label', () => {
    const wrapper = mount(DataTable, {
      props: { data: ROWS6, columns: COLS, initialViewState: { pageSize: 2 } },
    })
    const select = wrapper.find('select').element as HTMLSelectElement
    expect(select.labels[0]?.textContent).toMatch(/^Rows per page:/)
  })

  it('the rows-per-page dropdown includes and selects a custom initialViewState.pageSize not among the defaults', () => {
    const wrapper = mount(DataTable, {
      props: { data: ROWS6, columns: COLS, initialViewState: { pageSize: 2 } },
    })
    const select = wrapper.find('select').element as HTMLSelectElement
    expect([...select.options].map((o) => o.value)).toEqual(['2', '10', '20', '50', '100'])
    expect(select.value).toBe('2')
  })

  it('ArrowDown on the last row of a page moves to the first row of the next page', async () => {
    const wrapper = mount(DataTable, {
      props: {
        data: ROWS6,
        columns: COLS,
        selectable: true,
        initialViewState: { pageSize: 2 },
      },
      attachTo: document.body,
    })
    const [, last] = dataRows(wrapper)
    ;(last.element as HTMLElement).focus()
    await last.trigger('keydown', { key: 'ArrowDown' })
    const newFirst = dataRows(wrapper)[0]
    expect(newFirst.text()).toContain('Clara')
    expect(newFirst.attributes('tabindex')).toBe('0')
    expect(document.activeElement).toBe(newFirst.element)
    wrapper.unmount()
  })

  it('ArrowUp on the first row of a page moves to the last row of the previous page', async () => {
    const wrapper = mount(DataTable, {
      props: {
        data: ROWS6,
        columns: COLS,
        selectable: true,
        initialViewState: { pageSize: 2 },
      },
      attachTo: document.body,
    })
    await clickNextPage(wrapper)
    const [first] = dataRows(wrapper)
    expect(first.text()).toContain('Clara')
    ;(first.element as HTMLElement).focus()
    await first.trigger('keydown', { key: 'ArrowUp' })
    const rows = dataRows(wrapper)
    const last = rows[rows.length - 1]
    expect(last.text()).toContain('Bob')
    expect(last.attributes('tabindex')).toBe('0')
    expect(document.activeElement).toBe(last.element)
    wrapper.unmount()
  })

  it('Ctrl+End jumps to the true last row across all pages', async () => {
    const wrapper = mount(DataTable, {
      props: {
        data: ROWS6,
        columns: COLS,
        selectable: true,
        initialViewState: { pageSize: 2 },
      },
      attachTo: document.body,
    })
    const [first] = dataRows(wrapper)
    ;(first.element as HTMLElement).focus()
    await first.trigger('keydown', { key: 'End', ctrlKey: true })
    const rows = dataRows(wrapper)
    const last = rows[rows.length - 1]
    expect(last.text()).toContain('Frank')
    expect(last.attributes('tabindex')).toBe('0')
    expect(document.activeElement).toBe(last.element)
    wrapper.unmount()
  })

  it('Ctrl+Home jumps to the true first row across all pages', async () => {
    const wrapper = mount(DataTable, {
      props: {
        data: ROWS6,
        columns: COLS,
        selectable: true,
        initialViewState: { pageSize: 2 },
      },
      attachTo: document.body,
    })
    const [first] = dataRows(wrapper)
    ;(first.element as HTMLElement).focus()
    await first.trigger('keydown', { key: 'End', ctrlKey: true })
    const focusedRow = dataRows(wrapper).find((r) => r.element === document.activeElement)!
    await focusedRow.trigger('keydown', { key: 'Home', ctrlKey: true })
    const newFirst = dataRows(wrapper)[0]
    expect(newFirst.text()).toContain('Alice')
    expect(newFirst.attributes('tabindex')).toBe('0')
    expect(document.activeElement).toBe(newFirst.element)
    wrapper.unmount()
  })

  it('Shift+ArrowDown across a page boundary extends the selection onto the next page', async () => {
    const wrapper = mount(DataTable, {
      props: {
        data: ROWS6,
        columns: COLS,
        selectable: true,
        initialViewState: { pageSize: 2 },
      },
      attachTo: document.body,
    })
    const [, last] = dataRows(wrapper)
    const lastCheckbox = last.find('input[type="checkbox"]')
    await lastCheckbox.trigger('click') // selects Bob, sets the anchor
    ;(last.element as HTMLElement).focus()
    await last.trigger('keydown', { key: 'ArrowDown', shiftKey: true })
    const newFirst = dataRows(wrapper)[0]
    const newFirstCheckbox = newFirst.find('input[type="checkbox"]')
    expect((newFirstCheckbox.element as HTMLInputElement).checked).toBe(true)
    expect(document.activeElement).toBe(newFirst.element)
    wrapper.unmount()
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
  function groupHeaderRows(wrapper: ReturnType<typeof mount>) {
    return wrapper.findAll('.dt-group-toggle')
  }

  function dataRows(wrapper: ReturnType<typeof mount>) {
    return wrapper.findAll('tbody tr:not(.dt-group-row):not(.dt-agg-row)')
  }

  // Finds the wrapper for whichever row/header currently has DOM focus, since a keydown can move
  // focus to an element we don't already hold a stale reference to (e.g. across a re-render).
  function activeItemWrapper(wrapper: ReturnType<typeof mount>) {
    return [...groupHeaderRows(wrapper), ...dataRows(wrapper)].find(
      (r) => r.element === document.activeElement,
    )!
  }

  async function groupByDept(wrapper: ReturnType<typeof mount>): Promise<void> {
    const groupBtn = wrapper.findAll('button').find((b) => b.text() === 'Group')!
    await groupBtn.trigger('click')
    const deptItem = wrapper.findAll('.dt-dd-item').find((el) => el.text().includes('Department'))!
    await deptItem.trigger('click')
  }

  it('adds no empty column when grouped: the group header spans the data columns', async () => {
    const wrapper = mount(DataTable, { props: { data: GROUP_ROWS, columns: GROUP_COLS } })
    await groupByDept(wrapper)
    const headers = wrapper.findAll('thead th').length
    expect(wrapper.find('.dt-group-td').attributes('colspan')).toBe(String(headers))
    await wrapper.find('.dt-group-toggle').trigger('click')
    const row = wrapper.find('tbody tr:not(.dt-group-row):not(.dt-agg-row)')
    expect(row.find('td').text()).not.toBe('')
  })

  it('makes every group header row a Tab stop, one at a time', async () => {
    const wrapper = mount(DataTable, {
      props: {
        data: GROUP_ROWS,
        columns: GROUP_COLS,
        selectable: true,
        defaultGroupsCollapsed: false,
      },
      attachTo: document.body,
    })
    await groupByDept(wrapper)
    const headers = groupHeaderRows(wrapper)
    expect(headers).toHaveLength(2)
    expect(headers[0].attributes('tabindex')).toBe('0')
    expect(headers[1].attributes('tabindex')).toBe('-1')
    wrapper.unmount()
  })

  it("ArrowDown walks through a group's rows and on to the next group header", async () => {
    const wrapper = mount(DataTable, {
      props: {
        data: GROUP_ROWS,
        columns: GROUP_COLS,
        selectable: true,
        defaultGroupsCollapsed: false,
      },
      attachTo: document.body,
    })
    await groupByDept(wrapper)
    const [firstHeader] = groupHeaderRows(wrapper)
    ;(firstHeader.element as HTMLElement).focus()
    await firstHeader.trigger('keydown', { key: 'ArrowDown' }) // -> Alice
    await activeItemWrapper(wrapper).trigger('keydown', { key: 'ArrowDown' }) // -> Bob
    await activeItemWrapper(wrapper).trigger('keydown', { key: 'ArrowDown' }) // -> HR header
    expect(document.activeElement).toBe(groupHeaderRows(wrapper)[1].element)
    wrapper.unmount()
  })

  it('Enter toggles collapse on a focused group header, regardless of selectable/onRowClick', async () => {
    const wrapper = mount(DataTable, {
      props: { data: GROUP_ROWS, columns: GROUP_COLS, defaultGroupsCollapsed: false },
      attachTo: document.body,
    })
    await groupByDept(wrapper)
    const [firstHeader] = groupHeaderRows(wrapper)
    ;(firstHeader.element as HTMLElement).focus()
    await firstHeader.trigger('keydown', { key: 'Enter' })
    expect(wrapper.text()).not.toContain('Alice')
    await activeItemWrapper(wrapper).trigger('keydown', { key: 'Enter' })
    expect(wrapper.text()).toContain('Alice')
    wrapper.unmount()
  })

  it("Space toggles the group's own select-all checkbox on a focused group header", async () => {
    const wrapper = mount(DataTable, {
      props: {
        data: GROUP_ROWS,
        columns: GROUP_COLS,
        selectable: true,
        defaultGroupsCollapsed: false,
      },
      attachTo: document.body,
    })
    await groupByDept(wrapper)
    const [firstHeader] = groupHeaderRows(wrapper)
    ;(firstHeader.element as HTMLElement).focus()
    await firstHeader.trigger('keydown', { key: ' ' })
    const checkbox = firstHeader.element.closest('tr')!.querySelector('input[type="checkbox"]')!
    expect((checkbox as HTMLInputElement).checked).toBe(true)
    wrapper.unmount()
  })

  it('Ctrl+End from a group header jumps to the true last row across all groups', async () => {
    const wrapper = mount(DataTable, {
      props: {
        data: GROUP_ROWS,
        columns: GROUP_COLS,
        selectable: true,
        defaultGroupsCollapsed: false,
      },
      attachTo: document.body,
    })
    await groupByDept(wrapper)
    const [firstHeader] = groupHeaderRows(wrapper)
    ;(firstHeader.element as HTMLElement).focus()
    await firstHeader.trigger('keydown', { key: 'End', ctrlKey: true })
    expect(document.activeElement?.textContent).toContain('David')
    wrapper.unmount()
  })

  it("a collapsed group's header stays reachable and its rows are skipped", async () => {
    const wrapper = mount(DataTable, {
      props: {
        data: GROUP_ROWS,
        columns: GROUP_COLS,
        selectable: true,
        defaultGroupsCollapsed: false,
      },
      attachTo: document.body,
    })
    await groupByDept(wrapper)
    const [firstHeader] = groupHeaderRows(wrapper)
    ;(firstHeader.element as HTMLElement).focus()
    await firstHeader.trigger('keydown', { key: 'Enter' }) // collapse Eng
    await activeItemWrapper(wrapper).trigger('keydown', { key: 'ArrowDown' })
    expect(document.activeElement).toBe(groupHeaderRows(wrapper)[1].element)
    wrapper.unmount()
  })

  it('starts groups collapsed by default, and Enter expands one', async () => {
    const wrapper = mount(DataTable, {
      props: { data: GROUP_ROWS, columns: GROUP_COLS },
      attachTo: document.body,
    })
    await groupByDept(wrapper)
    expect(dataRows(wrapper)).toHaveLength(0)
    const [firstHeader] = groupHeaderRows(wrapper)
    ;(firstHeader.element as HTMLElement).focus()
    await firstHeader.trigger('keydown', { key: 'Enter' })
    expect(wrapper.text()).toContain('Alice')
    wrapper.unmount()
  })

  it('defaultGroupsCollapsed: false starts groups expanded', async () => {
    const wrapper = mount(DataTable, {
      props: {
        data: GROUP_ROWS,
        columns: GROUP_COLS,
        defaultGroupsCollapsed: false,
      },
      attachTo: document.body,
    })
    await groupByDept(wrapper)
    expect(wrapper.text()).toContain('Alice')
    wrapper.unmount()
  })
})

describe('DataTable — pagination with grouping', () => {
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

  function groupHeaderRows(wrapper: ReturnType<typeof mount>) {
    return wrapper.findAll('.dt-group-row')
  }

  function tableRows(wrapper: ReturnType<typeof mount>) {
    return wrapper.findAll('tbody tr:not(.dt-agg-row)')
  }

  async function groupByDept(wrapper: ReturnType<typeof mount>): Promise<void> {
    const groupBtn = wrapper.findAll('button').find((b) => b.text() === 'Group')!
    await groupBtn.trigger('click')
    const deptItem = wrapper.findAll('.dt-dd-item').find((el) => el.text().includes('Department'))!
    await deptItem.trigger('click')
  }

  async function clickNextPage(wrapper: ReturnType<typeof mount>): Promise<void> {
    const btn = wrapper.findAll('button').find((b) => b.text() === '›')!
    await btn.trigger('click')
  }

  it('counts header rows toward the page budget, so a page never renders more than pageSize rows', async () => {
    const wrapper = mount(DataTable, {
      props: {
        data: GROUP_ROWS,
        columns: GROUP_COLS,
        initialViewState: { pageSize: 2 },
        defaultGroupsCollapsed: false,
      },
    })
    await groupByDept(wrapper)
    // 2 headers + 4 rows = 6 visible items; pageSize 2 => page 1 is [header Eng, Alice]
    expect(tableRows(wrapper)).toHaveLength(2)
    expect(wrapper.text()).toContain('Alice')
    expect(wrapper.text()).not.toContain('Bob')
  })

  it("repeats a split group's header, marked as continued, on the page its rows continue onto", async () => {
    const wrapper = mount(DataTable, {
      props: {
        data: GROUP_ROWS,
        columns: GROUP_COLS,
        initialViewState: { pageSize: 2 },
        defaultGroupsCollapsed: false,
      },
    })
    await groupByDept(wrapper)
    await clickNextPage(wrapper) // -> page 2: [Bob (Eng, continued), header HR (no rows here)]
    expect(wrapper.text()).toContain('Bob')
    expect(wrapper.text()).not.toContain('Alice')
    const engHeader = groupHeaderRows(wrapper).find((h) => h.text().includes('Eng'))!
    expect(engHeader.text()).toContain('cont')
    // HR's header lands as the very last item on this page with none of its own rows following
    // until the next page — it must still render its label instead of crashing on empty `rows`.
    const hrHeader = groupHeaderRows(wrapper).find((h) => h.text().includes('HR'))!
    expect(hrHeader).toBeTruthy()
    expect(hrHeader.text()).not.toContain('cont')
  })
})

describe('DataTable — computed columns', () => {
  it('renders a cell value produced by col.value instead of row[key]', () => {
    const cols: ColumnDef<Row>[] = [
      ...COLS,
      { key: 'grade', label: 'Grade', value: (row: Row) => (row.score >= 70 ? 'Pass' : 'Fail') },
    ]
    const wrapper = mount(DataTable, {
      props: { data: ROWS, columns: cols },
    })
    expect(wrapper.text()).toContain('Pass')
    expect(wrapper.text()).toContain('Fail')
  })
})

describe('DataTable — dropdown column search and keyboard navigation', () => {
  const THREE_COLS: ColumnDef<Row>[] = [
    { key: 'name', label: 'Name', filterable: true, groupable: true },
    { key: 'score', label: 'Score', type: 'number', filterable: true, groupable: true },
    { key: 'id', label: 'Id', type: 'number', groupable: true },
  ]

  function openDd(wrapper: ReturnType<typeof mount>, label: string) {
    return wrapper
      .findAll('button')
      .find((b) => b.text() === label)!
      .trigger('click')
  }
  function ddSearchInput(wrapper: ReturnType<typeof mount>) {
    return wrapper.find('.dt-dd input.dt-dd-search')
  }

  it('the columns dropdown search box narrows both Visible and Available (unlike Sort/Group)', async () => {
    const wrapper = mount(DataTable, {
      props: {
        data: ROWS,
        columns: THREE_COLS,
        initialViewState: { visibleCols: ['name', 'score'] },
      },
    })
    await openDd(wrapper, 'Columns')
    await ddSearchInput(wrapper).setValue('sc')
    // "Id" (hidden) doesn't match "sc", so Available narrows to nothing.
    expect(
      wrapper.findAll('button.dt-dd-item--click:not([data-category-name])').map((r) => r.text()),
    ).toEqual([])
    // Visible narrows too now (unlike Sort/Group, which never filter their own active section) —
    // "Name" drops out, "Score" (matching) stays.
    const visibleRows = wrapper.findAll('.dt-dd-item--colrow')
    expect(visibleRows).toHaveLength(1)
    expect(visibleRows[0].text()).toContain('Score')
  })

  it('the sort dropdown search box narrows only the addable list, alphabetized, leaving active sorts untouched', async () => {
    const wrapper = mount(DataTable, { props: { data: ROWS, columns: THREE_COLS } })
    await openDd(wrapper, 'Sort')
    await wrapper
      .findAll('button.dt-dd-item--click')
      .find((el) => el.text() === 'Id')!
      .trigger('click')
    const addable = wrapper.findAll('button.dt-dd-item--click').map((el) => el.text())
    expect(addable).toEqual(['Name', 'Score']) // alphabetized, Id excluded (already active)
    await ddSearchInput(wrapper).setValue('sco')
    expect(wrapper.findAll('button.dt-dd-item--click').map((el) => el.text())).toEqual(['Score'])
    // The active-sorts section (Id) stays visible regardless of the search term.
    expect(wrapper.find('.dt-dd-item--sortrow').exists()).toBe(true)
  })

  it('the group dropdown search box narrows the addable list', async () => {
    const wrapper = mount(DataTable, { props: { data: ROWS, columns: THREE_COLS } })
    await openDd(wrapper, 'Group')
    await ddSearchInput(wrapper).setValue('xyz')
    expect(wrapper.findAll('button.dt-dd-item--click')).toHaveLength(0)
  })

  it('the filter dropdown search box narrows the left column pane, alphabetized', async () => {
    const wrapper = mount(DataTable, { props: { data: ROWS, columns: THREE_COLS } })
    await openDd(wrapper, 'Filter')
    expect(wrapper.findAll('.dt-filter-col-item span:first-child').map((s) => s.text())).toEqual(
      ['Id', 'Name', 'Score'], // filterable defaults to true, so Id is included, alphabetized
    )
    await ddSearchInput(wrapper).setValue('sc')
    expect(wrapper.findAll('.dt-filter-col-item span:first-child').map((s) => s.text())).toEqual([
      'Score',
    ])
  })

  it('opening a dropdown focuses its search box', async () => {
    const wrapper = mount(DataTable, {
      props: {
        data: ROWS,
        columns: THREE_COLS,
        initialViewState: { visibleCols: ['name'] },
      },
      attachTo: document.body,
    })
    await openDd(wrapper, 'Columns')
    expect(document.activeElement).toBe(ddSearchInput(wrapper).element)
    wrapper.unmount()
  })

  it('on a touch screen, opening a dropdown focuses its first row, not its search box', async () => {
    const restore = stubMatchMedia(true)
    try {
      const wrapper = mount(DataTable, {
        props: {
          data: ROWS,
          columns: THREE_COLS,
          initialViewState: { visibleCols: ['name'] },
        },
        attachTo: document.body,
      })
      await openDd(wrapper, 'Columns')
      const active = document.activeElement as HTMLElement
      expect(wrapper.element.contains(active)).toBe(true)
      expect(active.matches('input[data-dd-search]')).toBe(false)
      wrapper.unmount()
    } finally {
      restore()
    }
  })

  it('opening a dropdown with no search box (nothing left to add) focuses the first active row', async () => {
    const wrapper = mount(DataTable, {
      props: { data: ROWS, columns: THREE_COLS },
      attachTo: document.body,
    })
    await openDd(wrapper, 'Sort')
    for (const label of ['Name', 'Score', 'Id']) {
      await wrapper
        .findAll('button.dt-dd-item--click')
        .find((el) => el.text() === label)!
        .trigger('click')
    }
    await openDd(wrapper, 'Sort') // close
    await openDd(wrapper, 'Sort') // reopen
    expect(document.activeElement).toBe(wrapper.find('.dt-dd-item--sortrow').element)
  })

  it('ArrowDown moves through Sort dropdown rows in visible order: active row, then search box, then addable rows', async () => {
    const wrapper = mount(DataTable, {
      props: { data: ROWS, columns: THREE_COLS },
      attachTo: document.body,
    })
    await openDd(wrapper, 'Sort')
    await wrapper
      .findAll('button.dt-dd-item--click')
      .find((el) => el.text() === 'Id')!
      .trigger('click')
    const idRow = wrapper.find('.dt-dd-item--sortrow')
    ;(idRow.element as HTMLElement).focus()
    await idRow.trigger('keydown', { key: 'ArrowDown' })
    expect(document.activeElement).toBe(ddSearchInput(wrapper).element)
    await ddSearchInput(wrapper).trigger('keydown', { key: 'ArrowDown' })
    expect(document.activeElement).toBe(
      wrapper.findAll('button.dt-dd-item--click').find((el) => el.text() === 'Name')!.element,
    )
  })

  // The Columns dropdown's search box is now pinned at the very top of the panel (unlike Sort/
  // Group, whose own search box still sits after their active section) — so ArrowDown from it
  // enters the first Visible row, and ArrowUp from that first row reaches back up into the search
  // box, rather than either being a no-op.
  it('ArrowDown from the search box enters the first Visible row; ArrowUp from there returns to it', async () => {
    const wrapper = mount(DataTable, {
      props: {
        data: ROWS,
        columns: THREE_COLS,
        initialViewState: { visibleCols: ['name'] },
      },
      attachTo: document.body,
    })
    await openDd(wrapper, 'Columns')
    const search = ddSearchInput(wrapper)
    await search.trigger('keydown', { key: 'ArrowDown' })
    const firstRow = wrapper.find('.dt-dd-item--colrow')
    expect(document.activeElement).toBe(firstRow.element)
    await firstRow.trigger('keydown', { key: 'ArrowUp' })
    expect(document.activeElement).toBe(search.element)
    wrapper.unmount()
  })

  it('Home/End jump to the first/last row, skipping the search box', async () => {
    const wrapper = mount(DataTable, {
      props: {
        data: ROWS,
        columns: THREE_COLS,
        initialViewState: { visibleCols: ['name'] },
      },
      attachTo: document.body,
    })
    await openDd(wrapper, 'Columns')
    const rows = () =>
      wrapper.findAll('.dt-dd-item--colrow, button.dt-dd-item--click:not([data-category-name])')
    ;(rows()[0].element as HTMLElement).focus()
    await rows()[0].trigger('keydown', { key: 'End' })
    expect(document.activeElement).toBe(rows()[rows().length - 1].element)
    await rows()[rows().length - 1].trigger('keydown', { key: 'Home' })
    expect(document.activeElement).toBe(rows()[0].element)
    wrapper.unmount()
  })

  it('Escape clears a non-empty dropdown search term before closing the dropdown', async () => {
    const wrapper = mount(DataTable, {
      props: {
        data: ROWS,
        columns: THREE_COLS,
        initialViewState: { visibleCols: ['name'] },
      },
      attachTo: document.body,
    })
    await openDd(wrapper, 'Columns')
    await ddSearchInput(wrapper).setValue('sc')
    await ddSearchInput(wrapper).trigger('keydown', { key: 'Escape' })
    expect((ddSearchInput(wrapper).element as HTMLInputElement).value).toBe('')
    expect(wrapper.find('.dt-dd').exists()).toBe(true) // still open
    await ddSearchInput(wrapper).trigger('keydown', { key: 'Escape' })
    expect(wrapper.find('.dt-dd').exists()).toBe(false)
    expect(document.activeElement).toBe(
      wrapper.findAll('button').find((b) => b.text() === 'Columns')!.element,
    )
    wrapper.unmount()
  })

  it('activating an addable column in the Sort dropdown keeps focus on its new active row', async () => {
    const wrapper = mount(DataTable, {
      props: { data: ROWS, columns: THREE_COLS },
      attachTo: document.body,
    })
    await openDd(wrapper, 'Sort')
    const nameBtn = wrapper.findAll('button.dt-dd-item--click').find((el) => el.text() === 'Name')!
    await nameBtn.trigger('click')
    expect(document.activeElement).toBe(wrapper.find('.dt-dd-item--sortrow').element)
  })

  it('removing an active Sort column returns focus to its addable button', async () => {
    const wrapper = mount(DataTable, {
      props: { data: ROWS, columns: THREE_COLS },
      attachTo: document.body,
    })
    await openDd(wrapper, 'Sort')
    await wrapper
      .findAll('button.dt-dd-item--click')
      .find((el) => el.text() === 'Name')!
      .trigger('click')
    await wrapper.find('.dt-item-remove').trigger('click')
    expect(document.activeElement).toBe(
      wrapper.findAll('button.dt-dd-item--click').find((el) => el.text() === 'Name')!.element,
    )
  })

  it('activating/removing an active Group column keeps focus, same as Sort', async () => {
    const wrapper = mount(DataTable, {
      props: { data: ROWS, columns: THREE_COLS },
      attachTo: document.body,
    })
    await openDd(wrapper, 'Group')
    const idBtn = wrapper.findAll('button.dt-dd-item--click').find((el) => el.text() === 'Id')!
    await idBtn.trigger('click')
    expect(document.activeElement).toBe(wrapper.find('.dt-dd-item--grouprow').element)
    await wrapper.find('.dt-item-remove').trigger('click')
    expect(document.activeElement).toBe(
      wrapper.findAll('button.dt-dd-item--click').find((el) => el.text() === 'Id')!.element,
    )
  })

  // Regression: Alt+ArrowUp/Down reordered the row correctly but Vue's keyed reconciliation
  // dropped focus to <body> when it repositioned the DOM node, even though it stayed in the same
  // v-for list the whole time (unlike activate/remove above, which moves a row between two
  // different lists) — confirmed empirically, and fixed the same way for Sort/Group/Columns.
  it('Alt+ArrowUp on a focused active sort row keeps focus on the moved row', async () => {
    const wrapper = mount(DataTable, {
      props: { data: ROWS, columns: THREE_COLS },
      attachTo: document.body,
    })
    await openDd(wrapper, 'Sort')
    await wrapper
      .findAll('button.dt-dd-item--click')
      .find((el) => el.text() === 'Name')!
      .trigger('click')
    await wrapper
      .findAll('button.dt-dd-item--click')
      .find((el) => el.text() === 'Score')!
      .trigger('click')
    const rows = wrapper.findAll('.dt-dd-item--sortrow')
    ;(rows[1].element as HTMLElement).focus()
    await rows[1].trigger('keydown', { key: 'ArrowUp', altKey: true })
    const after = wrapper.findAll('.dt-dd-item--sortrow')
    expect(after[0].text()).toContain('Score')
    expect(document.activeElement).toBe(after[0].element)
  })

  it('Alt+ArrowUp on a focused active group row keeps focus on the moved row', async () => {
    const wrapper = mount(DataTable, {
      props: { data: ROWS, columns: THREE_COLS },
      attachTo: document.body,
    })
    await openDd(wrapper, 'Group')
    await wrapper
      .findAll('button.dt-dd-item--click')
      .find((el) => el.text() === 'Name')!
      .trigger('click')
    await wrapper
      .findAll('button.dt-dd-item--click')
      .find((el) => el.text() === 'Score')!
      .trigger('click')
    const rows = wrapper.findAll('.dt-dd-item--grouprow')
    ;(rows[1].element as HTMLElement).focus()
    await rows[1].trigger('keydown', { key: 'ArrowUp', altKey: true })
    const after = wrapper.findAll('.dt-dd-item--grouprow')
    expect(after[0].text()).toContain('Score')
    expect(document.activeElement).toBe(after[0].element)
  })

  it('Alt+ArrowDown on a focused visible-column row keeps focus on the moved row', async () => {
    const wrapper = mount(DataTable, {
      props: { data: ROWS, columns: THREE_COLS },
      attachTo: document.body,
    })
    await openDd(wrapper, 'Columns')
    const rows = wrapper.findAll('.dt-dd-item--colrow')
    ;(rows[0].element as HTMLElement).focus()
    await rows[0].trigger('keydown', { key: 'ArrowDown', altKey: true })
    const after = wrapper.findAll('.dt-dd-item--colrow')
    expect(document.activeElement).toBe(after[1].element)
    wrapper.unmount()
  })

  it('ArrowRight on the left column list enters the right detail pane at its value search (U32)', async () => {
    const wrapper = mount(DataTable, {
      props: { data: ROWS, columns: THREE_COLS },
      attachTo: document.body,
    })
    await openDd(wrapper, 'Filter')
    const nameBtn = wrapper
      .findAll('.dt-filter-col-item')
      .find((el) => el.text().startsWith('Name'))!
    ;(nameBtn.element as HTMLElement).focus()
    await nameBtn.trigger('keydown', { key: 'ArrowRight' })
    expect(document.activeElement).toBe(
      wrapper.find('.dt-filter-detail input[data-dd-value-search]').element,
    )
  })

  it('ArrowLeft from a checklist row returns focus to the active column button', async () => {
    const wrapper = mount(DataTable, {
      props: { data: ROWS, columns: THREE_COLS },
      attachTo: document.body,
    })
    await openDd(wrapper, 'Filter')
    const row = wrapper.find('.dt-filter-list input[type="checkbox"]')
    ;(row.element as HTMLElement).focus()
    await row.trigger('keydown', { key: 'ArrowLeft' })
    expect(document.activeElement).toBe(wrapper.find('.dt-filter-col-item--active').element)
  })

  it('ArrowLeft does not hijack cursor movement in the value-search text box', async () => {
    const wrapper = mount(DataTable, {
      props: { data: ROWS, columns: THREE_COLS },
      attachTo: document.body,
    })
    await openDd(wrapper, 'Filter')
    const search = wrapper.find('.dt-filter-detail input.dt-dd-search')
    ;(search.element as HTMLElement).focus()
    await search.trigger('keydown', { key: 'ArrowLeft' })
    expect(document.activeElement).toBe(search.element)
  })

  it('ArrowDown/ArrowUp move between checklist rows in the filter detail pane', async () => {
    const wrapper = mount(DataTable, {
      props: { data: ROWS, columns: THREE_COLS },
      attachTo: document.body,
    })
    await openDd(wrapper, 'Filter')
    const search = wrapper.find('.dt-filter-detail input.dt-dd-search')
    ;(search.element as HTMLElement).focus()
    await search.trigger('keydown', { key: 'ArrowDown' })
    const firstRow = wrapper.find('.dt-filter-list input[type="checkbox"]')
    expect(document.activeElement).toBe(firstRow.element)
    await firstRow.trigger('keydown', { key: 'ArrowUp' })
    expect(document.activeElement).toBe(search.element)
  })

  it('focusing a different column in the left pane updates the right pane immediately, with no Enter/Space needed', async () => {
    const wrapper = mount(DataTable, {
      props: { data: ROWS, columns: THREE_COLS },
      attachTo: document.body,
    })
    await openDd(wrapper, 'Filter')
    expect(wrapper.find('.dt-range-input').exists()).toBe(false) // 'Name' (string) starts active
    const scoreBtn = wrapper
      .findAll('.dt-filter-col-item')
      .find((el) => el.text().startsWith('Score'))!
    ;(scoreBtn.element as HTMLElement).focus() // simulates Tab arrival, not a click/Enter/Space
    await wrapper.vm.$nextTick()
    expect(wrapper.find('.dt-range-input').exists()).toBe(true) // 'Score' (number) now active
  })
})

const CATEGORIZED_COLS: ColumnDef<Row>[] = [
  { key: 'name', label: 'Name', category: 'Info', groupable: true },
  { key: 'score', label: 'Score', type: 'number', category: 'Numbers', groupable: true },
  { key: 'id', label: 'Id', type: 'number', groupable: true },
]

describe('DataTable — one open dropdown', () => {
  it('U33: opening a dropdown from the keyboard closes the one still open', async () => {
    const wrapper = mount(DataTable, { props: { data: ROWS, columns: COLS } })
    // A click without a mousedown, as Enter/Space on a trigger after Tab left the open menu
    await openDdByLabel(wrapper, 'Columns')
    await openDdByLabel(wrapper, 'Sort')
    await flushPromises()
    expect(wrapper.findAll('.dt-dd')).toHaveLength(1)
    const sortWrap = wrapper.findAll('.dt-dd-wrap').find((w) => w.text().startsWith('Sort'))!
    expect(sortWrap.find('.dt-dd').exists()).toBe(true)
  })

  it('a pointer click on another trigger closes the open dropdown and opens that one', async () => {
    const wrapper = mount(DataTable, {
      props: { data: ROWS, columns: COLS },
      attachTo: document.body,
    })
    await openDdByLabel(wrapper, 'Columns')
    const sortBtn = wrapper.findAll('button').find((b) => b.text() === 'Sort')!
    await sortBtn.trigger('mousedown')
    await sortBtn.trigger('click')
    await flushPromises()
    expect(wrapper.findAll('.dt-dd')).toHaveLength(1)
    const sortWrap = wrapper.findAll('.dt-dd-wrap').find((w) => w.text().startsWith('Sort'))!
    expect(sortWrap.find('.dt-dd').exists()).toBe(true)
    wrapper.unmount()
  })
})

function openDdByLabel(wrapper: ReturnType<typeof mount>, label: string) {
  return wrapper
    .findAll('button')
    .find((b) => b.text() === label)!
    .trigger('click')
}
function triggerFor(wrapper: ReturnType<typeof mount>, name: string) {
  return wrapper.findAll('[data-category-name]').find((el) => el.text().includes(name))!
}

// Category triggers also carry `.dt-dd-item--click` (for styling/Dropdown.vue's own
// row-selector nav) — this excludes them, isolating the flat addable buttons the trigger itself
// isn't one of.
function plainAddableButtons(wrapper: ReturnType<typeof mount>) {
  return wrapper.findAll('button.dt-dd-item--click:not([data-category-name])')
}

describe('DataTable — Sort dropdown column categories', () => {
  it('renders uncategorized addable columns as plain rows and categorized ones under a submenu trigger', async () => {
    const wrapper = mount(DataTable, {
      props: { data: ROWS, columns: CATEGORIZED_COLS },
    })
    await openDdByLabel(wrapper, 'Sort')
    expect(plainAddableButtons(wrapper).map((el) => el.text())).toEqual(['Id']) // Name/Score are categorized, not addable rows themselves
    expect(wrapper.findAll('[data-category-name]').map((el) => el.text())).toEqual([
      'Info▸',
      'Numbers▸',
    ]) // alphabetized, same as this list's other ordering
  })

  // GitHub issue #23: the submenu used to teleport straight to `document.body`, which meant a
  // consumer scoping theme CSS custom properties to an ancestor narrower than `<body>` never had
  // them inherit into the submenu (custom properties only inherit through real DOM containment).
  // Rendering it as a plain, non-teleported descendant fixes that — this locks in the DOM shape
  // the fix depends on, rather than trying to assert on `var()` resolution itself (jsdom's CSS
  // engine doesn't reliably compute that).
  it('renders the submenu as a DOM descendant of its own container, not teleported to document.body', async () => {
    const wrapper = mount(DataTable, {
      props: { data: ROWS, columns: CATEGORIZED_COLS },
      attachTo: document.body,
    })
    await openDdByLabel(wrapper, 'Sort')
    const trigger = triggerFor(wrapper, 'Numbers')
    await trigger.trigger('click')
    const submenu = document.querySelector('[data-category-submenu]')!
    expect(wrapper.element.contains(submenu)).toBe(true)
    wrapper.unmount()
  })

  it('opens the submenu on click and adds a sort from a row inside it', async () => {
    const wrapper = mount(DataTable, {
      props: { data: ROWS, columns: CATEGORIZED_COLS },
      attachTo: document.body,
    })
    await openDdByLabel(wrapper, 'Sort')
    const trigger = triggerFor(wrapper, 'Numbers')
    expect(document.querySelector('[data-category-submenu]')).toBeNull()

    await trigger.trigger('click')
    expect(trigger.attributes('aria-expanded')).toBe('true')
    const submenu = document.querySelector<HTMLElement>('[data-category-submenu]')!
    expect(submenu).not.toBeNull()
    const scoreBtn = [...submenu.querySelectorAll('button')].find(
      (b) => b.textContent === 'Score',
    ) as HTMLButtonElement
    scoreBtn.click()
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[data-sort-key="score"]').exists()).toBe(true)
    wrapper.unmount()
  })

  // Regression: the addable button's own ref-map refocus (activateAndFocus) doesn't depend on the
  // click's own DOM origin — unlike Solid's original `.closest('.dt-dd')` bug, this was never
  // affected by the submenu's nav quirks (see CategorySubmenu.vue's own top comment).
  it('activating a column from inside the submenu refocuses its new active row, not <body>', async () => {
    const wrapper = mount(DataTable, {
      props: { data: ROWS, columns: CATEGORIZED_COLS },
      attachTo: document.body,
    })
    await openDdByLabel(wrapper, 'Sort')
    const trigger = triggerFor(wrapper, 'Numbers')
    await trigger.trigger('click')
    const submenu = document.querySelector<HTMLElement>('[data-category-submenu]')!
    const scoreBtn = [...submenu.querySelectorAll('button')].find(
      (b) => b.textContent === 'Score',
    ) as HTMLButtonElement
    scoreBtn.click()
    await wrapper.vm.$nextTick()
    expect(document.activeElement).toBe(wrapper.find('[data-sort-key="score"]').element)
    wrapper.unmount()
  })

  it('opening one category submenu closes the previously open sibling (only one open at a time)', async () => {
    const wrapper = mount(DataTable, {
      props: { data: ROWS, columns: CATEGORIZED_COLS },
      attachTo: document.body,
    })
    await openDdByLabel(wrapper, 'Sort')
    const infoTrigger = triggerFor(wrapper, 'Info')
    const numbersTrigger = triggerFor(wrapper, 'Numbers')

    await infoTrigger.trigger('click')
    expect(infoTrigger.attributes('aria-expanded')).toBe('true')
    expect(document.querySelectorAll('[data-category-submenu]').length).toBe(1)

    await numbersTrigger.trigger('click')
    expect(triggerFor(wrapper, 'Info').attributes('aria-expanded')).toBe('false')
    expect(triggerFor(wrapper, 'Numbers').attributes('aria-expanded')).toBe('true')
    expect(document.querySelectorAll('[data-category-submenu]').length).toBe(1)
    wrapper.unmount()
  })

  it('Escape closes the submenu and refocuses the trigger, without closing the whole dropdown', async () => {
    const wrapper = mount(DataTable, {
      props: { data: ROWS, columns: CATEGORIZED_COLS },
      attachTo: document.body,
    })
    await openDdByLabel(wrapper, 'Sort')
    const trigger = triggerFor(wrapper, 'Info')
    await trigger.trigger('click')
    const submenu = document.querySelector<HTMLElement>('[data-category-submenu]')!
    const firstRow = submenu.querySelector<HTMLElement>('button')!
    firstRow.focus()
    firstRow.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await wrapper.vm.$nextTick()
    expect(document.querySelector('[data-category-submenu]')).toBeNull()
    expect(document.activeElement).toBe(trigger.element)
    // The dropdown panel itself is still open — only the submenu closed.
    expect(wrapper.find('.dt-dd').exists()).toBe(true)
    wrapper.unmount()
  })

  // Regression: now that CategorySubmenu no longer teleports (see that file's own comment), its
  // rows are real descendants of the panel — Dropdown.vue's own panel-wide roving nav must
  // explicitly exclude them (see its own comment), or ArrowDown from a focused trigger would
  // wander into the open submenu's rows instead of moving to the next top-level entry.
  it('panel-level ArrowDown on a trigger with its submenu open skips into the next trigger, not the submenu', async () => {
    const wrapper = mount(DataTable, {
      props: { data: ROWS, columns: CATEGORIZED_COLS },
      attachTo: document.body,
    })
    await openDdByLabel(wrapper, 'Sort')
    const infoTrigger = triggerFor(wrapper, 'Info')
    const numbersTrigger = triggerFor(wrapper, 'Numbers')
    await infoTrigger.trigger('click')
    expect(document.querySelector('[data-category-submenu]')).not.toBeNull()
    // Focus lands in the submenu's first row on open — move it back to the trigger itself, the
    // case this regression is actually about (e.g. focus never having left it in the first place,
    // since a hover-opened submenu doesn't move focus).
    ;(infoTrigger.element as HTMLElement).focus()
    infoTrigger.element.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }),
    )
    expect(document.activeElement).toBe(numbersTrigger.element)
    wrapper.unmount()
  })

  it('a category match is flattened into a plain, category-tagged row while searching', async () => {
    const wrapper = mount(DataTable, {
      props: { data: ROWS, columns: CATEGORIZED_COLS },
    })
    await openDdByLabel(wrapper, 'Sort')
    const search = wrapper.find('.dt-dd input.dt-dd-search')
    await search.setValue('Score')
    expect(wrapper.find('[data-category-name]').exists()).toBe(false) // no submenu while searching
    const row = wrapper
      .findAll('button.dt-dd-item--click')
      .find((b) => b.text().startsWith('Score'))!
    expect(row.text()).toContain('Numbers') // category shown as a tag instead

    await search.setValue('')
    expect(wrapper.findAll('[data-category-name]').map((el) => el.text())).toEqual([
      'Info▸',
      'Numbers▸',
    ]) // restored once cleared
  })
  it('removing a categorized sort while searching refocuses its flat, category-tagged row', async () => {
    const wrapper = mount(DataTable, {
      props: { data: ROWS, columns: CATEGORIZED_COLS },
      attachTo: document.body,
    })
    await openDdByLabel(wrapper, 'Sort')
    await wrapper.find('.dt-dd input.dt-dd-search').setValue('Score')
    const flatRow = () =>
      wrapper.findAll('button.dt-dd-item--click').find((b) => b.text().startsWith('Score'))
    await flatRow()!.trigger('click')
    await flushPromises()
    expect(flatRow()).toBeUndefined()
    await wrapper.find('[data-sort-key="score"] .dt-item-remove').trigger('click')
    await flushPromises()
    expect(document.activeElement).toBe(flatRow()!.element)
    wrapper.unmount()
  })
})

describe('DataTable — Group dropdown column categories', () => {
  it('renders uncategorized addable columns as plain rows and categorized ones under a submenu trigger', async () => {
    const wrapper = mount(DataTable, {
      props: { data: ROWS, columns: CATEGORIZED_COLS },
    })
    await openDdByLabel(wrapper, 'Group')
    expect(plainAddableButtons(wrapper).map((el) => el.text())).toEqual(['Id'])
    expect(wrapper.findAll('[data-category-name]').map((el) => el.text())).toEqual([
      'Info▸',
      'Numbers▸',
    ])
  })

  it('opens the submenu on click and adds a group from a row inside it', async () => {
    const wrapper = mount(DataTable, {
      props: { data: ROWS, columns: CATEGORIZED_COLS },
      attachTo: document.body,
    })
    await openDdByLabel(wrapper, 'Group')
    const trigger = triggerFor(wrapper, 'Info')
    await trigger.trigger('click')
    const submenu = document.querySelector<HTMLElement>('[data-category-submenu]')!
    const nameBtn = [...submenu.querySelectorAll('button')].find(
      (b) => b.textContent === 'Name',
    ) as HTMLButtonElement
    nameBtn.click()
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[data-group-key="name"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it('a category match is flattened into a plain, category-tagged row while searching', async () => {
    const wrapper = mount(DataTable, {
      props: { data: ROWS, columns: CATEGORIZED_COLS },
    })
    await openDdByLabel(wrapper, 'Group')
    const search = wrapper.find('.dt-dd input.dt-dd-search')
    await search.setValue('Name')
    expect(wrapper.find('[data-category-name]').exists()).toBe(false)
    const row = wrapper
      .findAll('button.dt-dd-item--click')
      .find((b) => b.text().startsWith('Name'))!
    expect(row.text()).toContain('Info')
  })

  it('an active row has a drag-handle icon and a labeled remove button', async () => {
    const wrapper = mount(DataTable, {
      props: { data: ROWS, columns: CATEGORIZED_COLS },
    })
    await openDdByLabel(wrapper, 'Group')
    await wrapper
      .findAll('button.dt-dd-item--click')
      .find((b) => b.text() === 'Id')!
      .trigger('click')
    const row = wrapper.find('[data-group-key="id"]')
    expect(row.find('.dt-dd-drag-handle').exists()).toBe(true)
    const removeBtn = row.find('.dt-item-remove')
    expect(removeBtn.attributes('title')).toBe('Remove group: Id')
    expect(removeBtn.attributes('aria-label')).toBe('Remove group: Id')
  })

  it('Enter/Space on an active row preventDefault (no click action of its own, but stops the native Space-scroll)', async () => {
    const wrapper = mount(DataTable, {
      props: { data: ROWS, columns: CATEGORIZED_COLS },
    })
    await openDdByLabel(wrapper, 'Group')
    await wrapper
      .findAll('button.dt-dd-item--click')
      .find((b) => b.text() === 'Id')!
      .trigger('click')
    const row = wrapper.find('[data-group-key="id"]')
    const spaceEvent = new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true })
    row.element.dispatchEvent(spaceEvent)
    expect(spaceEvent.defaultPrevented).toBe(true)
  })
})

describe('DataTable — Filter dropdown column categories', () => {
  const categorizedCols: ColumnDef<Row>[] = [
    { key: 'name', label: 'Name', filterable: true },
    { key: 'score', label: 'Score', type: 'number', filterable: true, category: 'Org' },
    { key: 'id', label: 'Id', type: 'number', filterable: true, category: 'Org' },
  ]

  it('starts collapsed and expands/collapses its columns on header click', async () => {
    const wrapper = mount(DataTable, {
      props: { data: ROWS, columns: categorizedCols },
    })
    await openDdByLabel(wrapper, 'Filter')
    const header = wrapper.find('[data-filter-category-header="Org"]')
    const colLabels = () =>
      wrapper.findAll('[data-filter-col-key] span:first-child').map((el) => el.text())

    expect(header.attributes('aria-expanded')).toBe('false')
    expect(colLabels()).toEqual(['Name'])

    await header.trigger('click')
    expect(wrapper.find('[data-filter-category-header="Org"]').attributes('aria-expanded')).toBe(
      'true',
    )
    expect(colLabels()).toEqual(['Name', 'Id', 'Score'])

    await wrapper.find('[data-filter-category-header="Org"]').trigger('click')
    expect(wrapper.find('[data-filter-category-header="Org"]').attributes('aria-expanded')).toBe(
      'false',
    )
    expect(colLabels()).toEqual(['Name'])
  })

  it('auto-expands a category that has an active filter when the dropdown opens', async () => {
    const wrapper = mount(DataTable, {
      props: {
        data: ROWS,
        columns: categorizedCols,
        initialViewState: { filters: { score: ['90'] } },
      },
    })
    await openDdByLabel(wrapper, 'Filter')
    const header = wrapper.find('[data-filter-category-header="Org"]')
    expect(header.attributes('aria-expanded')).toBe('true')
    expect(
      wrapper.findAll('[data-filter-col-key] span:first-child').map((el) => el.text()),
    ).toEqual(['Name', 'Score', 'Id']) // Score sorts first — active-filtered-first ordering
  })

  it('the search box also matches by category, surfacing every column filed under it', async () => {
    const wrapper = mount(DataTable, {
      props: { data: ROWS, columns: categorizedCols },
    })
    await openDdByLabel(wrapper, 'Filter')
    const search = wrapper.find('.dt-dd input.dt-dd-search')
    await search.setValue('Org')
    // The category header itself surfaces — neither Id nor Score's own label contains "Org",
    // only the category does. It's collapsed by default (no active filter), but a search match
    // forces it open regardless (see the next test) — no click needed to see the columns it
    // matched into.
    const header = wrapper.find('[data-filter-category-header="Org"]')
    expect(header.exists()).toBe(true)
    expect(header.attributes('aria-expanded')).toBe('true')
    expect(
      wrapper.findAll('[data-filter-col-key] span:first-child').map((el) => el.text()),
    ).toEqual(['Id', 'Score']) // neither label contains "Org" — only category does
  })

  it('a collapsed category with a matching column expands while searching, and reverts once cleared', async () => {
    const wrapper = mount(DataTable, {
      props: { data: ROWS, columns: categorizedCols },
    })
    await openDdByLabel(wrapper, 'Filter')
    const header = () => wrapper.find('[data-filter-category-header="Org"]')
    expect(header().attributes('aria-expanded')).toBe('false') // collapsed by default, no active filter

    const search = wrapper.find('.dt-dd input.dt-dd-search')
    await search.setValue('Score') // matches only "Score", inside the still-collapsed "Org" category
    expect(header().attributes('aria-expanded')).toBe('true')
    expect(
      wrapper.findAll('[data-filter-col-key] span:first-child').map((el) => el.text()),
    ).toEqual(['Score'])

    // Clearing the search reverts to the collapsed state — the forced-open was a search-only
    // override, not a permanent change to the stored collapse state.
    await search.setValue('')
    expect(header().attributes('aria-expanded')).toBe('false')
  })
})

// U36: the pane's column must be named by a visible row
describe('DataTable — the column the Filter pane opens on', () => {
  const categorizedCols: ColumnDef<Row>[] = [
    { key: 'name', label: 'Name', filterable: true },
    { key: 'score', label: 'Score', type: 'number', filterable: true, category: 'Org' },
    { key: 'id', label: 'Id', type: 'number', filterable: true, category: 'Org' },
  ]
  const activeRow = (wrapper: ReturnType<typeof mount>) =>
    wrapper.find('.dt-filter-col-row--active .dt-filter-col-item')

  it('reopens on the picked column with its category expanded', async () => {
    const wrapper = mount(DataTable, {
      props: { data: ROWS, columns: categorizedCols },
    })
    await openDdByLabel(wrapper, 'Filter')
    await wrapper.find('[data-filter-category-header="Org"]').trigger('click')
    await wrapper.find('[data-filter-col-key="score"]').trigger('click')
    await openDdByLabel(wrapper, 'Filter')
    await openDdByLabel(wrapper, 'Filter')
    expect(activeRow(wrapper).text()).toBe('Score')
    expect(activeRow(wrapper).attributes('aria-current')).toBe('true')
    expect(wrapper.find('.dt-range-input').exists()).toBe(true)
  })

  it('opens on a filtered column inside a category, not on an uncategorized one', async () => {
    const wrapper = mount(DataTable, {
      props: {
        data: ROWS,
        columns: categorizedCols,
        initialViewState: { rangeFilters: { score: { min: '70', max: '' } } },
      },
    })
    await openDdByLabel(wrapper, 'Filter')
    expect(activeRow(wrapper).text()).toBe('Score')
  })

  it('clears the column search on reopen, so it never hides the shown column', async () => {
    const wrapper = mount(DataTable, {
      props: { data: ROWS, columns: categorizedCols },
    })
    await openDdByLabel(wrapper, 'Filter')
    await wrapper.find('.dt-dd input.dt-dd-search').setValue('zzz')
    await openDdByLabel(wrapper, 'Filter')
    await openDdByLabel(wrapper, 'Filter')
    expect((wrapper.find('.dt-dd input.dt-dd-search').element as HTMLInputElement).value).toBe('')
    expect(activeRow(wrapper).text()).toBe('Name')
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

  function visibleLabels(wrapper: ReturnType<typeof mount>): string[] {
    return wrapper.findAll('.dt-dd-item--colrow .dt-flex1').map((el) => el.text())
  }

  it('lists every visible column in table order, not alphabetized', async () => {
    const wrapper = mount(DataTable, { props: { data: VROWS, columns: VCOLS } })
    await openDdByLabel(wrapper, 'Columns')
    expect(visibleLabels(wrapper)).toEqual(['ID', 'Name', 'Score'])
  })

  it('the × button hides a column, moving it into Available', async () => {
    const wrapper = mount(DataTable, { props: { data: VROWS, columns: VCOLS } })
    await openDdByLabel(wrapper, 'Columns')
    await wrapper.find('[data-col-row-key="id"] .dt-item-remove').trigger('click')
    expect(visibleLabels(wrapper)).toEqual(['Name', 'Score'])
    expect(wrapper.find('[data-category-name]').exists()).toBe(false)
    expect(wrapper.findAll('button.dt-dd-item--click').find((b) => b.text() === 'ID')).toBeTruthy()
  })

  it('Delete/Backspace on a focused visible row hides it, same as its × button', async () => {
    const wrapper = mount(DataTable, { props: { data: VROWS, columns: VCOLS } })
    await openDdByLabel(wrapper, 'Columns')
    await wrapper.find('[data-col-row-key="id"]').trigger('keydown', { key: 'Delete' })
    expect(visibleLabels(wrapper)).toEqual(['Name', 'Score'])
  })

  it('hiding the last visible column is a no-op (stays >= 1 visible)', async () => {
    const wrapper = mount(DataTable, { props: { data: VROWS, columns: VCOLS } })
    await openDdByLabel(wrapper, 'Columns')
    await wrapper.find('[data-col-row-key="id"] .dt-item-remove').trigger('click')
    await wrapper.find('[data-col-row-key="name"] .dt-item-remove').trigger('click')
    expect(visibleLabels(wrapper)).toEqual(['Score'])
    await wrapper.find('[data-col-row-key="score"] .dt-item-remove').trigger('click')
    expect(visibleLabels(wrapper)).toEqual(['Score']) // unchanged
  })

  it('Alt+ArrowDown on a row moves it down one visible position', async () => {
    const wrapper = mount(DataTable, { props: { data: VROWS, columns: VCOLS } })
    await openDdByLabel(wrapper, 'Columns')
    await wrapper
      .find('[data-col-row-key="id"]')
      .trigger('keydown', { key: 'ArrowDown', altKey: true })
    expect(visibleLabels(wrapper)).toEqual(['Name', 'ID', 'Score'])
  })

  it('Alt+ArrowDown skips a hidden column, reordering against the next visible one', async () => {
    const wrapper = mount(DataTable, { props: { data: VROWS, columns: VCOLS } })
    await openDdByLabel(wrapper, 'Columns')
    await wrapper.find('[data-col-row-key="name"] .dt-item-remove').trigger('click') // hide the one in between id/score
    expect(visibleLabels(wrapper)).toEqual(['ID', 'Score'])
    await wrapper
      .find('[data-col-row-key="id"]')
      .trigger('keydown', { key: 'ArrowDown', altKey: true })
    expect(visibleLabels(wrapper)).toEqual(['Score', 'ID']) // not a no-op
  })

  it('a visible row has a drag-handle icon and a labeled hide button', async () => {
    const wrapper = mount(DataTable, { props: { data: VROWS, columns: VCOLS } })
    await openDdByLabel(wrapper, 'Columns')
    const row = wrapper.find('[data-col-row-key="id"]')
    expect(row.find('.dt-dd-drag-handle').exists()).toBe(true)
    const removeBtn = row.find('.dt-item-remove')
    expect(removeBtn.attributes('title')).toBe('Hide column')
    expect(removeBtn.attributes('aria-label')).toBe('Hide column')
  })

  it('Enter/Space on a row preventDefault (no click action of its own, but stops the native Space-scroll)', async () => {
    const wrapper = mount(DataTable, { props: { data: VROWS, columns: VCOLS } })
    await openDdByLabel(wrapper, 'Columns')
    const row = wrapper.find('[data-col-row-key="id"]')
    const enterEvent = new KeyboardEvent('keydown', {
      key: 'Enter',
      bubbles: true,
      cancelable: true,
    })
    row.element.dispatchEvent(enterEvent)
    expect(enterEvent.defaultPrevented).toBe(true)
    const spaceEvent = new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true })
    row.element.dispatchEvent(spaceEvent)
    expect(spaceEvent.defaultPrevented).toBe(true)
  })

  it('Escape closes the dropdown on the first press when focus is on a row, even with a non-empty search term', async () => {
    const wrapper = mount(DataTable, {
      props: { data: VROWS, columns: VCOLS },
      attachTo: document.body,
    })
    await openDdByLabel(wrapper, 'Columns')
    const search = wrapper.find('input[data-dd-search]')
    await search.setValue('e')
    const row = wrapper.find('[data-col-row-key]')
    ;(row.element as HTMLElement).focus()
    row.element.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
    )
    await wrapper.vm.$nextTick()
    expect(wrapper.find('.dt-dd').exists()).toBe(false) // closed on the first press
    wrapper.unmount()
  })

  it('the search box has a labeled clear button, shown only once it has a value', async () => {
    const wrapper = mount(DataTable, { props: { data: VROWS, columns: VCOLS } })
    await openDdByLabel(wrapper, 'Columns')
    const search = wrapper.find('input[data-dd-search]')
    expect(wrapper.find('.dt-dd-search-clear').exists()).toBe(false)
    await search.setValue('sco')
    const clearBtn = wrapper.find('.dt-dd-search-clear')
    expect(clearBtn.exists()).toBe(true)
    expect(clearBtn.attributes('title')).toBe('Clear search')
    await clearBtn.trigger('click')
    expect((wrapper.find('input[data-dd-search]').element as HTMLInputElement).value).toBe('')
    expect(wrapper.find('.dt-dd-search-clear').exists()).toBe(false)
  })

  it('lists hidden columns as plain addable rows, in table order', async () => {
    const wrapper = mount(DataTable, { props: { data: VROWS, columns: VCOLS } })
    await openDdByLabel(wrapper, 'Columns')
    await wrapper.find('[data-col-row-key="id"] .dt-item-remove').trigger('click')
    await wrapper.find('[data-col-row-key="score"] .dt-item-remove').trigger('click')
    expect(
      wrapper.findAll('button.dt-dd-item--click:not([data-category-name])').map((b) => b.text()),
    ).toEqual(['ID', 'Score'])
  })

  it('clicking an addable row shows the column again at its original position, and refocuses its new visible row', async () => {
    const wrapper = mount(DataTable, {
      props: { data: VROWS, columns: VCOLS },
      attachTo: document.body,
    })
    await openDdByLabel(wrapper, 'Columns')
    await wrapper.find('[data-col-row-key="id"] .dt-item-remove').trigger('click')
    await wrapper
      .findAll('button.dt-dd-item--click')
      .find((b) => b.text() === 'ID')!
      .trigger('click')
    expect(visibleLabels(wrapper)).toEqual(['ID', 'Name', 'Score']) // reappears at its original position, not appended
    expect(document.activeElement).toBe(wrapper.find('[data-col-row-key="id"]').element)
    wrapper.unmount()
  })

  it('the search box stays mounted once every column is visible (no Available section, though)', async () => {
    const wrapper = mount(DataTable, { props: { data: VROWS, columns: VCOLS } })
    await openDdByLabel(wrapper, 'Columns')
    expect(wrapper.find('input[data-dd-search]').exists()).toBe(true)
    expect(wrapper.findAll('.dt-dd-section').map((el) => el.text())).not.toContain(
      'Available columns',
    )
  })

  it('categorized hidden columns collapse into a submenu trigger instead of plain rows', async () => {
    const categorized: ColumnDef<VRow>[] = [
      { key: 'id', label: 'ID' },
      { key: 'name', label: 'Name', category: 'Info' },
      { key: 'score', label: 'Score', type: 'number', category: 'Info' },
    ]
    const wrapper = mount(DataTable, { props: { data: VROWS, columns: categorized } })
    await openDdByLabel(wrapper, 'Columns')
    await wrapper.find('[data-col-row-key="name"] .dt-item-remove').trigger('click')
    await wrapper.find('[data-col-row-key="score"] .dt-item-remove').trigger('click')
    expect(wrapper.findAll('button.dt-dd-item--click:not([data-category-name])')).toHaveLength(0) // no flat addable rows
    expect(wrapper.find('[data-category-name]').text()).toContain('Info')
  })

  it('adding a categorized column from inside its submenu refocuses the new visible row', async () => {
    const categorized: ColumnDef<VRow>[] = [
      { key: 'id', label: 'ID' },
      { key: 'name', label: 'Name', category: 'Info' },
      { key: 'score', label: 'Score', type: 'number', category: 'Info' },
    ]
    const wrapper = mount(DataTable, {
      props: { data: VROWS, columns: categorized },
      attachTo: document.body,
    })
    await openDdByLabel(wrapper, 'Columns')
    await wrapper.find('[data-col-row-key="name"] .dt-item-remove').trigger('click')
    const trigger = triggerFor(wrapper, 'Info')
    await trigger.trigger('click')
    const submenu = document.querySelector<HTMLElement>('[data-category-submenu]')!
    const nameBtn = [...submenu.querySelectorAll('button')].find(
      (b) => b.textContent === 'Name',
    ) as HTMLButtonElement
    nameBtn.click()
    await wrapper.vm.$nextTick()
    expect(document.activeElement).toBe(wrapper.find('[data-col-row-key="name"]').element)
    wrapper.unmount()
  })

  it('hiding a categorized column refocuses its category submenu trigger, not a nonexistent addable row', async () => {
    const categorized: ColumnDef<VRow>[] = [
      { key: 'id', label: 'ID' },
      { key: 'name', label: 'Name', category: 'Info' },
      { key: 'score', label: 'Score', type: 'number', category: 'Info' },
    ]
    const wrapper = mount(DataTable, {
      props: { data: VROWS, columns: categorized },
      attachTo: document.body,
    })
    await openDdByLabel(wrapper, 'Columns')
    await wrapper.find('[data-col-row-key="name"] .dt-item-remove').trigger('click')
    expect(document.activeElement).toBe(triggerFor(wrapper, 'Info').element)
    wrapper.unmount()
  })

  it('search narrows both Visible and Available, matching label or category', async () => {
    const categorized: ColumnDef<VRow>[] = [
      { key: 'id', label: 'ID' },
      { key: 'name', label: 'Name', category: 'Info' },
      { key: 'score', label: 'Score', type: 'number', category: 'Info' },
    ]
    const wrapper = mount(DataTable, { props: { data: VROWS, columns: categorized } })
    await openDdByLabel(wrapper, 'Columns')
    await wrapper.find('[data-col-row-key="name"] .dt-item-remove').trigger('click')
    expect(visibleLabels(wrapper)).toEqual(['ID', 'Score'])

    await wrapper.find('input[data-dd-search]').setValue('Score')
    expect(visibleLabels(wrapper)).toEqual(['Score']) // Visible is narrowed too now
  })

  it('search keeps Available in definition order, not alphabetized', async () => {
    const cols: ColumnDef<VRow>[] = [
      { key: 'id', label: 'ID' },
      { key: 'score', label: 'Score' },
      { key: 'name', label: 'Name' },
    ]
    const wrapper = mount(DataTable, { props: { data: VROWS, columns: cols } })
    await openDdByLabel(wrapper, 'Columns')
    await wrapper.find('[data-col-row-key="score"] .dt-item-remove').trigger('click')
    await wrapper.find('[data-col-row-key="name"] .dt-item-remove').trigger('click')

    await wrapper.find('input[data-dd-search]').setValue('e')
    expect(wrapper.findAll('button.dt-dd-item--click').map((b) => b.text())).toEqual([
      'Score',
      'Name',
    ])
  })

  it('a category match is flattened into a plain, category-tagged row while searching', async () => {
    const categorized: ColumnDef<VRow>[] = [
      { key: 'id', label: 'ID' },
      { key: 'name', label: 'Name', category: 'Info' },
      { key: 'score', label: 'Score', type: 'number', category: 'Info' },
    ]
    const wrapper = mount(DataTable, { props: { data: VROWS, columns: categorized } })
    await openDdByLabel(wrapper, 'Columns')
    await wrapper.find('[data-col-row-key="name"] .dt-item-remove').trigger('click')

    const search = wrapper.find('input[data-dd-search]')
    await search.setValue('Name')
    expect(wrapper.find('[data-category-name]').exists()).toBe(false) // no submenu while searching
    const row = wrapper
      .findAll('button.dt-dd-item--click')
      .find((b) => b.text().startsWith('Name'))!
    expect(row.text()).toContain('Name')
    expect(row.text()).toContain('Info') // category shown as a tag instead

    // Clearing the search restores the collapsed submenu.
    await search.setValue('')
    expect(wrapper.find('[data-category-name]').text()).toContain('Info')
  })

  it('the search box never unmounts, even when the query matches nothing at all', async () => {
    const wrapper = mount(DataTable, { props: { data: VROWS, columns: VCOLS } })
    await openDdByLabel(wrapper, 'Columns')
    const search = wrapper.find('input[data-dd-search]')
    await search.setValue('zzzz-no-match')
    expect(wrapper.find('input[data-dd-search]').exists()).toBe(true)
    expect(visibleLabels(wrapper)).toEqual([])
  })

  it('a search hides each section heading with no matching column', async () => {
    const wrapper = mount(DataTable, { props: { data: VROWS, columns: VCOLS } })
    await openDdByLabel(wrapper, 'Columns')
    await wrapper.find('[data-col-row-key="id"] .dt-item-remove').trigger('click')
    const search = wrapper.find('input[data-dd-search]')
    const sections = () => wrapper.findAll('.dt-dd-section').map((el) => el.text())
    await search.setValue('id')
    expect(sections()).toEqual(['Available columns'])
    await search.setValue('name')
    expect(sections()).toEqual(['Visible columns'])
  })

  it("Alt+ArrowDown only swaps with the next search-matching row, leaving a filtered-out column's own position untouched", async () => {
    const cols: ColumnDef<VRow>[] = [
      { key: 'id', label: 'Foo1' },
      { key: 'name', label: 'Bar' },
      { key: 'score', label: 'Foo2', type: 'number' },
    ]
    const wrapper = mount(DataTable, { props: { data: VROWS, columns: cols } })
    await openDdByLabel(wrapper, 'Columns')
    await wrapper.find('input[data-dd-search]').setValue('Foo') // matches Foo1/Foo2, not Bar
    expect(wrapper.findAll('.dt-dd-item--colrow').map((r) => r.text())).toEqual([
      expect.stringContaining('Foo1'),
      expect.stringContaining('Foo2'),
    ])

    await wrapper
      .find('[data-col-row-key="id"]')
      .trigger('keydown', { key: 'ArrowDown', altKey: true })
    // Foo1 swaps with Foo2 (the next search-matching row) — Bar, hidden by the filter, keeps its
    // exact position in between rather than being swapped with either.
    expect(wrapper.findAll('.dt-dd-item--colrow').map((r) => r.text())).toEqual([
      expect.stringContaining('Foo2'),
      expect.stringContaining('Foo1'),
    ])
  })
})

describe('DataTable — active-bar chip click actions', () => {
  const THREE_COLS: ColumnDef<Row>[] = [
    { key: 'name', label: 'Name', filterable: true, groupable: true },
    { key: 'score', label: 'Score', type: 'number', filterable: true, groupable: true },
    { key: 'id', label: 'Id', type: 'number', groupable: true },
  ]
  function openDd(wrapper: ReturnType<typeof mount>, label: string) {
    return wrapper
      .findAll('button')
      .find((b) => b.text() === label)!
      .trigger('click')
  }

  // U6: one merged chip showed two identical × removing different things
  it('a sorted and grouped column gets a ⊞ group chip and a separate sort chip, each removing only its own', async () => {
    const wrapper = mount(DataTable, {
      props: { data: ROWS, columns: THREE_COLS },
    })
    await openDd(wrapper, 'Group')
    await wrapper
      .findAll('button.dt-dd-item--click')
      .find((el) => el.text() === 'Name')!
      .trigger('click') // auto-inserts a matching sort entry (insertGroupSort)
    await openDd(wrapper, 'Group') // close

    const bodies = () => wrapper.findAll('.dt-chip-body').map((b) => b.text())
    expect(bodies()).toEqual(['⊞ Name', '↑ Name'])
    const removeBtns = wrapper.findAll('.dt-chip-x')
    // U28: each × and the group chip say which column they act on
    expect(removeBtns[0].attributes('aria-label')).toBe('Remove group: Name')
    expect(removeBtns[1].attributes('aria-label')).toBe('Remove sort: Name')
    expect(wrapper.find('.dt-chip-body').attributes('aria-label')).toBe('Grouped by Name')
    await removeBtns[1].trigger('click')
    expect(bodies()).toEqual(['⊞ Name'])
  })

  it("clicking a sort chip body toggles that column's direction and keeps focus on it", async () => {
    const wrapper = mount(DataTable, {
      props: { data: ROWS, columns: THREE_COLS },
      attachTo: document.body,
    })
    await openDd(wrapper, 'Sort')
    await wrapper
      .findAll('button.dt-dd-item--click')
      .find((el) => el.text() === 'Name')!
      .trigger('click')
    await openDd(wrapper, 'Sort') // close

    const chipBody = wrapper.find('.dt-chip .dt-chip-body')
    expect(chipBody.text()).toContain('↑')
    ;(chipBody.element as HTMLElement).focus()
    await chipBody.trigger('click')
    expect(wrapper.find('.dt-chip .dt-chip-body').text()).toContain('↓')
    expect(document.activeElement).toBe(wrapper.find('.dt-chip .dt-chip-body').element)
  })

  it('clicking a group chip body opens the Group dropdown focused on that entry', async () => {
    const wrapper = mount(DataTable, {
      props: { data: ROWS, columns: THREE_COLS },
      attachTo: document.body,
    })
    await openDd(wrapper, 'Group')
    await wrapper
      .findAll('button.dt-dd-item--click')
      .find((el) => el.text() === 'Name')!
      .trigger('click')
    await openDd(wrapper, 'Group') // close

    expect(wrapper.find('.dt-dd').exists()).toBe(false)
    await wrapper.find('.dt-chip-body').trigger('click')
    expect(wrapper.find('.dt-dd').exists()).toBe(true)
    expect(document.activeElement).toBe(wrapper.find('.dt-dd-item--grouprow').element)
  })

  it("clicking a filter chip body opens the Filter dropdown focused on that column's detail pane", async () => {
    const wrapper = mount(DataTable, {
      props: { data: ROWS, columns: THREE_COLS },
      attachTo: document.body,
    })
    await openDd(wrapper, 'Filter')
    const nameRow = wrapper.findAll('.dt-dd-item').find((el) => el.text().startsWith('Alice'))!
    await nameRow.find('input[type="checkbox"]').trigger('click')
    await openDd(wrapper, 'Filter') // close

    expect(wrapper.find('.dt-dd').exists()).toBe(false)
    // `name` is checked-by-default (see docs/filter-dropdown.md's "Filter dropdown"): clicking Alice's
    // checkbox excludes her, rendering the danger-tinted exclude chip, not the info one.
    const chipBody = wrapper.find('.dt-chip--exclude .dt-chip-body')
    expect(chipBody.text()).toContain('Alice')
    await chipBody.trigger('click')
    expect(wrapper.find('.dt-dd').exists()).toBe(true)
    // Detail pane already shows Name's checklist (not Score's range inputs) on the very first
    // render, and the Name column button in the left pane is focused.
    expect(wrapper.find('.dt-range-input').exists()).toBe(false)
    expect(document.activeElement).toBe(
      wrapper.findAll('.dt-filter-col-item').find((el) => el.text().startsWith('Name'))!.element,
    )
  })

  it('a filter chip selects its column even when the column search hides it and its category is collapsed (U25)', async () => {
    const wrapper = mount(DataTable, {
      props: {
        data: ROWS,
        columns: [{ ...THREE_COLS[0], category: 'People' }, ...THREE_COLS.slice(1)],
        initialViewState: { filters: { name: ['Alice'] } },
      },
      attachTo: document.body,
    })
    await openDd(wrapper, 'Filter')
    await wrapper.find('[data-filter-cols] button[aria-expanded="true"]').trigger('click') // collapse People
    await wrapper.find('[data-filter-cols] input').setValue('Sco')
    await wrapper.find('[data-filter-col-key="score"]').trigger('click')
    expect(wrapper.find('[data-filter-col-key="name"]').exists()).toBe(false)

    const chipBody = wrapper.findAll('.dt-chip-body').find((el) => el.text().startsWith('Name:'))!
    await chipBody.trigger('click')
    expect((wrapper.find('[data-filter-cols] input').element as HTMLInputElement).value).toBe('')
    expect(document.activeElement).toBe(wrapper.find('[data-filter-col-key="name"]').element)
    expect(wrapper.find('.dt-range-input').exists()).toBe(false) // name's checklist, not Score's range
    wrapper.unmount()
  })
})

describe('DataTable — filter dropdown on a narrow screen (U16)', () => {
  const NARROW_COLS: ColumnDef<Row>[] = [
    { key: 'name', label: 'Name', filterable: true },
    { key: 'score', label: 'Score', type: 'number', filterable: true },
  ]
  let restore = () => {}

  // 10 ms, not 0: Vue drops a key event sent within a few ms of a menu opening
  // (docs/pitfalls.md); 5 ms already passed 80/80 runs
  const tick = () => new Promise((r) => setTimeout(r, 10))
  async function open(matches: boolean) {
    restore = stubMatchMedia(matches)
    const wrapper = mount(DataTable, {
      props: { data: ROWS, columns: NARROW_COLS },
      attachTo: document.body,
    })
    await openDdByLabel(wrapper, 'Filter')
    return wrapper
  }
  const nameBtn = (wrapper: ReturnType<typeof mount>) =>
    wrapper.findAll('.dt-filter-col-item').find((el) => el.text().startsWith('Name'))

  it('shows the column list, then one column at a time with a way back', async () => {
    const wrapper = await open(true)
    expect(wrapper.find('.dt-filter-cols').exists()).toBe(true)
    expect(wrapper.find('.dt-filter-detail').exists()).toBe(false)
    await nameBtn(wrapper)!.trigger('click')
    await tick()
    expect(wrapper.find('.dt-filter-cols').exists()).toBe(false)
    expect(wrapper.find('.dt-filter-detail').exists()).toBe(true)
    const back = wrapper.find('.dt-filter-back')
    expect(back.text()).toBe('‹ Columns · Name')
    await back.trigger('click')
    await tick()
    expect(wrapper.find('.dt-filter-detail').exists()).toBe(false)
    expect(document.activeElement).toBe(nameBtn(wrapper)!.element)
    wrapper.unmount()
    restore()
  })

  it('crosses panes with → and ←', async () => {
    const wrapper = await open(true)
    ;(nameBtn(wrapper)!.element as HTMLElement).focus()
    await nameBtn(wrapper)!.trigger('keydown', { key: 'ArrowRight' })
    await tick()
    expect(document.activeElement).toBe(
      wrapper.find('.dt-filter-detail input[data-dd-value-search]').element,
    )
    const row = wrapper.find('.dt-filter-detail input[data-value]')
    ;(row.element as HTMLElement).focus()
    await row.trigger('keydown', { key: 'ArrowLeft' })
    await tick()
    expect(wrapper.find('.dt-filter-detail').exists()).toBe(false)
    expect(document.activeElement).toBe(nameBtn(wrapper)!.element)
    wrapper.unmount()
    restore()
  })

  it('keeps both panes on a wide screen', async () => {
    const wrapper = await open(false)
    expect(wrapper.find('.dt-filter-cols').exists()).toBe(true)
    expect(wrapper.find('.dt-filter-detail').exists()).toBe(true)
    expect(wrapper.find('.dt-filter-back').exists()).toBe(false)
    wrapper.unmount()
    restore()
  })
})

describe('DataTable — group count (U42)', () => {
  it('counts the groups on every page, like the row count beside it', () => {
    const rows = ['Eng', 'HR', 'Ops', 'Sales'].map((name, id) => ({ id, name, score: id }))
    const cols: ColumnDef<Row>[] = [{ key: 'name', label: 'Name', groupable: true }]
    const wrapper = mount(DataTable, {
      props: { data: rows, columns: cols, initialViewState: { groupBy: ['name'], pageSize: 2 } },
    })
    expect(wrapper.findAll('.dt-group-row')).toHaveLength(2)
    expect(wrapper.find('.dt-stats').text()).toContain('· 4 groups')
  })
})

describe('DataTable — exclusion chip wording (U18)', () => {
  interface DeptRow {
    id: number
    dept: string
  }
  const DEPT_COLS: ColumnDef<DeptRow>[] = [{ key: 'dept', label: 'Dept', filterable: true }]
  const DEPT_ROWS: DeptRow[] = ['Eng', 'HR', 'Ops', 'Sales'].map((dept, id) => ({ id, dept }))
  function chip(excluded: string[]) {
    const wrapper = mount(DataTable, {
      props: {
        data: DEPT_ROWS,
        columns: DEPT_COLS,
        initialViewState: { excludeFilters: { dept: excluded } },
      },
    })
    const body = wrapper.findAll('.dt-chip-body').find((b) => b.text().startsWith('Dept:'))!
    return {
      text: body.text().replace(/\s+/g, ' '),
      classes: body.element.parentElement!.className,
    }
  }

  it('names the one value kept rather than the three hidden', () => {
    const { text, classes } = chip(['HR', 'Ops', 'Sales'])
    expect(text).toBe('Dept: Eng')
    expect(classes).not.toContain('dt-chip--exclude')
  })

  it('names the hidden value when fewer are hidden', () => {
    const { text, classes } = chip(['HR'])
    expect(text).toBe('Dept: ≠ HR')
    expect(classes).toContain('dt-chip--exclude')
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
  function chipText(filterModes?: Record<string, 'and' | 'or'>) {
    const wrapper = mount(DataTable, {
      props: {
        data: TAG_ROWS,
        columns: TAG_COLS,
        initialViewState: view(filterModes),
      },
    })
    return wrapper
      .findAll('.dt-chip-body')
      .find((b) => b.text().startsWith('Tags:'))!
      .text()
      .replace(/\s+/g, ' ')
  }

  it('joins the values with & in All mode, with a comma in Any mode', () => {
    expect(chipText({ tags: 'and' })).toBe('Tags: Action & RPG')
    expect(chipText()).toBe('Tags: Action, RPG')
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

  it('shows chips and checklist values as the column formats them', async () => {
    const wrapper = mount(DataTable, {
      props: {
        data: ITEMS,
        columns: ITEM_COLS,
        initialViewState: {
          filters: { code: ['ab'] },
          rangeFilters: { price: { min: '1000', max: '' } },
        },
      },
    })
    const chips = wrapper.findAll('.dt-chip-body').map((b) => b.text().replace(/\s+/g, ' '))
    expect(chips).toContain('Code: AB')
    expect(chips).toContain('Price: ≥ $1,000')
    await openDdByLabel(wrapper, 'Filter')
    await wrapper.find('[data-filter-col-key="code"]').trigger('click')
    const labels = wrapper.findAll('input[data-dd-value-row]').map((i) =>
      i.element
        .closest('label')!
        .textContent!.replace(/\d+\s*$/, '')
        .trim(),
    )
    expect(labels).toEqual(['AB', 'CD'])
  })
})

// U26: a column search matching nothing left the panel blank, or a section heading over nothing
describe('DataTable — column search with no match', () => {
  it.each(['Columns', 'Group', 'Sort', 'Filter'])('%s says no column matches', async (dropdown) => {
    const cols: ColumnDef<Row>[] = [
      { key: 'name', label: 'Name', groupable: true },
      { key: 'score', label: 'Score', type: 'number' },
    ]
    const wrapper = mount(DataTable, { props: { data: ROWS, columns: cols } })
    await wrapper
      .findAll('button')
      .find((b) => b.text() === dropdown)!
      .trigger('click')
    const search = wrapper.find('input[data-dd-search]')
    await search.setValue('zzzz')
    expect(wrapper.find('[data-dd-no-match]').text()).toBe('No matching columns')
    await search.setValue('nam')
    expect(wrapper.find('[data-dd-no-match]').exists()).toBe(false)
  })
})

describe('DataTable — filter values', () => {
  const openFilter = (wrapper: ReturnType<typeof mount>) =>
    wrapper
      .findAll('button')
      .find((b) => b.text() === 'Filter')!
      .trigger('click')

  it('reads filter checklist values only while their filter pane is open', async () => {
    let reads = 0
    // Hidden, so cell rendering doesn't read it; first filterable, so the pane opens on it
    const cols: ColumnDef<Row>[] = [
      { key: 'tag', label: 'Tag', value: (r) => (reads++, `t${r.id}`) },
      ...COLS,
    ]
    const wrapper = mount(DataTable, {
      props: {
        data: ROWS,
        columns: cols,
        initialViewState: { visibleCols: ['name'] },
      },
    })
    await wrapper.setProps({ data: ROWS.map((r) => ({ ...r })) })
    expect(reads).toBe(0)
    await openFilter(wrapper)
    expect(reads).toBeGreaterThan(0)
  })

  it('lists rows with an empty array under the emptyValue label', async () => {
    const cols: ColumnDef<Row>[] = [
      { key: 'tags', label: 'Tags', value: (r) => (r.id === 1 ? ['RPG'] : []) },
    ]
    const wrapper = mount(DataTable, {
      props: { data: ROWS, columns: cols, labels: { emptyValue: 'N/A' } },
    })
    await openFilter(wrapper)
    expect(wrapper.findAll('.dt-filter-list .dt-dd-item .dt-flex1').map((el) => el.text())).toEqual(
      ['N/A', 'RPG'],
    )
  })

  it('names the empty value of a single-value column in its chip and checklist, not an open bound', async () => {
    const cols: ColumnDef<Row>[] = [
      { key: 'status', label: 'Status', value: (r) => [null, 'Finished', 'Abandoned'][r.id - 1] },
      { key: 'rank', label: 'Rank', type: 'number', value: (r) => r.id },
    ]
    const wrapper = mount(DataTable, {
      props: {
        data: [1, 2, 3].map((id) => ({ id, name: `N${id}`, score: id })),
        columns: cols,
        initialViewState: {
          excludeFilters: { status: ['Finished', 'Abandoned'] },
          rangeFilters: { rank: { min: '', max: '2' } },
        },
      },
    })
    const chips = wrapper.findAll('.dt-chip-body')
    expect(chips.map((el) => el.text().replace(/\s+/g, ' '))).toEqual([
      'Status: (none)',
      'Rank: ≤ 2',
    ])
    await chips[0].trigger('click')
    expect(wrapper.findAll('.dt-filter-list .dt-dd-item .dt-flex1').map((el) => el.text())).toEqual(
      ['(none)', 'Abandoned', 'Finished'],
    )
    // The filter still holds the raw value: saved views and links keep working
    expect(wrapper.find('[data-dd-value-row]').attributes('data-value')).toBe('')
  })

  it('names the column of every × that removes a filter, or its key without a column', async () => {
    // One category, so the dropdown lists its columns by section
    const categorized = COLS.map((c) => ({ ...c, category: 'Stats' }))
    for (const columns of [COLS, categorized]) {
      const wrapper = mount(DataTable, {
        props: {
          data: [1, 2, 3].map((id) => ({ id, name: `N${id}`, score: id })),
          columns,
          initialViewState: {
            filters: { id: ['1'] },
            excludeFilters: { name: ['N3'] },
            rangeFilters: { score: { min: '', max: '2' } },
          },
        },
      })
      const names = (selector: string) =>
        wrapper.findAll(selector).map((el) => {
          expect(el.attributes('title')).toBe(el.attributes('aria-label'))
          return el.attributes('title')
        })
      const chips = wrapper.findAll('.dt-chip-body')
      expect(chips.map((el) => el.text().replace(/\s+/g, ' '))).toEqual([
        'id: 1',
        'Name: ≠ N3',
        'Score: ≤ 2',
      ])
      expect(names('.dt-chip-x')).toEqual([
        'Remove filter: id',
        'Remove filter: Name',
        'Remove filter: Score',
      ])
      await chips[1].trigger('click')
      expect(names('.dt-filter-col-clear')).toEqual(['Remove filter: Name', 'Remove filter: Score'])
    }
  })
})
