/// <reference lib="dom" />

/** The header row's roving set, in DOM (= visual) order; a non-sortable column's `span.dt-th-sort` isn't one. */
export const HEADER_NAV_SELECTOR = '.dt-check-cell > input, button.dt-th-sort, [data-col-menu]'

interface NavKey {
  key: string
  altKey: boolean
  ctrlKey: boolean
  metaKey: boolean
  shiftKey: boolean
}

/** The roving item a key moves to from `index`, or `null` to leave the key to the browser. */
export function planHeaderNav(e: NavKey, index: number, length: number): number | null {
  if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || length === 0) return null
  switch (e.key) {
    case 'ArrowLeft':
      return index > 0 ? index - 1 : null
    case 'ArrowRight':
      return index < length - 1 ? index + 1 : null
    // Always handled, even at an end: Firefox would scroll the page
    case 'Home':
      return 0
    case 'End':
      return length - 1
  }
  return null
}

type Part = 'select' | 'sort' | 'menu'

/**
 * Makes the header row one Tab stop: a roving tabindex over its controls, moved by Left/Right/Home/End
 * (docs/keyboard-navigation.md). Adapters must never render `tabIndex` on these controls. Returns the cleanup.
 */
export function rovingHeaderRow(row: HTMLElement): () => void {
  // By column key and part rather than node, so a re-rendered header keeps it
  let stop: { key: string; part: Part } | undefined

  const items = () => [...row.querySelectorAll<HTMLElement>(HEADER_NAV_SELECTOR)]
  const isItem = (el: EventTarget | null): el is HTMLElement =>
    el instanceof HTMLElement && row.contains(el) && el.matches(HEADER_NAV_SELECTOR)

  function identify(el: HTMLElement): { key: string; part: Part } {
    const part = el.matches('[data-col-menu]') ? 'menu' : el.matches('button') ? 'sort' : 'select'
    const key = el.closest('[data-col-key]')?.getAttribute('data-col-key') ?? ''
    return { key, part }
  }

  function normalize(): void {
    const all = items()
    let current =
      stop &&
      all.find((el) => {
        const id = identify(el)
        return id.key === stop!.key && id.part === stop!.part
      })
    if (!current) {
      current = all.find((el) => el.matches('button.dt-th-sort')) ?? all[0]
      stop = current && identify(current)
    }
    for (const el of all) {
      const tabIndex = el === current ? '0' : '-1'
      // The observer fires on every panel rebuild: write only changes
      if (el.getAttribute('tabindex') !== tabIndex) el.setAttribute('tabindex', tabIndex)
    }
  }

  function makeStop(el: HTMLElement): void {
    stop = identify(el)
    normalize()
  }

  function onKeyDown(e: KeyboardEvent): void {
    // Keys inside an open menu panel stay the panel's
    if (!isItem(e.target)) return
    const all = items()
    const next = planHeaderNav(e, all.indexOf(e.target), all.length)
    if (next === null) return
    e.preventDefault()
    makeStop(all[next]!)
    all[next]!.focus()
  }

  // Runs before the browser scrolls the focused item into view, which ignores the sticky pinned
  // cell (and Chrome's ignores scroll-padding for a partly visible item): scroll it out from under
  function onFocusIn(e: FocusEvent): void {
    if (!isItem(e.target)) return
    makeStop(e.target)
    const wrap = row.closest('.dt-table-wrap')
    const pinned = row.querySelector('.dt-pinned')
    // Only what follows the pinned cell can be under it; a column dragged before it never is
    if (!wrap || !pinned || pinned.contains(e.target)) return
    if (!(pinned.compareDocumentPosition(e.target) & Node.DOCUMENT_POSITION_FOLLOWING)) return
    const overlap = pinned.getBoundingClientRect().right - e.target.getBoundingClientRect().left
    if (overlap > 0) wrap.scrollLeft -= overlap
  }

  // Safari doesn't focus a clicked button
  function onClick(e: Event): void {
    const el =
      e.target instanceof Element ? e.target.closest<HTMLElement>(HEADER_NAV_SELECTOR) : null
    if (isItem(el)) makeStop(el)
  }

  const observer = new MutationObserver(normalize)
  observer.observe(row, { childList: true, subtree: true })
  row.addEventListener('keydown', onKeyDown)
  row.addEventListener('focusin', onFocusIn)
  // Capture: the ▾ stops its click's propagation
  row.addEventListener('click', onClick, true)
  normalize()
  return () => {
    observer.disconnect()
    row.removeEventListener('keydown', onKeyDown)
    row.removeEventListener('focusin', onFocusIn)
    row.removeEventListener('click', onClick, true)
  }
}
