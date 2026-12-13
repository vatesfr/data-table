import { expect, test } from './fixtures'
import type { Locator, Page } from '@playwright/test'

// Where focus is: 'tbody', 'other', or the header control as `<column key>/<class>`
const focused = (page: Page) =>
  page.evaluate(() => {
    const el = document.activeElement
    if (el?.closest('tbody')) return 'tbody'
    if (!el?.closest('thead')) return 'other'
    return `${el.closest('th')?.getAttribute('data-col-key') ?? 'select'}/${el.className}`
  })

// The focus ring is drawn and lies inside the table's scroll area, which would clip it
async function expectVisibleRing(button: Locator) {
  const ring = await button.evaluate((el) => {
    const cs = getComputedStyle(el)
    const r = el.getBoundingClientRect()
    const w = el.closest('.dt-table-wrap')!.getBoundingClientRect()
    const out = parseFloat(cs.outlineWidth) + parseFloat(cs.outlineOffset)
    return {
      focusVisible: el.matches(':focus-visible'),
      drawn: cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0,
      inside:
        r.left - out >= w.left &&
        r.right + out <= w.right &&
        r.top - out >= w.top &&
        r.bottom + out <= w.bottom,
    }
  })
  expect(ring).toEqual({ focusVisible: true, drawn: true, inside: true })
}

test('UC04.6 the header row is one Tab stop, its buttons reached with the arrow keys', async ({
  page,
  section,
}) => {
  const dt = await section('row-selection')
  const sorts = dt.locator('thead button.dt-th-sort')
  const menus = dt.locator('thead [data-col-menu]')
  const dialog = page.getByRole('dialog')

  // Tab from the search box: one header control, the first sort button, then the rows
  await dt.getByRole('textbox', { name: 'Search…' }).focus()
  const visited: string[] = []
  for (let i = 0; i < 30 && (await focused(page)) !== 'tbody'; i++) {
    await page.keyboard.press('Tab')
    const at = await focused(page)
    if (at !== 'tbody' && at !== 'other') visited.push(at)
  }
  expect(await focused(page)).toBe('tbody')
  expect(visited).toEqual([expect.stringMatching(/\/dt-th-sort$/)])
  await page.keyboard.press('Shift+Tab')
  await expect(sorts.first()).toBeFocused()
  await expectVisibleRing(sorts.first())

  // ←/→/Home/End
  await page.keyboard.press('ArrowRight')
  await expect(menus.first()).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await expect(sorts.nth(1)).toBeFocused()
  await expectVisibleRing(sorts.nth(1))
  await page.keyboard.press('ArrowLeft')
  await expect(menus.first()).toBeFocused()
  await page.keyboard.press('End')
  await expect(menus.last()).toBeFocused()
  await page.keyboard.press('Home')
  await expect(dt.locator('thead .dt-check-cell > input')).toBeFocused()

  // Enter on a sort button sorts
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight')
  await expect(sorts.nth(1)).toBeFocused()
  const th = dt.locator('thead th[data-col-key]').nth(1)
  await expect(th).not.toHaveAttribute('aria-sort')
  await page.keyboard.press('Enter')
  await expect(th).toHaveAttribute('aria-sort', 'ascending')

  // Esc from a menu returns to its ▾
  await page.keyboard.press('ArrowRight')
  await expect(menus.nth(1)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(dialog).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(menus.nth(1)).toBeFocused()

  // Hide from a menu (its last item) keeps one stop
  await page.keyboard.press('Enter')
  await page.keyboard.press('ArrowUp')
  await expect(dialog.getByRole('button', { name: 'Hide column' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(dialog).toBeHidden()
  await expect(menus.nth(1)).toBeFocused()
  const stops = await dt
    .locator('thead')
    .evaluate(
      (el) =>
        [...el.querySelectorAll<HTMLElement>('button, input')].filter((b) => b.tabIndex === 0)
          .length,
    )
  expect(stops).toBe(1)

  // Shift+Tab from the rows returns to the remembered button, not the first
  await page.keyboard.press('ArrowRight')
  const remembered = await focused(page)
  expect(remembered).not.toBe(visited[0])
  await page.keyboard.press('Tab')
  expect(await focused(page)).toBe('tbody')
  await page.keyboard.press('Shift+Tab')
  expect(await focused(page)).toBe(remembered)
})
