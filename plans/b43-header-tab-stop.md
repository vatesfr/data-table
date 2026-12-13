# B43: the header row as a single Tab stop

Branch: `b43-header-tab-stop`

## Problem

Each column header is two Tab stops (sort button, ▾ menu button): from the search box, 19 Tabs reach the first row of a 9-column table (docs/backlog.md B43). Decided with the user: the whole header row is one Tab stop with a roving tabindex; Left/Right move between all header buttons in order, Home/End to first/last; the first stop is the first sort button.

Design:

- Roving set, DOM order (= visual order): select-all checkbox, each `button.dt-th-sort` (Vue's `span.dt-th-sort` for a non-sortable column is excluded, `DataTableView.vue:1746`), each `[data-col-menu]` ▾. Selector `'.dt-check-cell > input, button.dt-th-sort, [data-col-menu]'`. The open menu panel renders inside the `<th>` (`HeaderMenu.tsx:153-162`); nothing in it matches.
- The stop: on mount the first `button.dt-th-sort`, else the first item (A3: Space on a select-all reached by habit would select every row); then whichever roving item last got focus or a click (Safari doesn't focus buttons on click, K7; the click listener captures, since Vue's ▾ `@click.stop` keeps the click from bubbling to the row) — arrow, Tab, click, Escape from its menu, `keepHeaderMenuFocus`. Focus on anything else (a panel item) is ignored (K2, A2). Remembered as (column key from `th[data-col-key]` or `select` for the select-all, part sort/menu/select) so a remounted node gets it back; its item gone → first stop again, and the memory moves to it (K4).
- Keys: Left/Right one item, clamped, not prevented at an end; Home/End always move and `preventDefault` (else Firefox scrolls) (A6); modifiers ignored (Alt+Left stays Back); acts only when the key's target is a roving item, so keys inside an open panel (drill, date tree, text fields) keep working. Enter/Space sort, ▾ menu opening, panel keys, Escape back to ▾ unchanged.
- No adapter renders `tabIndex` on these controls (React `DataTableView.tsx:1500/1587`, Vue `:1716/1745`, Solid `TableBody.tsx:250/308`, `HeaderMenu.tsx:140`), so no re-render overwrites the helper; never render one there (documented). Normalize only sets an attribute when it changes: the observer also fires on every FilterPane rebuild (K3).
- A focused header button hidden under the sticky pinned cell is revealed: on `focusin`, before the browser's focus scroll, the wrap scrolls by the overlap (A1). Amended: `scroll-padding-left` alone didn't hold in Chrome (the e2e left the button 16 px under the pinned cell: a partly visible item isn't scrolled), so the JS scroll replaces it.
- No `role="grid"`/`treegrid`/`toolbar`; native `<th>`, `aria-sort`, button names stay; browse mode reaches `tabindex=-1` buttons. Arrow keys have no visual cue: an accepted trade-off, stated in the docs and the showcase's context text; no `aria-describedby`, which would be re-read on each arrow press (A4).
- No shared state is needed, so core owns it as one DOM helper called once per adapter, like `trackWrapWidth`.

## Items

1. Core `packages/core/src/headerNav.ts` (`/// <reference lib="dom" />`), exported from `internal.ts`: `HEADER_NAV_SELECTOR`; pure `planHeaderNav(e, index, length): number | null`; `rovingHeaderRow(row): () => void` (keydown on roving items: plan, `preventDefault`, move tabindex, focus; focusin and click on roving items: make the stop, remember key+part; `MutationObserver({ childList: true, subtree: true })` normalizing exactly one `tabindex="0"`, writing only changes; normalize once at start; cleanup removes listeners and observer).
   Proven by: `packages/core/src/__tests__/headerNav.test.ts` (`// @vitest-environment jsdom`), awaiting a microtask after every DOM mutation (T-B43-2): `planHeaderNav` Right/Left/Home/End, Home at 0 → 0 and End at last → last, `null` for Left at 0 and Right at last, with each modifier, for Enter/Space/Tab, one-item row; `rovingHeaderRow` initial stop on the first sort button with a select-all present, on the ▾ when no column sorts, `span.dt-th-sort` skipped; ArrowRight order select-all → sort → ▾ → next sort with `preventDefault`; Right at the last item not prevented; `.focus()` and `click` on an item make it the stop; focus and keydown on an input inside a menu panel ignored, panel checkboxes untouched; stop's `<th>` removed → first stop, memory moves (its return doesn't take the stop back); moved → ArrowLeft from it focuses its new left neighbour; replaced with same `data-col-key` → same part; select-all as stop then removed → first stop; new button `-1`; no items → no throw; after cleanup arrows do nothing.
2. Solid `components/TableBody.tsx` (vanilla inherits): `onMount(() => onCleanup(rovingHeaderRow(headerRow!)))` with the existing `headerRow` variable, since the `<tr ref>` runs before its children are inserted (K1).
   Proven by: `TableBody.test.tsx` on a selectable 3-column table with one `sortable: false` column: exactly one `tabIndex === 0` among every focusable in thead (`button, input, a[href], [tabindex]`), on the first sort button (T-B43-4); ArrowRight → next item; Home → select-all; End → last ▾; after `columns.move`, `tabIndex === 0` on the moved button (not `activeElement`, K5); after `columns.set` with new objects, same key and part; vanilla: one smoke test (single stop) (T dup).
3. React `DataTableView.tsx`: `headerRowRef` + `useEffect(() => rovingHeaderRow(ref.current!), [])` next to the `trackWrapWidth` effect.
   Proven by: the same cases in `DataTableView.test.tsx`, plus one `<StrictMode>` render where ArrowRight moves exactly one item (cleanup returned).
4. Vue `DataTableView.vue`: `ref="headerRowRef"`, start in `onMounted`, stop in `onBeforeUnmount` like `stopWrapWidth`.
   Proven by: the same cases in `DataTableView.test.ts` (fixture includes the `span.dt-th-sort` case).
5. Header menu interplay (no code change expected): Escape, Hide and Group by keep a single stop on the right ▾ whichever order the observer and `keepHeaderMenuFocus` (microtask; Vue `nextTick`, `HeaderMenu.vue:117`) run (K6).
   Proven by: `HeaderMenu` tests in Solid, React, Vue: after Escape, ▾ focused with `tabIndex === 0`; after Hide, focus on the ▾ at the same position and exactly one stop; Hide on the last column (clamp, `headerMenu.ts:72`); Group by a column without `keepVisibleWhenGrouped`; focus into the panel then an outside mousedown close → stop still the ▾ (A2); hiding, from the Columns dropdown, the stop's column while unfocused → first stop, exactly one (A5).
6. Pinned column reveal (A1).
   Proven by: e2e (phone project only, `test.skip(({ isMobile }) => !isMobile)`, titled `UC07.5 …`, UC07 step 5 extended in `docs/use-cases.md` in the same commit, since the title is step 5's) on showcase users at 390 px: End in the header, then ArrowLeft to the second column's sort button; its box doesn't intersect the pinned `<th>`'s box; nothing pinned and not scrolled → `scrollLeft` unchanged. Written first; if it doesn't reproduce, the item and test are dropped together.
7. Showcase users: remove the "Jump to rows" button, its `Limit: B43` comment, `jumpToRows`, the `.skip:not(:focus)` CSS; rewrite the page's context text with the arrow-key hint. Step 6 added to `docs/use-cases.md` UC04 in the same commit as the e2e (T-B43-3).
   Proven by: e2e `e2e/uc04-header-tab-stop.spec.ts` (`UC04.6 …`, Solid `#row-selection`, desktop and 390 px) (T-B43-1): Tab from the search box visits exactly one thead control (the first sort button) before tbody; ←/→/Home/End move; the focused button matches `:focus-visible` with a visible, unclipped outline; Enter on a sort button changes `aria-sort`; Esc from a ▾ menu returns focus to it; Hide from a menu keeps one stop; Shift+Tab from tbody returns to the remembered button, not the first (A7); `e2e/axe.spec.ts` passes; `npm run check:use-cases`.
8. Docs: `docs/keyboard-navigation.md` intro and a "Header row" section (set, stop rules, keys, why panel keys and focus are skipped, never render tabIndex on these controls, semantics and the no-cue trade-off, pinned reveal, why a core DOM helper); `docs/columns.md` Header menu keyboard bullet; B43 removed from `docs/backlog.md`; React and Vue README keyboard sections. Amended: the CHANGELOG Changed entry lands with item 2, its adapter list widened by items 3 and 4, since the changelog hook wants it with the code.
   Proven by: `npm run check:docs`.

## Dropped

- `role="grid"`/`toolbar`: grid switches screen readers into application mode for the whole table; `toolbar` isn't allowed on a `<tr>`.
- State in `TableState` plus a `planRowNav`-style plan: nothing outside the header needs header focus.
- Wrapping at the ends: the body's `planRowNav` clamps (ARIA grid convention).
- Select-all as its own Tab stop: the header would stay two stops.
- Select-all as the first stop: the user chose the first sort button.
- ArrowDown into the body, Alt+arrow column reorder: not asked; Alt+Left would override Back.
- `aria-describedby` arrow hint: re-read on every arrow press.
- The plan's first pinned e2e (Home to the select-all): it lands at scrollLeft 0 and can't fail (A1).
- `scroll-padding-left` for the pinned reveal: Chrome doesn't scroll a partly visible focused button, so it stayed 16 px under the pinned cell.

## Open questions

- Size budgets: run `node scripts/size-diff.mjs` after item 1 and ask for any raise then, with numbers, before the adapter commits.
  - Measured (all items): core internal 19,184 → 19,796 B gzip (+612, budget 19,230); adapters React +32, Vue +57, Solid +18, vanilla +19, all within budget. The core raise is its own `chore(size)` commit, first on the branch: the pre-commit size check fails every core commit without it. Awaiting approval.
