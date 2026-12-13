// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { planHeaderNav, rovingHeaderRow } from '../headerNav'

const key = (
  k: string,
  mods: Partial<Record<'altKey' | 'ctrlKey' | 'metaKey' | 'shiftKey', boolean>> = {},
) => ({
  key: k,
  altKey: false,
  ctrlKey: false,
  metaKey: false,
  shiftKey: false,
  ...mods,
})

describe('planHeaderNav', () => {
  it('moves one item with Left/Right, to the ends with Home/End', () => {
    expect(planHeaderNav(key('ArrowRight'), 1, 4)).toBe(2)
    expect(planHeaderNav(key('ArrowLeft'), 1, 4)).toBe(0)
    expect(planHeaderNav(key('Home'), 2, 4)).toBe(0)
    expect(planHeaderNav(key('End'), 1, 4)).toBe(3)
  })

  it('handles Home/End already at that end, leaves Left/Right past an end to the browser', () => {
    expect(planHeaderNav(key('Home'), 0, 4)).toBe(0)
    expect(planHeaderNav(key('End'), 3, 4)).toBe(3)
    expect(planHeaderNav(key('ArrowLeft'), 0, 4)).toBeNull()
    expect(planHeaderNav(key('ArrowRight'), 3, 4)).toBeNull()
  })

  it('ignores modified keys and other keys', () => {
    for (const mod of ['altKey', 'ctrlKey', 'metaKey', 'shiftKey'] as const)
      for (const k of ['ArrowLeft', 'ArrowRight', 'Home', 'End'])
        expect(planHeaderNav(key(k, { [mod]: true }), 1, 4)).toBeNull()
    for (const k of ['Enter', ' ', 'Tab']) expect(planHeaderNav(key(k), 1, 4)).toBeNull()
  })

  it('handles a one-item row', () => {
    expect(planHeaderNav(key('ArrowLeft'), 0, 1)).toBeNull()
    expect(planHeaderNav(key('ArrowRight'), 0, 1)).toBeNull()
    expect(planHeaderNav(key('Home'), 0, 1)).toBe(0)
    expect(planHeaderNav(key('End'), 0, 1)).toBe(0)
  })
})

describe('rovingHeaderRow', () => {
  const tick = () => Promise.resolve()
  let stops: (() => void)[] = []
  afterEach(() => {
    stops.forEach((stop) => stop())
    stops = []
    document.body.innerHTML = ''
  })

  function th(colKey: string, { sortable = true, menu = true } = {}): string {
    return `<th data-col-key="${colKey}"><span class="dt-th-inner">${
      sortable
        ? `<button class="dt-th-sort">${colKey}</button>`
        : `<span class="dt-th-sort">${colKey}</span>`
    }${menu ? `<button data-col-menu>▾</button>` : ''}</span></th>`
  }

  function mount(html: string): HTMLTableRowElement {
    document.body.innerHTML = `<table><thead><tr>${html}</tr></thead></table>`
    const row = document.querySelector('tr')!
    stops.push(rovingHeaderRow(row))
    return row
  }

  const selectAll = '<th class="dt-check-cell"><input type="checkbox"></th>'
  const q = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector<T>(sel)!
  const stopsIn = (row: HTMLElement) => [...row.querySelectorAll<HTMLElement>('[tabindex="0"]')]
  const press = (el: HTMLElement, k: string) => {
    const e = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })
    el.dispatchEvent(e)
    return e
  }

  it('starts on the first sort button, not the select-all', () => {
    const row = mount(selectAll + th('a') + th('b'))
    expect(stopsIn(row)).toEqual([q('[data-col-key=a] .dt-th-sort')])
    expect(q('.dt-check-cell > input').tabIndex).toBe(-1)
    expect(row.querySelectorAll('[tabindex="-1"]')).toHaveLength(4)
  })

  it('starts on the first item when no column sorts, skipping a non-sortable label', () => {
    const row = mount(th('a', { sortable: false }) + th('b', { sortable: false }))
    expect(stopsIn(row)).toEqual([q('[data-col-key=a] [data-col-menu]')])
    expect(q('span.dt-th-sort').hasAttribute('tabindex')).toBe(false)
  })

  it('moves with ArrowRight in DOM order, focusing and preventing the default', () => {
    const row = mount(selectAll + th('a') + th('b'))
    const order = [
      q('.dt-check-cell > input'),
      q('[data-col-key=a] .dt-th-sort'),
      q('[data-col-key=a] [data-col-menu]'),
      q('[data-col-key=b] .dt-th-sort'),
    ]
    for (let i = 0; i < order.length - 1; i++) {
      expect(press(order[i]!, 'ArrowRight').defaultPrevented).toBe(true)
      expect(document.activeElement).toBe(order[i + 1])
      expect(stopsIn(row)).toEqual([order[i + 1]])
    }
  })

  it('leaves ArrowRight at the last item to the browser', () => {
    mount(th('a'))
    const last = q('[data-col-menu]')
    last.focus()
    expect(press(last, 'ArrowRight').defaultPrevented).toBe(false)
    expect(document.activeElement).toBe(last)
  })

  it('makes a focused or clicked item the stop', () => {
    const row = mount(th('a') + th('b'))
    q('[data-col-key=b] [data-col-menu]').focus()
    expect(stopsIn(row)).toEqual([q('[data-col-key=b] [data-col-menu]')])
    q('[data-col-key=a] .dt-th-sort').click()
    expect(stopsIn(row)).toEqual([q('[data-col-key=a] .dt-th-sort')])
    // Even when the item stops its click's propagation, as Vue's ▾ does
    const menu = q('[data-col-key=a] [data-col-menu]')
    menu.addEventListener('click', (e) => e.stopPropagation())
    menu.click()
    expect(stopsIn(row)).toEqual([menu])
  })

  it('ignores focus and keys inside a menu panel', async () => {
    const row = mount(th('a') + th('b'))
    const panel = document.createElement('div')
    panel.innerHTML = '<input type="text"><input type="checkbox">'
    q('[data-col-key=b] .dt-th-inner').append(panel)
    await tick()
    const [text, check] = [...panel.querySelectorAll('input')]
    text!.focus()
    expect(press(text!, 'Home').defaultPrevented).toBe(false)
    expect(document.activeElement).toBe(text)
    expect(stopsIn(row)).toEqual([q('[data-col-key=a] .dt-th-sort')])
    expect(check!.hasAttribute('tabindex')).toBe(false)
  })

  it("moves the stop to the first item when its column goes, and keeps it there when it's back", async () => {
    const row = mount(th('a') + th('b'))
    q('[data-col-key=b] .dt-th-sort').focus()
    const b = q('[data-col-key=b]')
    b.remove()
    await tick()
    expect(stopsIn(row)).toEqual([q('[data-col-key=a] .dt-th-sort')])
    row.append(b)
    await tick()
    expect(stopsIn(row)).toEqual([q('[data-col-key=a] .dt-th-sort')])
  })

  it('follows a moved column: ArrowLeft goes to its new left neighbour', async () => {
    const row = mount(th('a') + th('b') + th('c'))
    const c = q('[data-col-key=c]')
    q('[data-col-key=c] .dt-th-sort').focus()
    row.prepend(c)
    await tick()
    const cSort = q('[data-col-key=c] .dt-th-sort')
    expect(stopsIn(row)).toEqual([cSort])
    press(q('[data-col-key=a] .dt-th-sort'), 'ArrowLeft')
    expect(document.activeElement).toBe(q('[data-col-key=c] [data-col-menu]'))
  })

  it('gives a re-rendered column its part back', async () => {
    const row = mount(th('a') + th('b'))
    q('[data-col-key=b] [data-col-menu]').focus()
    q('[data-col-key=b]').outerHTML = th('b')
    await tick()
    expect(stopsIn(row)).toEqual([q('[data-col-key=b] [data-col-menu]')])
  })

  it('moves the stop to the first item when the select-all goes', async () => {
    const row = mount(selectAll + th('a'))
    q('.dt-check-cell > input').focus()
    q('.dt-check-cell').remove()
    await tick()
    expect(stopsIn(row)).toEqual([q('.dt-th-sort')])
  })

  it('gives a new button -1', async () => {
    const row = mount(th('a'))
    row.insertAdjacentHTML('beforeend', th('b'))
    await tick()
    expect(q('[data-col-key=b] .dt-th-sort').tabIndex).toBe(-1)
    expect(q('[data-col-key=b] [data-col-menu]').tabIndex).toBe(-1)
  })

  it('handles a row with no items', () => {
    expect(() => mount('<th>x</th>')).not.toThrow()
  })

  it('does nothing after cleanup', () => {
    const row = mount(th('a') + th('b'))
    stops.pop()!()
    const sort = q('[data-col-key=a] .dt-th-sort')
    expect(press(sort, 'ArrowRight').defaultPrevented).toBe(false)
    expect(stopsIn(row)).toEqual([sort])
  })

  it('keeps a focused item out from under the pinned cell, except its own', () => {
    document.body.innerHTML = `<div class="dt-table-wrap"><table><thead><tr>${th('a')}${th('b')}</tr></thead></table></div>`
    const row = document.querySelector('tr')!
    const pinned = q('[data-col-key=a]')
    pinned.classList.add('dt-pinned')
    const left = (el: HTMLElement, x: number) =>
      (el.getBoundingClientRect = () => ({ left: x, right: x + 40 }) as DOMRect)
    left(pinned, 0)
    stops.push(rovingHeaderRow(row))
    const wrap = q('.dt-table-wrap')
    wrap.scrollLeft = 100

    // Already clear of it: no scroll
    left(q('[data-col-key=b] .dt-th-sort'), 40)
    q('[data-col-key=b] .dt-th-sort').focus()
    expect(wrap.scrollLeft).toBe(100)
    // 30 px under it
    left(q('[data-col-key=b] [data-col-menu]'), 10)
    q('[data-col-key=b] [data-col-menu]').focus()
    expect(wrap.scrollLeft).toBe(70)
    // The pinned cell's own button
    left(q('[data-col-key=a] .dt-th-sort'), 0)
    q('[data-col-key=a] .dt-th-sort').focus()
    expect(wrap.scrollLeft).toBe(70)
  })

  it('leaves a focused item before the pinned cell alone', () => {
    document.body.innerHTML = `<div class="dt-table-wrap"><table><thead><tr>${th('a')}${th('b')}</tr></thead></table></div>`
    const row = document.querySelector('tr')!
    // Dragged in front of the pinned column, scrolled less than its width: fully visible
    const pinned = q('[data-col-key=b]')
    pinned.classList.add('dt-pinned')
    pinned.getBoundingClientRect = () => ({ left: 50, right: 130 }) as DOMRect
    q('[data-col-key=a] [data-col-menu]').getBoundingClientRect = () =>
      ({ left: 30, right: 45 }) as DOMRect
    stops.push(rovingHeaderRow(row))
    const wrap = q('.dt-table-wrap')
    wrap.scrollLeft = 50
    q('[data-col-key=a] [data-col-menu]').focus()
    expect(wrap.scrollLeft).toBe(50)
  })
})
