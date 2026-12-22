/// <reference lib="dom" />
// DOM-typed like dropdownDomUtils.ts (see its top comment)
import { computeMenuPosition, viewportWidth } from './dropdownDomUtils'

// The header ▾ menu's shared logic (see docs/columns.md's "Header menu"); adapters only render it.

export type HeaderMenuItem = 'filter' | 'clear' | 'group' | 'ungroup' | 'hide'

/** Each item's 16×16 outline icon path, stroked in the text color, and its label key */
export const HEADER_MENU_ITEMS: Record<
  HeaderMenuItem,
  {
    icon: string
    label: 'filter' | 'clearColumnFilter' | 'groupByColumn' | 'ungroupColumn' | 'hideColumn'
  }
> = {
  filter: { icon: 'M2 3h12l-4.5 5.5V13l-3-1.5V8.5z', label: 'filter' },
  clear: { icon: 'M2 3h12l-4.5 5.5V13l-3-1.5V8.5zM2.5 2.5l11 11', label: 'clearColumnFilter' },
  group: {
    icon: 'M2.5 2.5h4v4h-4zM9.5 2.5h4v4h-4zM2.5 9.5h4v4h-4zM9.5 9.5h4v4h-4z',
    label: 'groupByColumn',
  },
  ungroup: {
    icon: 'M2.5 2.5h4v4h-4zM9.5 2.5h4v4h-4zM2.5 9.5h4v4h-4zM9.5 9.5h4v4h-4zM1.5 1.5l13 13',
    label: 'ungroupColumn',
  },
  hide: {
    icon: 'M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8zM10 8a2 2 0 1 1-4 0 2 2 0 0 1 4 0zM2.5 2.5l11 11',
    label: 'hideColumn',
  },
}

/** The ▾ trigger's chevron, same 16×16 stroked grid as the item icons */
export const HEADER_MENU_TRIGGER_ICON = 'M4 6l4 4 4-4'

type GroupableColumn = { key: string; groupable?: boolean; keepVisibleWhenGrouped?: boolean }

/**
 * Whether the Group dropdown and header menu offer grouping by `col`, given the keys of the
 * active (shown, ungrouped) columns: never when grouping it would leave no column to show.
 */
export function canGroupBy(col: GroupableColumn, activeKeys: string[]): boolean {
  if (col.groupable === false) return false
  return col.keepVisibleWhenGrouped === true || activeKeys.some((k) => k !== col.key)
}

/** The items `col`'s menu offers, in order; empty means the header gets no ▾ button */
export function getHeaderMenuItems(
  col: GroupableColumn & { filterable?: boolean },
  groupBy: string[],
  visibleColumnCount: number,
  filtered: boolean,
): HeaderMenuItem[] {
  const items: HeaderMenuItem[] = []
  if (col.filterable !== false) items.push('filter')
  if (filtered) items.push('clear')
  // Only a `keepVisibleWhenGrouped` column still has a header (and so this menu) once grouped
  if (groupBy.includes(col.key)) items.push('ungroup')
  // `col` is one of the visible columns, so canGroupBy reduces to the count
  else if (col.groupable !== false && (col.keepVisibleWhenGrouped || visibleColumnCount > 1))
    items.push('group')
  if (visibleColumnCount > 1) items.push('hide')
  return items
}

/** Index ↑/↓ (wrapping), Home or End moves to in a list of `length` items; null for other keys */
export function moveMenuIndex(key: string, index: number, length: number): number | null {
  if (key === 'Home') return 0
  if (key === 'End') return length - 1
  if (key === 'ArrowDown') return (index + 1) % length
  if (key === 'ArrowUp') return (index - 1 + length) % length
  return null
}

/**
 * Remembers `trigger`'s position among its header row's ▾ buttons; the returned function, called
 * after an action (Hide, Group by) removed that header, focuses the button now at that position.
 */
export function keepHeaderMenuFocus(trigger: HTMLElement): () => void {
  const row = trigger.closest('tr')
  const buttons = () => Array.from(row?.querySelectorAll<HTMLElement>('[data-col-menu]') ?? [])
  const index = buttons().indexOf(trigger)
  return () => {
    if (trigger.isConnected) return
    const next = buttons()
    next[Math.min(index, next.length - 1)]?.focus()
  }
}

/**
 * Calls `close` on a mousedown outside the menu and its trigger, or on a scroll outside the menu
 * that moved the trigger (a fixed menu doesn't follow it); returns the function removing those
 * listeners. Scroll events arrive after the scroll, so one that brought the trigger into view
 * just before opening (on click or focus) would otherwise close the menu it opened.
 */
export function onMenuDismiss(
  trigger: () => Element | null | undefined,
  menu: () => Element | null | undefined,
  close: () => void,
): () => void {
  const pos = () => {
    const r = trigger()?.getBoundingClientRect()
    return `${r?.left},${r?.top}`
  }
  const at = pos()
  const outside = (e: Event) => {
    const scroll = e.type === 'scroll'
    if ([menu(), scroll ? null : trigger()].some((el) => el?.contains(e.target as Node))) return
    if (!scroll || pos() !== at) close()
  }
  document.addEventListener('mousedown', outside)
  window.addEventListener('scroll', outside, true)
  return () => {
    document.removeEventListener('mousedown', outside)
    window.removeEventListener('scroll', outside, true)
  }
}

/** `menu`'s fixed `left`/`top` under `trigger`, kept inside the viewport */
export function placeMenu(trigger: Element, menu: Element): { left: number; top: number } {
  const rect = menu.getBoundingClientRect()
  return computeMenuPosition(
    trigger.getBoundingClientRect(),
    { width: rect.width, height: rect.height },
    viewportWidth(),
    window.innerHeight,
  )
}
