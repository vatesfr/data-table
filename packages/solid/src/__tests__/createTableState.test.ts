import { describe, it, expect, vi } from 'vitest'
import { batch, createRoot, createSignal } from 'solid-js'
import { createStore } from 'solid-js/store'
import { createTableState } from '../createTableState'
import type { ColumnDef } from '../types'

interface Row {
  id: number
  name: string
  score: number
}

const COLS: ColumnDef<Row>[] = [
  { key: 'id', label: 'ID' },
  { key: 'name', label: 'Name', filterable: true },
  { key: 'score', label: 'Score', filterable: true, type: 'number' },
]

const ROWS: Row[] = [
  { id: 1, name: 'Alice', score: 90 },
  { id: 2, name: 'Bob', score: 60 },
  { id: 3, name: 'Clara', score: 80 },
  { id: 4, name: 'David', score: 70 },
]

// Runs `fn` inside a Solid reactive root, disposing it afterward — the Solid-equivalent of
// React's renderHook: createSignal/createMemo work outside a root, but a root is what lets
// memos actually be cleaned up rather than leaking (and silences Solid's "computations created
// outside a `createRoot` will never be disposed" warning). Unlike React's `act(...)`, no
// wrapping is needed around individual state updates — Solid signals update synchronously, and
// a createMemo's getter always reflects the latest value the moment it's called, with no
// re-render to wait for.
function withRoot<T>(fn: () => T): T {
  return createRoot((dispose) => {
    const result = fn()
    dispose()
    return result
  })
}

describe('createTableState — initial state', () => {
  it('exposes all rows in processedData and selectedRows is empty', () => {
    withRoot(() => {
      const table = createTableState(ROWS, COLS)
      expect(table.processedData()).toEqual(ROWS)
      expect(table.selection.rows()).toEqual([])
    })
  })

  it('defaults to all columns visible', () => {
    withRoot(() => {
      const table = createTableState(ROWS, COLS)
      expect(table.columns.active()).toHaveLength(3)
    })
  })

  it('respects initialViewState.visibleCols', () => {
    withRoot(() => {
      const table = createTableState(ROWS, COLS, {
        initialViewState: { visibleCols: ['id', 'name'] },
      })
      expect(table.columns.active().map((c) => c.key)).toEqual(['id', 'name'])
    })
  })

  it('defaults pageSize to 0 (no pagination, all rows on one page)', () => {
    withRoot(() => {
      const table = createTableState(ROWS, COLS)
      expect(table.pagedData()).toHaveLength(4)
    })
  })

  it('respects initialViewState.pageSize', () => {
    withRoot(() => {
      const table = createTableState(ROWS, COLS, { initialViewState: { pageSize: 2 } })
      expect(table.pagedData()).toHaveLength(2)
      expect(table.pagination.numPages()).toBe(2)
    })
  })

  it('respects initialViewState.sorts', () => {
    withRoot(() => {
      const table = createTableState(ROWS, COLS, {
        initialViewState: { sorts: [{ key: 'score', dir: 'desc' }] },
      })
      expect(table.sort.entries()).toEqual([{ key: 'score', dir: 'desc' }])
    })
  })

  it('respects initialViewState.groupBy and auto-inserts a matching sort for it', () => {
    withRoot(() => {
      const table = createTableState(ROWS, COLS, { initialViewState: { groupBy: ['name'] } })
      expect(table.group.by()).toEqual(['name'])
      expect(table.sort.entries()).toEqual([{ key: 'name', dir: 'asc' }])
    })
  })

  it('page self-clamps when numPages shrinks without an explicit setPage call', () => {
    withRoot(() => {
      // e.g. a group being collapsed, or (as reproduced here) data shrinking via setData —
      // nothing calls setPage, so pagination.page must reflect the new, smaller numPages on
      // its own rather than reporting a stale out-of-range page number.
      const table = createTableState(ROWS, COLS, { initialViewState: { pageSize: 2 } })
      table.pagination.setPage(2)
      expect(table.pagination.page()).toBe(2)
      table.setData(ROWS.slice(0, 2))
      expect(table.pagination.numPages()).toBe(1)
      expect(table.pagination.page()).toBe(1)
    })
  })
})

describe('createTableState — row selection', () => {
  it('toggleRowSelection adds and removes by object identity', () => {
    withRoot(() => {
      const table = createTableState(ROWS, COLS)
      table.selection.toggle(ROWS[0])
      expect(table.selection.rows()).toEqual([ROWS[0]])
      table.selection.toggle(ROWS[0])
      expect(table.selection.rows()).toEqual([])
    })
  })

  it('selectedRows only reflects rows present in processedData', () => {
    withRoot(() => {
      const table = createTableState(ROWS, COLS)
      table.selection.toggle(ROWS[0]) // Alice
      table.selection.toggle(ROWS[1]) // Bob
      table.filter.cycleValue('name', 'Alice')
      expect(table.selection.rows()).toEqual([ROWS[0]])
      table.filter.clear()
      expect(table.selection.rows()).toEqual([ROWS[0], ROWS[1]])
    })
  })

  it('toggleSelectAll selects all when none are selected, deselects when any are', () => {
    withRoot(() => {
      const table = createTableState(ROWS, COLS)
      table.selection.toggleAll(ROWS)
      expect(table.selection.rows()).toEqual(ROWS)
      table.selection.toggleAll(ROWS)
      expect(table.selection.rows()).toEqual([])
    })
  })

  it('shift-click range selection selects the contiguous run from the anchor', () => {
    withRoot(() => {
      const table = createTableState(ROWS, COLS)
      table.selection.toggle(ROWS[0]) // anchor = Alice
      table.selection.toggle(ROWS[2], true) // shift-click Clara
      expect(table.selection.rows()).toEqual([ROWS[0], ROWS[1], ROWS[2]])
    })
  })

  it('clearSelection empties selection and resets the anchor', () => {
    withRoot(() => {
      const table = createTableState(ROWS, COLS)
      table.selection.toggle(ROWS[0])
      table.selection.clear()
      expect(table.selection.rows()).toEqual([])
    })
  })
})

describe('createTableState — clearAll', () => {
  it('returns to initialViewState, leaving nothing to persist', () => {
    withRoot(() => {
      const table = createTableState(ROWS, COLS, {
        initialViewState: { sorts: [{ key: 'name', dir: 'desc' }] },
      })
      table.sort.clear()
      table.search.setQuery('alice')
      table.clearAll()
      expect(table.sort.entries()).toEqual([{ key: 'name', dir: 'desc' }])
      expect(table.getViewState()).toEqual({})
    })
  })
})

describe('createTableState — getRowId (selection identity)', () => {
  it('without getRowId, setData with new row objects silently drops selection', () => {
    withRoot(() => {
      const table = createTableState(ROWS, COLS)
      table.selection.toggle(ROWS[0])
      expect(table.selection.rows()).toEqual([ROWS[0]])
      table.setData(ROWS.map((r) => ({ ...r })))
      expect(table.selection.rows()).toEqual([])
    })
  })

  it('with getRowId, selection survives setData producing new row objects', () => {
    withRoot(() => {
      const table = createTableState(ROWS, COLS, { getRowId: (r) => r.id })
      table.selection.toggle(ROWS[0]) // Alice, id 1
      const refetched = ROWS.map((r) => ({ ...r }))
      table.setData(refetched)
      expect(table.selection.rows()).toEqual([refetched[0]])
      // The raw selection Set itself is reconciled too, not just selectedRows' derived view.
      expect([...table.selection.all()]).toEqual([refetched[0]])
    })
  })

  it('with getRowId, focus.row follows its row across setData', () => {
    withRoot(() => {
      const getRowId = (r: Row) => r.id
      const table = createTableState(ROWS, COLS, { getRowId })
      expect(table.getRowId()).toBe(getRowId)
      table.focus.moveTo(ROWS[1])
      const refetched = ROWS.map((r) => ({ ...r }))
      table.setData(refetched)
      expect(table.focus.row()).toBe(refetched[1])
      table.setData(refetched.filter((r) => r.id !== 2))
      expect(table.focus.row()).toBeNull()
    })
  })

  it('with getRowId, shift-toggle after setData ranges from the remapped anchor', () => {
    withRoot(() => {
      const table = createTableState(ROWS, COLS, { getRowId: (r) => r.id })
      table.selection.toggle(ROWS[0])
      const refetched = ROWS.map((r) => ({ ...r }))
      table.setData(refetched)
      table.selection.toggle(refetched[2], true)
      expect(table.selection.rows()).toEqual(refetched.slice(0, 3))
    })
  })

  it('with getRowId, a row no longer present after setData is dropped from selection', () => {
    withRoot(() => {
      const table = createTableState(ROWS, COLS, { getRowId: (r) => r.id })
      table.selection.toggle(ROWS[0]) // Alice, id 1
      table.setData(ROWS.slice(1).map((r) => ({ ...r })))
      expect(table.selection.rows()).toEqual([])
    })
  })

  it('with getRowId, toggleRowSelection on a fresh-object row with a selected id deselects it', () => {
    withRoot(() => {
      const table = createTableState(ROWS, COLS, { getRowId: (r) => r.id })
      table.selection.toggle(ROWS[0]) // Alice, id 1
      const refetched = ROWS.map((r) => ({ ...r }))
      table.setData(refetched)
      table.selection.toggle(refetched[0]) // same id, different reference
      expect(table.selection.rows()).toEqual([])
    })
  })

  it('with getRowId, toggleSelectAll treats a stale-reference id as already selected', () => {
    withRoot(() => {
      const table = createTableState(ROWS, COLS, { getRowId: (r) => r.id })
      table.selection.toggle(ROWS[0]) // Alice, id 1
      const refetched = ROWS.map((r) => ({ ...r }))
      table.setData(refetched)
      table.selection.toggleAll(refetched)
      expect(table.selection.rows()).toEqual([])
    })
  })
})

describe('createTableState — sorting', () => {
  it('toggleSort cycles asc -> desc -> none', () => {
    withRoot(() => {
      const table = createTableState(ROWS, COLS)
      table.sort.toggle('score')
      expect(table.sort.entries()).toEqual([{ key: 'score', dir: 'asc' }])
      expect(table.processedData().map((r) => r.name)).toEqual(['Bob', 'David', 'Clara', 'Alice'])
      table.sort.toggle('score')
      expect(table.sort.entries()).toEqual([{ key: 'score', dir: 'desc' }])
      table.sort.toggle('score')
      expect(table.sort.entries()).toEqual([])
    })
  })

  it('replaceSort discards every other active sort', () => {
    withRoot(() => {
      const table = createTableState(ROWS, COLS)
      table.sort.toggle('name')
      table.sort.replace('score')
      expect(table.sort.entries()).toEqual([{ key: 'score', dir: 'asc' }])
    })
  })

  it('replace with a dir sets that exact sort, without cycling', () => {
    withRoot(() => {
      const table = createTableState(ROWS, COLS)
      table.sort.toggle('name')
      table.sort.replace('score', 'desc')
      table.sort.replace('score', 'desc')
      expect(table.sort.entries()).toEqual([{ key: 'score', dir: 'desc' }])
    })
  })

  it('appendOrToggleSort adds to the existing multi-sort instead of replacing it', () => {
    withRoot(() => {
      const table = createTableState(ROWS, COLS)
      table.sort.toggle('name')
      table.sort.appendOrToggle('score')
      expect(table.sort.entries().map((s) => s.key)).toEqual(['name', 'score'])
    })
  })

  it('removeSort drops a single entry from a multi-sort', () => {
    withRoot(() => {
      const table = createTableState(ROWS, COLS)
      table.sort.toggle('name')
      table.sort.appendOrToggle('score')
      table.sort.remove('name')
      expect(table.sort.entries()).toEqual([{ key: 'score', dir: 'asc' }])
    })
  })
})

describe('createTableState — filtering', () => {
  it('cycleFilterValue cycles neutral -> include -> exclude -> neutral', () => {
    withRoot(() => {
      const table = createTableState(ROWS, COLS)
      table.filter.cycleValue('name', 'Alice')
      expect(table.processedData()).toEqual([ROWS[0]])
      table.filter.cycleValue('name', 'Alice')
      expect(table.filter.exclude().name).toEqual(new Set(['Alice']))
      expect(table.processedData()).toEqual([ROWS[1], ROWS[2], ROWS[3]])
      table.filter.cycleValue('name', 'Alice')
      expect(table.processedData()).toEqual(ROWS)
    })
  })

  it('setRangeFilter narrows by min/max and resets page to 1', () => {
    withRoot(() => {
      const table = createTableState(ROWS, COLS, { initialViewState: { pageSize: 1 } })
      table.pagination.setPage(2)
      table.filter.setRange('score', 'min', '75')
      expect(table.pagination.page()).toBe(1)
      expect(table.processedData().map((r) => r.name)).toEqual(['Alice', 'Clara'])
    })
  })

  it('clearColumnFilter only clears the requested kind, not sibling filters on the same column', () => {
    withRoot(() => {
      const table = createTableState(ROWS, COLS)
      table.filter.cycleValue('name', 'Alice')
      table.filter.cycleValue('name', 'Alice') // -> exclude
      table.filter.cycleValue('name', 'Bob') // -> include
      table.filter.clearColumn('name', 'exclude')
      expect(table.filter.include().name).toEqual(new Set(['Bob']))
      expect(table.filter.exclude().name).toEqual(new Set())
    })
  })

  it('clearColumnFilter with no kind drops include, exclude and range together', () => {
    withRoot(() => {
      const table = createTableState(ROWS, COLS)
      table.filter.cycleValue('score', '90')
      table.filter.cycleValue('score', '60')
      table.filter.cycleValue('score', '60') // -> exclude
      table.filter.setRange('score', 'min', '70')
      table.filter.clearColumn('score')
      expect(table.filter.activeCount()).toBe(0)
    })
  })

  it('activeFilterCount reflects include, exclude, and range filters together', () => {
    withRoot(() => {
      const table = createTableState(ROWS, COLS)
      expect(table.filter.activeCount()).toBe(0)
      table.filter.cycleValue('name', 'Alice')
      table.filter.setRange('score', 'min', '50')
      expect(table.filter.activeCount()).toBe(2)
    })
  })
})

describe('createTableState — filter.setMode (any/all match)', () => {
  interface GameRow {
    id: number
    name: string
    tags: string[]
  }
  const GAME_COLS: ColumnDef<GameRow>[] = [
    { key: 'name', label: 'Name' },
    { key: 'tags', label: 'Tags', filterable: true },
  ]
  const GAMES: GameRow[] = [
    { id: 1, name: 'Game A', tags: ['Action', 'RPG'] },
    { id: 2, name: 'Game B', tags: ['Action', 'Adventure'] },
    { id: 3, name: 'Game C', tags: ['RPG'] },
  ]

  it('defaults to "or" (union) semantics with no override', () => {
    withRoot(() => {
      const table = createTableState(GAMES, GAME_COLS)
      table.filter.setValues('tags', ['Action', 'Adventure'], true)
      expect(table.processedData().map((r) => r.name)).toEqual(['Game A', 'Game B'])
    })
  })

  it('setMode sets a column directly to "and" (intersection) semantics', () => {
    withRoot(() => {
      const table = createTableState(GAMES, GAME_COLS)
      table.filter.setValues('tags', ['Action', 'RPG'], true)
      expect(table.processedData().map((r) => r.name)).toEqual(['Game A', 'Game B', 'Game C'])
      table.filter.setMode('tags', 'and')
      expect(table.filter.modes().tags).toBe('and')
      expect(table.processedData().map((r) => r.name)).toEqual(['Game A'])
      table.filter.setMode('tags', 'or')
      expect(table.filter.modes().tags).toBe('or')
    })
  })

  it("overrides the column's own multiMode default", () => {
    withRoot(() => {
      const cols: ColumnDef<GameRow>[] = [
        { key: 'name', label: 'Name' },
        { key: 'tags', label: 'Tags', filterable: true, multiMode: 'and' },
      ]
      const table = createTableState(GAMES, cols)
      table.filter.setValues('tags', ['Action', 'RPG'], true)
      expect(table.processedData().map((r) => r.name)).toEqual(['Game A'])
      table.filter.setMode('tags', 'or')
      expect(table.processedData().map((r) => r.name)).toEqual(['Game A', 'Game B', 'Game C'])
    })
  })

  it('filter.clear() and clearAll() reset any overridden modes', () => {
    withRoot(() => {
      const table = createTableState(GAMES, GAME_COLS)
      table.filter.setMode('tags', 'and')
      table.filter.clear()
      expect(table.filter.modes()).toEqual({})

      table.filter.setMode('tags', 'and')
      table.clearAll()
      expect(table.filter.modes()).toEqual({})
    })
  })
})

describe('createTableState — grouping', () => {
  it('toggleGroup removes the grouped column from activeColumns', () => {
    withRoot(() => {
      const table = createTableState(ROWS, COLS)
      table.group.toggle('score')
      expect(table.columns.active().map((c) => c.key)).toEqual(['id', 'name'])
      table.group.toggle('score')
      expect(table.columns.active().map((c) => c.key)).toEqual(['id', 'name', 'score'])
    })
  })

  it('keepVisibleWhenGrouped keeps a grouped column in activeColumns', () => {
    withRoot(() => {
      const COLS_WITH_KEEP: ColumnDef<Row>[] = [
        { key: 'id', label: 'ID' },
        { key: 'name', label: 'Name', keepVisibleWhenGrouped: true },
        { key: 'score', label: 'Score', type: 'number' },
      ]
      const table = createTableState(ROWS, COLS_WITH_KEEP)
      table.group.toggle('score')
      expect(table.columns.active().map((c) => c.key)).not.toContain('score')
      table.group.toggle('score')
      table.group.toggle('name')
      expect(table.columns.active().map((c) => c.key)).toContain('name')
      table.group.remove('name')
      expect(table.columns.active().map((c) => c.key)).toContain('name')
    })
  })
})

describe('createTableState — focus.moveTo', () => {
  interface DeptRow {
    id: number
    name: string
    dept: string
  }
  const DEPT_COLS: ColumnDef<DeptRow>[] = [
    { key: 'name', label: 'Name' },
    { key: 'dept', label: 'Department', groupable: true },
  ]
  const DEPT_ROWS: DeptRow[] = [
    { id: 1, name: 'Alice', dept: 'Eng' },
    { id: 2, name: 'Bob', dept: 'Eng' },
    { id: 3, name: 'Clara', dept: 'HR' },
    { id: 4, name: 'David', dept: 'HR' },
  ]

  it('starts with no focus target', () => {
    withRoot(() => {
      const table = createTableState(ROWS, COLS)
      expect(table.focus.row()).toBeNull()
      expect(table.focus.target()).toBeNull()
    })
  })

  it('sets focus.row/target to the given row', () => {
    withRoot(() => {
      const table = createTableState(ROWS, COLS)
      table.focus.moveTo(ROWS[2])
      expect(table.focus.row()).toBe(ROWS[2])
      expect(table.focus.target()).toEqual({ kind: 'row', row: ROWS[2], groupKey: null })
    })
  })

  it('is a no-op for a row not present in the current (filtered) data', () => {
    withRoot(() => {
      const table = createTableState(ROWS, COLS)
      table.focus.moveTo({ id: 999, name: 'Ghost', score: 0 })
      expect(table.focus.row()).toBeNull()
    })
  })

  it('jumps to the page containing the target row', () => {
    withRoot(() => {
      const table = createTableState(ROWS, COLS, { initialViewState: { pageSize: 1 } })
      table.focus.moveTo(ROWS[2])
      expect(table.pagination.page()).toBe(3)
      expect(table.focus.row()).toBe(ROWS[2])
    })
  })

  it('force-expands a collapsed group containing the target row', () => {
    withRoot(() => {
      const table = createTableState(DEPT_ROWS, DEPT_COLS, { defaultGroupsCollapsed: true })
      table.group.toggle('dept')
      // Both groups start collapsed
      expect(table.pagedData()).toEqual([])
      table.focus.moveTo(DEPT_ROWS[2])
      expect(table.focus.row()).toBe(DEPT_ROWS[2])
      expect(table.pagedData()).toContain(DEPT_ROWS[2])
    })
  })

  it('setTarget sets an arbitrary VisibleItem, including a group header', () => {
    withRoot(() => {
      const table = createTableState(DEPT_ROWS, DEPT_COLS)
      table.group.toggle('dept')
      table.focus.setTarget({ kind: 'group', key: 'Eng' })
      expect(table.focus.target()).toEqual({ kind: 'group', key: 'Eng' })
      expect(table.focus.row()).toBeNull()
    })
  })
})

describe('createTableState — search', () => {
  it('setSearchQuery narrows processedData and resets page to 1', () => {
    withRoot(() => {
      const table = createTableState(ROWS, COLS, { initialViewState: { pageSize: 1 } })
      table.pagination.setPage(2)
      table.search.setQuery('ali')
      expect(table.pagination.page()).toBe(1)
      expect(table.processedData()).toEqual([ROWS[0]])
    })
  })
})

describe('createTableState — clearAll', () => {
  it('resets sorts, filters, groupBy, and search together', () => {
    withRoot(() => {
      const table = createTableState(ROWS, COLS)
      table.sort.toggle('score')
      table.filter.cycleValue('name', 'Alice')
      table.group.toggle('name')
      table.search.setQuery('a')
      table.clearAll()
      expect(table.sort.entries()).toEqual([])
      expect(table.filter.include()).toEqual({})
      expect(table.group.by()).toEqual([])
      expect(table.search.query()).toBe('')
      expect(table.processedData()).toEqual(ROWS)
    })
  })
})

describe('createTableState — view state persistence', () => {
  it('getViewState/setViewState round-trips a non-default view', () => {
    withRoot(() => {
      const table = createTableState(ROWS, COLS)
      table.sort.toggle('score')
      table.filter.cycleValue('name', 'Alice')
      table.search.setQuery('a')
      const view = table.getViewState()

      const table2 = createTableState(ROWS, COLS)
      table2.setViewState(view)
      expect(table2.sort.entries()).toEqual([{ key: 'score', dir: 'asc' }])
      expect(table2.filter.include().name).toEqual(new Set(['Alice']))
      expect(table2.search.query()).toBe('a')
    })
  })

  it('getViewState omits fields that are at their default', () => {
    withRoot(() => {
      const table = createTableState(ROWS, COLS)
      expect(table.getViewState()).toEqual({})
    })
  })

  it('setViewState({}) restores initialViewState instead of clearing to empty (GitHub issue #20)', () => {
    withRoot(() => {
      const table = createTableState(ROWS, COLS, {
        initialViewState: { sorts: [{ key: 'score', dir: 'desc' }] },
      })
      table.sort.toggle('name') // diverge from the construction default
      expect(table.sort.entries()).not.toEqual([{ key: 'score', dir: 'desc' }])
      table.setViewState({})
      expect(table.sort.entries()).toEqual([{ key: 'score', dir: 'desc' }])
      expect(table.getViewState()).toEqual({})
    })
  })

  it('round-trips an overridden filter mode via getViewState/setViewState', () => {
    withRoot(() => {
      const table = createTableState(ROWS, COLS)
      table.filter.setMode('name', 'and')
      const view = table.getViewState()
      expect(view.filterModes).toEqual({ name: 'and' })

      const table2 = createTableState(ROWS, COLS)
      table2.setViewState(view)
      expect(table2.filter.modes()).toEqual({ name: 'and' })
    })
  })
})

describe('createTableState — setData/setColumns (no consumer render loop)', () => {
  it('setData updates processedData reactively', () => {
    withRoot(() => {
      const table = createTableState(ROWS, COLS)
      const more = [...ROWS, { id: 5, name: 'Eve', score: 100 }]
      table.setData(more)
      expect(table.processedData()).toEqual(more)
    })
  })

  it('setColumns updates activeColumns reactively', () => {
    withRoot(() => {
      const table = createTableState(ROWS, COLS)
      table.columns.set([{ key: 'id', label: 'ID' }])
      expect(table.columns.active().map((c) => c.key)).toEqual(['id'])
    })
  })

  it('setColumns with a fully disjoint key set keeps every new column visible, instead of filtering all of them out', () => {
    withRoot(() => {
      const table = createTableState(ROWS, COLS)
      const newCols: ColumnDef<Row>[] = [
        { key: 'sku', label: 'SKU' },
        { key: 'qty', label: 'Qty', type: 'number' },
      ]
      table.columns.set(newCols)
      expect(table.columns.active().map((c) => c.key)).toEqual(['sku', 'qty'])
    })
  })

  it("setColumns preserves an existing column's hidden state and defaults a genuinely new column to visible", () => {
    withRoot(() => {
      const table = createTableState(ROWS, COLS)
      table.columns.toggleVisibility('score') // hide it
      table.columns.set([...COLS, { key: 'extra', label: 'Extra' }])
      expect(table.columns.active().map((c) => c.key)).toEqual(['id', 'name', 'extra'])
    })
  })
})

describe('createTableState — columns.moveVisibleBy', () => {
  it('skips a hidden column between two visible ones (see moveVisibleColumnBy, core)', () => {
    withRoot(() => {
      const table = createTableState(ROWS, COLS) // id, name, score
      table.columns.toggleVisibility('name') // hide the one in between
      expect(table.columns.active().map((c) => c.key)).toEqual(['id', 'score'])
      table.columns.moveVisibleBy('id', 1)
      // 'id' swapped past hidden 'name' straight to 'score' — visibly reordered, not a no-op.
      expect(table.columns.active().map((c) => c.key)).toEqual(['score', 'id'])
      // 'name' kept its own exact slot, unaffected by reordering around it.
      table.columns.toggleVisibility('name')
      expect(table.columns.ordered().map((c) => c.key)).toEqual(['score', 'name', 'id'])
    })
  })
})

describe('createTableState — sort stays off the search/filter path', () => {
  it('re-sorts on a sort or data change, not on a search or filter change', () => {
    const compare = vi.fn((a: unknown, b: unknown) => Number(a) - Number(b))
    const cols: ColumnDef<Row>[] = COLS.map((c) => (c.key === 'score' ? { ...c, compare } : c))
    // Outside withRoot so writes flush synchronously, see the data-accessor test below
    const [rows, setRows] = createSignal(ROWS)
    let table!: ReturnType<typeof createTableState<Row>>
    let dispose!: () => void
    createRoot((d) => {
      dispose = d
      table = createTableState(rows, cols)
    })
    table.sort.toggle('score')
    expect(compare).toHaveBeenCalled()

    compare.mockClear()
    table.search.setQuery('a')
    table.filter.toggleAll('name', ['Alice', 'Clara'])
    expect(table.processedData().map((r) => r.name)).toEqual(['Clara', 'Alice'])
    expect(compare).not.toHaveBeenCalled()

    setRows([...ROWS])
    expect(compare).toHaveBeenCalled()
    dispose()
  })
})

describe('createTableState — search stays off the filter path', () => {
  it('re-runs the search on a query change, not on a filter change', () => {
    withRoot(() => {
      // Only the search reads `id`: not sorted, not filtered
      const id = vi.fn((r: Row) => r.id)
      const cols: ColumnDef<Row>[] = COLS.map((c) => (c.key === 'id' ? { ...c, value: id } : c))
      const table = createTableState(ROWS, cols)
      table.search.setQuery('a')
      expect(id).toHaveBeenCalled()

      id.mockClear()
      table.filter.toggleAll('name', ['Alice', 'Clara'])
      expect(table.processedData().map((r) => r.name)).toEqual(['Alice', 'Clara'])
      expect(id).not.toHaveBeenCalled()
    })
  })
})

describe('createTableState — an active search sees reactive changes', () => {
  // Outside withRoot so writes flush synchronously, see the data-accessor tests below
  it('matches a store row edited in place', () => {
    const [rows, setRows] = createStore(ROWS.map((r) => ({ ...r })))
    let table!: ReturnType<typeof createTableState<Row>>
    let dispose!: () => void
    createRoot((d) => {
      dispose = d
      table = createTableState(() => rows, COLS)
    })
    table.search.setQuery('zed')
    expect(table.processedData()).toEqual([])
    setRows(1, 'name', 'Zed')
    expect(table.processedData().map((r) => r.id)).toEqual([2])
    dispose()
  })

  it("matches once a column's value reads a changed signal", () => {
    const [suffix, setSuffix] = createSignal('')
    const cols: ColumnDef<Row>[] = COLS.map((c) =>
      c.key === 'name' ? { ...c, value: (r: Row) => r.name + suffix() } : c,
    )
    let table!: ReturnType<typeof createTableState<Row>>
    let dispose!: () => void
    createRoot((d) => {
      dispose = d
      table = createTableState(ROWS, cols)
    })
    table.search.setQuery('bob!')
    expect(table.processedData()).toEqual([])
    setSuffix('!')
    expect(table.processedData().map((r) => r.id)).toEqual([2])
    dispose()
  })
})

describe('createTableState — accessor inputs for data/columns', () => {
  it('tracks a data accessor reactively, with no explicit setData call needed', () => {
    // Deliberately not using withRoot here: mutating the signal from *inside* the same
    // createRoot call that constructs the table would nest it inside that call's own still-open
    // update transaction, where Solid defers a render effect's re-run rather than flushing it
    // synchronously (only pure computations — memos — flush synchronously while nested; this is
    // exactly the "createMemo's getter always reflects the latest value" guarantee this file's
    // own top comment describes, which does not extend to effects). Mutating after the root's
    // own initial setup call has already returned — as any real, later signal write from an
    // event handler naturally would — flushes synchronously instead, so this is the realistic
    // shape rather than a workaround.
    const [rows, setRows] = createSignal(ROWS)
    let table!: ReturnType<typeof createTableState<Row>>
    let dispose!: () => void
    createRoot((d) => {
      dispose = d
      table = createTableState(rows, COLS)
    })
    expect(table.processedData()).toEqual(ROWS)
    const more = [...ROWS, { id: 5, name: 'Eve', score: 100 }]
    setRows(more)
    expect(table.processedData()).toEqual(more)
    dispose()
  })

  it('tracks a columns accessor reactively, reconciling visibleCols the same way setColumns does', () => {
    const [cols, setCols] = createSignal<ColumnDef<Row>[]>(COLS)
    let table!: ReturnType<typeof createTableState<Row>>
    let dispose!: () => void
    createRoot((d) => {
      dispose = d
      table = createTableState(ROWS, cols)
    })
    expect(table.columns.active()).toHaveLength(3)
    setCols([{ key: 'sku', label: 'SKU' }])
    expect(table.columns.active().map((c) => c.key)).toEqual(['sku'])
    dispose()
  })

  it('a plain array argument is a one-time initial value, not tracked afterward', () => {
    withRoot(() => {
      // Passing ROWS directly (not an accessor) is exactly today's existing behavior: mutating
      // it externally has no effect on the table, since it was only ever read once at construction.
      const table = createTableState(ROWS, COLS)
      const externalCopy = [...ROWS]
      externalCopy.push({ id: 5, name: 'Eve', score: 100 })
      expect(table.processedData()).toEqual(ROWS)
    })
  })
})

describe('createTableState — accessor input for options (labels/defaultGroupsCollapsed/getRowId stay live)', () => {
  it('a plain options object is captured once, matching pre-existing behavior', () => {
    withRoot(() => {
      const table = createTableState(ROWS, COLS, { labels: { rowCount: () => 'frozen' } })
      expect(table.labels().rowCount(0, 0)).toBe('frozen')
    })
  })

  it('tracks labels reactively when options is given as an Accessor', () => {
    const [labels, setLabels] = createSignal({ rowCount: (): string => 'v1' })
    let table!: ReturnType<typeof createTableState<Row>>
    let dispose!: () => void
    createRoot((d) => {
      dispose = d
      table = createTableState(ROWS, COLS, () => ({ labels: labels() }))
    })
    expect(table.labels().rowCount(0, 0)).toBe('v1')
    setLabels({ rowCount: () => 'v2' })
    expect(table.labels().rowCount(0, 0)).toBe('v2')
    dispose()
  })

  it('tracks defaultGroupsCollapsed reactively when options is given as an Accessor', () => {
    const [defaultGroupsCollapsed, setDefaultGroupsCollapsed] = createSignal(true)
    let table!: ReturnType<typeof createTableState<Row>>
    let dispose!: () => void
    createRoot((d) => {
      dispose = d
      table = createTableState(ROWS, COLS, () => ({
        defaultGroupsCollapsed: defaultGroupsCollapsed(),
      }))
    })
    expect(table.group.defaultCollapsed()).toBe(true)
    setDefaultGroupsCollapsed(false)
    expect(table.group.defaultCollapsed()).toBe(false)
    dispose()
  })

  it('tracks getRowId reactively when options is given as an Accessor', () => {
    const [getRowId, setGetRowId] = createSignal<((row: Row) => string | number) | undefined>(
      undefined,
    )
    let table!: ReturnType<typeof createTableState<Row>>
    let dispose!: () => void
    createRoot((d) => {
      dispose = d
      table = createTableState(ROWS, COLS, () => ({ getRowId: getRowId() }))
    })
    // Without getRowId, selection tracks by object identity — a fresh object with the same `id`
    // does not count as already selected.
    table.selection.toggle(ROWS[0])
    expect(table.selection.rows()).toEqual([ROWS[0]])
    setGetRowId(() => (row: Row) => row.id)
    // Now that getRowId is live, toggling a *different* object sharing id 1 is recognized as the
    // same row and deselects it instead of adding a second entry.
    table.selection.toggle({ ...ROWS[0] })
    expect(table.selection.rows()).toEqual([])
    dispose()
  })
})

describe('createTableState — filter.selectedOnly', () => {
  const SO_ROWS: Row[] = [
    ...ROWS,
    { id: 5, name: 'Eve', score: 50 },
    { id: 6, name: 'Finn', score: 95 },
  ]
  const FIVE = SO_ROWS.slice(0, 5)
  const names = (rows: Row[]) => rows.map((r) => r.name)
  // Five selected rows, a filter hiding two of them (Bob, Eve), then selected only on
  const setup = (options?: Parameters<typeof createTableState<Row>>[2]) => {
    const table = createTableState(SO_ROWS, COLS, options)
    table.selection.setAll(FIVE)
    table.filter.setRange('score', 'min', '65')
    table.filter.setSelectedOnly(true)
    return table
  }

  it('lists every selected row, skipping filters while keeping their state', () => {
    withRoot(() => {
      const table = setup()
      expect(table.filter.selectedOnly()).toBe(true)
      expect(table.processedData()).toEqual(FIVE)
      expect(table.filter.ranges().score).toEqual({ min: '65', max: '' })
      expect(table.filter.activeCount()).toBe(1)
    })
  })

  it('keeps an unticked row listed, and turning it off restores the filtered view', () => {
    withRoot(() => {
      const table = setup()
      table.selection.toggle(SO_ROWS[1])
      expect(table.processedData()).toEqual(FIVE)
      expect(table.selection.rows()).toEqual(FIVE.filter((r) => r.id !== 2))
      table.filter.setSelectedOnly(false)
      expect(names(table.processedData())).toEqual(['Alice', 'Clara', 'David', 'Finn'])
    })
  })

  it('adds a row selected while on', () => {
    withRoot(() => {
      const table = setup()
      table.selection.toggle(SO_ROWS[5])
      expect(table.processedData()).toEqual(SO_ROWS)
    })
  })

  it('is a no-op with an empty selection', () => {
    withRoot(() => {
      const table = createTableState(SO_ROWS, COLS)
      table.filter.setSelectedOnly(true)
      expect(table.filter.selectedOnly()).toBe(false)
      expect(table.processedData()).toEqual(SO_ROWS)
    })
  })

  it('is a no-op when no selected row is in the data', () => {
    withRoot(() => {
      const table = createTableState(SO_ROWS, COLS)
      table.selection.setAll(FIVE)
      table.setData(SO_ROWS.map((r) => ({ ...r })))
      table.filter.setSelectedOnly(true)
      expect(table.filter.selectedOnly()).toBe(false)
    })
  })

  it('is a no-op when already on: the snapshot is kept', () => {
    withRoot(() => {
      const table = setup()
      table.selection.toggle(SO_ROWS[1])
      table.filter.setSelectedOnly(true)
      expect(table.processedData()).toEqual(FIVE)
    })
  })

  it('turns on from a selection made in the same batch', () => {
    withRoot(() => {
      const table = createTableState(SO_ROWS, COLS)
      batch(() => {
        table.selection.toggleAll(FIVE)
        table.filter.setSelectedOnly(true)
      })
      expect(table.filter.selectedOnly()).toBe(true)
      expect(table.processedData()).toEqual(FIVE)
    })
  })

  it('off then on in the same batch ends on, with a fresh snapshot', () => {
    withRoot(() => {
      const table = setup()
      table.selection.toggle(SO_ROWS[1])
      batch(() => {
        table.filter.setSelectedOnly(false)
        table.filter.setSelectedOnly(true)
      })
      expect(table.filter.selectedOnly()).toBe(true)
      expect(table.processedData()).toEqual(FIVE.filter((r) => r.id !== 2))
    })
  })

  // Accessors of `table.filter`; every other function is an edit that must turn selected only off
  const FILTER_READS = ['include', 'exclude', 'ranges', 'modes', 'activeCount', 'selectedOnly']
  // Each edit, and a check that it applied, from a score ≥ 65 range and Alice excluded
  type Table = ReturnType<typeof setup>
  const FILTER_EDITS: Record<string, [(t: Table) => void, (t: Table) => void]> = {
    setMode: [
      (t) => t.filter.setMode('name', 'and'),
      (t) => expect(t.filter.modes().name).toBe('and'),
    ],
    toggleAll: [
      (t) => t.filter.toggleAll('score', ['90', '60']),
      (t) => expect(t.filter.include().score).toEqual(new Set(['90', '60'])),
    ],
    setValues: [
      (t) => t.filter.setValues('score', ['90'], true),
      (t) => expect(t.filter.include().score).toEqual(new Set(['90'])),
    ],
    cycleValue: [
      (t) => t.filter.cycleValue('score', '90'),
      (t) => expect(t.filter.include().score).toEqual(new Set(['90'])),
    ],
    clearExcludeValues: [
      (t) => t.filter.clearExcludeValues('name', ['Alice']),
      (t) => expect(t.filter.exclude().name ?? new Set()).toEqual(new Set()),
    ],
    setExcludeValues: [
      (t) => t.filter.setExcludeValues('score', ['90'], true),
      (t) => expect(t.filter.exclude().score).toEqual(new Set(['90'])),
    ],
    toggleExcludeAll: [
      (t) => t.filter.toggleExcludeAll('score', ['90', '60']),
      (t) => expect(t.filter.exclude().score).toEqual(new Set(['90', '60'])),
    ],
    setRange: [
      (t) => t.filter.setRange('score', 'min', '70'),
      (t) => expect(t.filter.ranges().score).toEqual({ min: '70', max: '' }),
    ],
    clearColumn: [
      (t) => t.filter.clearColumn('score'),
      (t) => expect(t.filter.activeCount()).toBe(1), // Alice's exclusion left
    ],
    clear: [(t) => t.filter.clear(), (t) => expect(t.filter.activeCount()).toBe(0)],
  }

  it('lists every filter edit below', () => {
    withRoot(() => {
      const table = createTableState(SO_ROWS, COLS)
      const edits = Object.keys(table.filter).filter(
        (k) => !FILTER_READS.includes(k) && k !== 'setSelectedOnly',
      )
      expect(edits.sort()).toEqual(Object.keys(FILTER_EDITS).sort())
    })
  })

  it.each(Object.entries(FILTER_EDITS))(
    'filter.%s turns it off and applies its edit',
    (_, [edit, applied]) => {
      withRoot(() => {
        const table = setup()
        table.filter.setExcludeValues('name', ['Alice'], true)
        table.filter.setSelectedOnly(true)
        edit(table)
        expect(table.filter.selectedOnly()).toBe(false)
        applied(table)
      })
    },
  )

  it.each([
    ['search.setQuery', (t: ReturnType<typeof setup>) => t.search.setQuery('a')],
    ['clearAll', (t: ReturnType<typeof setup>) => t.clearAll()],
    ['setViewState', (t: ReturnType<typeof setup>) => t.setViewState({})],
  ])('%s turns it off', (_, edit) => {
    withRoot(() => {
      const table = setup()
      edit(table)
      expect(table.filter.selectedOnly()).toBe(false)
    })
  })

  it.each([
    ['sort.toggle', (t: ReturnType<typeof setup>) => t.sort.toggle('score')],
    ['group.toggle', (t: ReturnType<typeof setup>) => t.group.toggle('name')],
    ['pagination.setPage', (t: ReturnType<typeof setup>) => t.pagination.setPage(1)],
    ['pagination.setPageSize', (t: ReturnType<typeof setup>) => t.pagination.setPageSize(2)],
    ['columns.move', (t: ReturnType<typeof setup>) => t.columns.move('id', 'name', true)],
    ['columns.toggleVisibility', (t: ReturnType<typeof setup>) => t.columns.toggleVisibility('id')],
    ['selection.toggle', (t: ReturnType<typeof setup>) => t.selection.toggle(SO_ROWS[0])],
    ['selection.toggleAll', (t: ReturnType<typeof setup>) => t.selection.toggleAll(FIVE)],
    ['selection.setAll', (t: ReturnType<typeof setup>) => t.selection.setAll([])],
    ['selection.clear', (t: ReturnType<typeof setup>) => t.selection.clear()],
    [
      'setData with getRowId',
      (t: ReturnType<typeof setup>) => t.setData(SO_ROWS.map((r) => ({ ...r }))),
    ],
  ])('%s keeps it on', (_, edit) => {
    withRoot(() => {
      const table = setup({ getRowId: (r) => r.id })
      edit(table)
      expect(table.filter.selectedOnly()).toBe(true)
      expect(table.processedData()).toHaveLength(5)
    })
  })

  it('goes to page 1 and back to the earlier view state otherwise', () => {
    withRoot(() => {
      const table = createTableState(SO_ROWS, COLS, { initialViewState: { pageSize: 2 } })
      table.selection.setAll(FIVE)
      table.filter.setRange('score', 'min', '65')
      table.pagination.setPage(2)
      const before = table.getViewState()
      expect(before.page).toBe(2)
      table.filter.setSelectedOnly(true)
      expect(table.getViewState()).toEqual({ ...before, page: undefined })
      table.filter.setSelectedOnly(false)
      expect(table.getViewState()).toEqual({ ...before, page: undefined })
    })
  })

  it('with getRowId, follows a refresh: kept ids remapped, deleted ones dropped, none left → off', () => {
    withRoot(() => {
      const table = setup({ getRowId: (r) => r.id })
      table.selection.toggle(SO_ROWS[1]) // unticked, still listed
      const refetched = SO_ROWS.map((r) => ({ ...r }))
      table.setData(refetched)
      expect(table.processedData()).toEqual(refetched.slice(0, 5))
      table.setData(refetched.filter((r) => r.id !== 2))
      expect(names(table.processedData())).toEqual(['Alice', 'Clara', 'David', 'Eve'])
      table.setData(refetched.slice(5))
      expect(table.filter.selectedOnly()).toBe(false)
      expect(names(table.processedData())).toEqual(['Finn'])
    })
  })

  it('without getRowId, a refresh with new row objects turns it off', () => {
    withRoot(() => {
      const table = setup()
      table.setData(SO_ROWS.map((r) => ({ ...r })))
      expect(table.filter.selectedOnly()).toBe(false)
    })
  })

  it('a shift-click range untick and the header select-all keep rows listed', () => {
    withRoot(() => {
      const table = setup()
      table.selection.toggle(SO_ROWS[0])
      table.selection.toggle(SO_ROWS[2], true)
      expect(table.selection.rows()).toEqual(SO_ROWS.slice(3, 5))
      table.selection.toggleAll(table.processedData())
      expect(table.selection.rows()).toEqual([])
      expect(table.processedData()).toEqual(FIVE)
    })
  })

  it('grouping groups the listed rows and leaves collapsed groups alone', () => {
    withRoot(() => {
      const table = createTableState(SO_ROWS, COLS, { defaultGroupsCollapsed: false })
      table.group.toggle('name')
      table.group.toggleCollapse('Finn')
      const collapsed = table.group.collapsed()
      table.selection.setAll(FIVE)
      table.filter.setSelectedOnly(true)
      const groups = table.visibleItems().filter((i) => i.kind === 'group')
      expect(groups).toHaveLength(5)
      expect(table.group.collapsed()).toBe(collapsed)
    })
  })
})
