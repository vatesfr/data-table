import { describe, it, expect } from 'vitest'
import {
  encodeViewState,
  decodeViewState,
  resolveViewState,
  buildViewStateSnapshot,
  isViewClearable,
  isSameView,
  type TableViewState,
  type ViewStateSnapshotInput,
} from '../view'
import type { ColumnDefBase } from '../types'
import { encodeRawView } from './encodeRawView'

const COLS: ColumnDefBase[] = [
  { key: 'name', label: 'Name' },
  { key: 'dept', label: 'Dept' },
  { key: 'score', label: 'Score', defaultSortDir: 'desc' },
]

describe('encodeViewState / decodeViewState', () => {
  it('round-trips a full view', () => {
    const view: TableViewState = {
      visibleCols: ['name', 'dept'],
      columnOrder: ['dept', 'name', 'salary'],
      sorts: [{ key: 'salary', dir: 'desc' }],
      filters: { dept: ['Eng', 'HR'] },
      excludeFilters: { tags: ['RPG'] },
      filterModes: { tags: 'and' },
      rangeFilters: { salary: { min: '50000', max: '' } },
      groupBy: ['dept'],
      collapsedGroups: ['Eng'],
      page: 3,
      pageSize: 20,
      searchQuery: 'café',
    }
    expect(decodeViewState(encodeViewState(view))).toEqual(view)
  })

  it('round-trips fields emptied on purpose, overriding an initial view', () => {
    const view: TableViewState = {
      sorts: [],
      filters: {},
      groupBy: [],
      searchQuery: '',
      pageSize: 0,
    }
    expect(decodeViewState(encodeViewState(view))).toEqual(view)
  })

  it('round-trips an empty view', () => {
    expect(decodeViewState(encodeViewState({}))).toEqual({})
  })

  it('drops entries without values, keeping their field', () => {
    const view: TableViewState = {
      filters: { dept: [] },
      excludeFilters: { tags: [] },
      rangeFilters: { salary: { min: '', max: '' } },
    }
    expect(decodeViewState(encodeViewState(view))).toEqual({
      filters: {},
      excludeFilters: {},
      rangeFilters: {},
    })
  })

  it('round-trips both "and" and "or" filterModes entries', () => {
    const view: TableViewState = { filterModes: { tags: 'and', category: 'or' } }
    expect(decodeViewState(encodeViewState(view))).toEqual(view)
  })

  it('produces a short URL-safe string', () => {
    const encoded = encodeViewState({ sorts: [{ key: 'price', dir: 'desc' }] })
    expect(encoded).toMatch(/^[A-Za-z0-9\-_]+$/)
    expect(encoded.length).toBeLessThan(40)
  })

  // Captured from the original encoder: existing links and stored views must still decode.
  it.each<[TableViewState, string]>([
    [{ searchQuery: 'a' }, 'eyJxIjoiYSJ9'],
    [{ searchQuery: 'ab' }, 'eyJxIjoiYWIifQ'],
    [{ searchQuery: 'abc' }, 'eyJxIjoiYWJjIn0'],
    [{ searchQuery: 'café ✓ 🚀' }, 'eyJxIjoiY2Fmw6kg4pyTIPCfmoAifQ'],
    [{ searchQuery: '>?~' }, 'eyJxIjoiPj9-In0'],
    [{ searchQuery: '???' }, 'eyJxIjoiPz8_In0'],
    [
      { sorts: [{ key: 'name', dir: 'desc' }], filters: { tags: ['Ünïcode', '日本'] }, page: 3 },
      'eyJzIjpbWyJuYW1lIiwxXV0sImYiOltbInRhZ3MiLFsiw5xuw69jb2RlIiwi5pel5pysIl1dXSwicCI6M30',
    ],
  ])('encodes %j as a stable string', (view, encoded) => {
    expect(encodeViewState(view)).toBe(encoded)
    expect(decodeViewState(encoded)).toEqual(view)
  })

  it('returns undefined for malformed input', () => {
    expect(decodeViewState('not valid base64url!!!')).toBeUndefined()
    expect(decodeViewState('')).toBeUndefined()
  })
})

describe('isSameView', () => {
  const same = (a: TableViewState, b: TableViewState) => {
    // Symmetric by construction: check both ways
    expect(isSameView(b, a)).toBe(isSameView(a, b))
    return isSameView(a, b)
  }

  it('treats an undefined field as absent, but an empty field as set', () => {
    expect(same({}, {})).toBe(true)
    expect(same({ sorts: undefined }, {})).toBe(true)
    expect(same({}, { sorts: [] })).toBe(false)
    expect(same({}, { searchQuery: '' })).toBe(false)
  })

  it('ignores empty filter lists and ranges inside a set field', () => {
    expect(same({ filters: { a: [] } }, { filters: {} })).toBe(true)
    expect(same({ filters: { a: [] } }, {})).toBe(false)
    expect(same({ excludeFilters: { a: [] } }, { excludeFilters: {} })).toBe(true)
    expect(same({ rangeFilters: { a: { min: '', max: '' } } }, { rangeFilters: {} })).toBe(true)
  })

  it('ignores key order in every record field', () => {
    expect(same({ filters: { a: ['1'], b: ['2'] } }, { filters: { b: ['2'], a: ['1'] } })).toBe(
      true,
    )
    expect(
      same({ excludeFilters: { a: ['1'], b: ['2'] } }, { excludeFilters: { b: ['2'], a: ['1'] } }),
    ).toBe(true)
    expect(
      same({ filterModes: { a: 'and', b: 'or' } }, { filterModes: { b: 'or', a: 'and' } }),
    ).toBe(true)
    const r = { min: '1', max: '' }
    expect(same({ rangeFilters: { a: r, b: r } }, { rangeFilters: { b: r, a: r } })).toBe(true)
    expect(same({ filterModes: { a: 'and' } }, { filterModes: { a: 'or' } })).toBe(false)
  })

  it('compares filter values, visible columns and collapsed groups as sets', () => {
    expect(same({ filters: { a: ['1', '2'] } }, { filters: { a: ['2', '1'] } })).toBe(true)
    expect(same({ filters: { a: ['1'] } }, { filters: { a: ['1', '2'] } })).toBe(false)
    expect(same({ excludeFilters: { a: ['1', '2'] } }, { excludeFilters: { a: ['2', '1'] } })).toBe(
      true,
    )
    expect(same({ visibleCols: ['a', 'b'] }, { visibleCols: ['b', 'a'] })).toBe(true)
    expect(same({ visibleCols: ['a'] }, { visibleCols: ['a', 'b'] })).toBe(false)
    expect(same({ collapsedGroups: ['x', 'y'] }, { collapsedGroups: ['y', 'x'] })).toBe(true)
  })

  it('keeps order where it changes the table', () => {
    const asc = { key: 'a', dir: 'asc' } as const
    const desc = { key: 'b', dir: 'desc' } as const
    expect(same({ sorts: [asc, desc] }, { sorts: [desc, asc] })).toBe(false)
    expect(same({ sorts: [asc] }, { sorts: [{ key: 'a', dir: 'desc' }] })).toBe(false)
    expect(same({ groupBy: ['a', 'b'] }, { groupBy: ['b', 'a'] })).toBe(false)
    expect(same({ columnOrder: ['a', 'b'] }, { columnOrder: ['b', 'a'] })).toBe(false)
    expect(same({ sorts: [asc, desc] }, { sorts: [asc, desc] })).toBe(true)
  })

  it('compares page, page size and search', () => {
    expect(same({ page: 1 }, { page: 2 })).toBe(false)
    expect(same({ pageSize: 10 }, { pageSize: 10 })).toBe(true)
    expect(same({ searchQuery: 'a' }, { searchQuery: 'b' })).toBe(false)
  })

  it('returns false instead of throwing on malformed input (stale storage)', () => {
    const bad = { sorts: 'x' } as unknown as TableViewState
    expect(same(bad, bad)).toBe(false)
    expect(same(null as unknown as TableViewState, {})).toBe(false)
  })

  it('matches getViewState() after setViewState(view), for the showcase saved views', () => {
    // What setViewState/getViewState run, on the showcase logs and users pages' columns and views
    const columns: ColumnDefBase[] = [
      'timestamp',
      'level',
      'durationMs',
      'status',
      'service',
      'mfa',
    ].map((key) => ({ key, label: key }))
    const initialViewState: TableViewState = {
      sorts: [{ key: 'timestamp', dir: 'desc' }],
      pageSize: 100,
    }
    const errorsOnly = { excludeFilters: { level: ['debug', 'info', 'warn'] } }
    const views: TableViewState[] = [
      {},
      errorsOnly,
      { rangeFilters: { durationMs: { min: '1000', max: '' } } },
      { rangeFilters: { status: { min: '500', max: '599' } }, groupBy: ['service'] },
      { searchQuery: 'checkout', ...errorsOnly },
      { excludeFilters: { mfa: ['Yes'] } },
      { searchQuery: 'x', sorts: [] },
    ]
    for (const saved of views) {
      const resolved = resolveViewState(saved, columns, initialViewState)
      const view = buildViewStateSnapshot({ ...resolved, columns, initialViewState })
      expect(isSameView(view, saved)).toBe(true)
    }
  })
})

describe('isViewClearable', () => {
  it('is true once the view has a sort, filter, group or search apart from the initial one', () => {
    expect(isViewClearable({})).toBe(false)
    expect(isViewClearable({ visibleCols: ['name'], pageSize: 5, page: 2 })).toBe(false)
    expect(isViewClearable({ sorts: [] })).toBe(true)
    expect(isViewClearable({ rangeFilters: { score: { min: '1', max: '' } } })).toBe(true)
    expect(isViewClearable({ searchQuery: 'a' })).toBe(true)
  })
})

describe('resolveViewState', () => {
  it('defaults every field to empty when no view or initialViewState is given', () => {
    const r = resolveViewState({}, COLS)
    expect([...r.visibleCols]).toEqual(['name', 'dept', 'score'])
    expect(r.columnOrder).toEqual([])
    expect(r.sorts).toEqual([])
    expect(r.groupBy).toEqual([])
    expect(r.page).toBe(1)
    expect(r.pageSize).toBe(0)
    expect(r.searchQuery).toBe('')
  })

  it('falls back to initialViewState for a field the view omits', () => {
    const initialViewState: TableViewState = {
      visibleCols: ['name', 'score'],
      sorts: [{ key: 'score', dir: 'desc' }],
      pageSize: 20,
    }
    const r = resolveViewState({}, COLS, initialViewState)
    expect([...r.visibleCols]).toEqual(['name', 'score'])
    expect(r.sorts).toEqual([{ key: 'score', dir: 'desc' }])
    expect(r.pageSize).toBe(20)
  })

  it('lets an explicit view field win over initialViewState', () => {
    const initialViewState: TableViewState = {
      pageSize: 20,
      sorts: [{ key: 'score', dir: 'desc' }],
    }
    const r = resolveViewState(
      { pageSize: 50, sorts: [{ key: 'name', dir: 'asc' }] },
      COLS,
      initialViewState,
    )
    expect(r.pageSize).toBe(50)
    expect(r.sorts).toEqual([{ key: 'name', dir: 'asc' }])
  })

  it('falls back to all columns when initialViewState.visibleCols references stale/removed keys', () => {
    const r = resolveViewState({}, COLS, { visibleCols: ['gone'] })
    expect([...r.visibleCols]).toEqual(['name', 'dept', 'score'])
  })

  it("inserts a matching sort entry (using the column's defaultSortDir) for a groupBy column resolved from initialViewState", () => {
    const r = resolveViewState({}, COLS, { groupBy: ['score'] })
    expect(r.sorts).toEqual([{ key: 'score', dir: 'desc' }])
  })

  it('keeps an explicit initialViewState sort direction for a grouped column instead of overriding it', () => {
    const r = resolveViewState({}, COLS, {
      groupBy: ['score'],
      sorts: [{ key: 'score', dir: 'asc' }],
    })
    expect(r.sorts).toEqual([{ key: 'score', dir: 'asc' }])
  })

  it('inserts group sorts ahead of ungrouped sorts, in groupBy order', () => {
    const r = resolveViewState({}, COLS, {
      groupBy: ['dept'],
      sorts: [{ key: 'name', dir: 'asc' }],
    })
    expect(r.sorts).toEqual([
      { key: 'dept', dir: 'asc' },
      { key: 'name', dir: 'asc' },
    ])
  })

  it('does not auto-insert a group sort when view.groupBy is given explicitly', () => {
    const r = resolveViewState({ groupBy: ['score'] }, COLS)
    expect(r.sorts).toEqual([])
  })

  it('respects an explicit view.sorts alongside an explicit view.groupBy with no auto-insert', () => {
    const r = resolveViewState({ groupBy: ['score'], sorts: [{ key: 'name', dir: 'asc' }] }, COLS)
    expect(r.sorts).toEqual([{ key: 'name', dir: 'asc' }])
  })
})

describe('resolveViewState with wrongly typed input (#44)', () => {
  // Views from a hand-edited URL, stale storage or plain JS can break `TableViewState`'s types.
  const bad = (v: unknown) => v as TableViewState

  it.each([
    { filters: { name: 5 } },
    { filters: { name: 'ab' } },
    { filters: [['name', ['a']]] },
    { filters: null },
    { excludeFilters: { name: 5 } },
    { collapsedGroups: 3 },
    { visibleCols: 'x' },
    { columnOrder: 'x' },
    { groupBy: 'x' },
    { sorts: 'x' },
    { sorts: [{ key: 'name', dir: 'up' }] },
    { filterModes: { name: 'xor' } },
    { rangeFilters: { name: 5 } },
    { rangeFilters: { name: { min: 1, max: '' } } },
    { page: 'x' },
    { page: NaN },
    { pageSize: 'x' },
    { pageSize: Infinity },
    { searchQuery: 5 },
  ])('ignores %o', (view) => {
    expect(resolveViewState(bad(view), COLS)).toEqual(resolveViewState({}, COLS))
  })

  it('keeps a "__proto__" key as an ordinary entry', () => {
    const view = JSON.parse('{"rangeFilters":{"__proto__":{"min":"1","max":"2"}}}')
    const r = resolveViewState(view, COLS)
    expect(Object.getPrototypeOf(r.rangeFilters)).toBe(Object.prototype)
    expect(Object.keys(r.rangeFilters)).toEqual(['__proto__'])
  })

  it('treats a non-object view as empty', () => {
    expect(resolveViewState(bad(null), COLS)).toEqual(resolveViewState({}, COLS))
    expect(resolveViewState(bad('x'), COLS)).toEqual(resolveViewState({}, COLS))
  })

  it('falls back to initialViewState for a wrongly typed field', () => {
    const r = resolveViewState(bad({ page: 'x', groupBy: 'x' }), COLS, {
      page: 3,
      groupBy: ['score'],
    })
    expect(r.page).toBe(3)
    expect(r.groupBy).toEqual(['score'])
    expect(r.sorts).toEqual([{ key: 'score', dir: 'desc' }])
  })

  it('keeps valid fields and entries next to wrongly typed ones', () => {
    const r = resolveViewState(
      bad({
        filters: { name: 5, dept: ['a', 7] },
        sorts: [5, { key: 'name', dir: 'asc' }],
        rangeFilters: { name: null, score: { min: '1', max: '' } },
        visibleCols: ['name', 3],
        searchQuery: 'q',
        page: 'x',
      }),
      COLS,
    )
    expect(r.filters).toEqual({ dept: new Set(['a']) })
    expect(r.sorts).toEqual([{ key: 'name', dir: 'asc' }])
    expect(r.rangeFilters).toEqual({ score: { min: '1', max: '' } })
    expect(r.visibleCols).toEqual(new Set(['name']))
    expect(r.searchQuery).toBe('q')
    expect(r.page).toBe(1)
  })

  it('floors and clamps page and pageSize like setPage/setPageSize', () => {
    expect(resolveViewState({ page: 0, pageSize: -5 }, COLS)).toMatchObject({
      page: 1,
      pageSize: 0,
    })
    expect(resolveViewState({ page: 2.7, pageSize: 20.5 }, COLS)).toMatchObject({
      page: 2,
      pageSize: 20,
    })
  })

  it('ignores a wrongly typed initialViewState field', () => {
    expect(resolveViewState({}, COLS, bad({ filters: { name: 5 }, page: 'x' }))).toEqual(
      resolveViewState({}, COLS),
    )
    const input: ViewStateSnapshotInput = {
      ...resolveViewState({}, COLS),
      columns: COLS,
      initialViewState: bad({ collapsedGroups: 3 }),
    }
    expect(buildViewStateSnapshot(input)).toEqual({})
  })

  it('applies the valid fields of a decoded URL payload', () => {
    const view = decodeViewState(encodeRawView('{"f":[["name",5]],"q":"abc"}'))
    const r = resolveViewState(view!, COLS)
    expect(r.filters).toEqual({})
    expect(r.searchQuery).toBe('abc')
  })
})

describe('buildViewStateSnapshot', () => {
  function snapshotFrom(view: TableViewState, initialViewState?: TableViewState): TableViewState {
    const resolved = resolveViewState(view, COLS, initialViewState)
    const input: ViewStateSnapshotInput = { ...resolved, columns: COLS, initialViewState }
    return buildViewStateSnapshot(input)
  }

  it('omits every field for a freshly-constructed table with no initialViewState', () => {
    expect(snapshotFrom({})).toEqual({})
  })

  it('omits fields that already match a non-empty initialViewState', () => {
    const initialViewState: TableViewState = {
      visibleCols: ['name', 'score'],
      pageSize: 20,
      sorts: [{ key: 'score', dir: 'desc' }],
    }
    expect(snapshotFrom({}, initialViewState)).toEqual({})
  })

  it('reports a field once it diverges from initialViewState', () => {
    const initialViewState: TableViewState = { pageSize: 20 }
    expect(snapshotFrom({ pageSize: 50 }, initialViewState)).toEqual({ pageSize: 50 })
  })

  it('reports visibleCols only once it differs from initialViewState, not from "all columns"', () => {
    const initialViewState: TableViewState = { visibleCols: ['name', 'score'] }
    // Freshly resolved from the same initialViewState — this used to incorrectly show up in the
    // snapshot, since the pre-`initialViewState` implementation compared against every column
    // instead of the actual construction default.
    expect(snapshotFrom({}, initialViewState)).toEqual({})
    expect(snapshotFrom({ visibleCols: ['name'] }, initialViewState)).toEqual({
      visibleCols: ['name'],
    })
  })

  it('omits a groupBy-synced sort the same way whether it came from initialViewState or was written out explicitly', () => {
    const initialViewState: TableViewState = { groupBy: ['dept'] }
    const changed: TableViewState = {
      groupBy: ['dept'],
      sorts: [{ key: 'dept', dir: 'asc' }],
      page: 2,
    }
    expect(snapshotFrom(changed, initialViewState)).toEqual({ page: 2 })
  })
})
