import { SHOWCASE_URL, expect, test } from './fixtures'
import type { Locator, Page } from '@playwright/test'

test.skip(({ isMobile }) => !isMobile, 'phone only')

const pageScrollsSideways = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)

async function expectInViewport(page: Page, locator: Locator) {
  const box = (await locator.boundingBox())!
  const { width } = page.viewportSize()!
  expect(box.x).toBeGreaterThanOrEqual(0)
  expect(box.x + box.width).toBeLessThanOrEqual(width)
}

test('UC07.1-4 on a phone', async ({ page, section }) => {
  const dt = await section('full-table')

  // 1. Search, then Filter: the dropdown fits and both panes are reachable
  await dt.getByRole('textbox', { name: 'Search…' }).fill('a')
  await dt.getByRole('button', { name: 'Filter', exact: true }).tap()
  const panel = page.locator('.dt-dd').first()
  await expectInViewport(page, panel)
  const cols = page.locator('[data-filter-cols]')
  await cols.getByRole('button', { name: 'Name', exact: true }).tap()
  await expect(cols).toBeHidden()
  await page.locator('[data-filter-detail]').getByRole('checkbox', { name: 'Alice Martin' }).tap()
  await page.locator('[data-filter-back]').tap()
  await expect(cols).toBeVisible()
  await expectInViewport(page, panel)
  await page.keyboard.press('Escape')
  await expect(dt.locator('.dt-active-bar').getByRole('button', { name: /^Name: / })).toBeVisible()

  // 2. Sort from the Sort dropdown
  await dt.getByRole('button', { name: 'Sort', exact: true }).tap()
  await expectInViewport(page, page.locator('.dt-dd').first())
  await page.locator('.dt-dd').first().getByRole('button', { name: 'Name', exact: true }).tap()
  await page.keyboard.press('Escape')
  await expect(dt.locator('.dt-active-bar').getByRole('button', { name: /^↑ Name/ })).toBeVisible()

  // 3. The table scrolls sideways in its own area, not the page
  expect(await pageScrollsSideways(page)).toBe(false)
  const wrap = dt.locator('.dt-table-wrap')
  expect(await wrap.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true)
  await wrap.evaluate((el) => el.scrollBy(200, 0))
  expect(await wrap.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0)
  expect(await pageScrollsSideways(page)).toBe(false)

  // 4. Select a few rows by tapping
  const sel = await section('row-selection')
  const boxes = sel.locator('tbody').getByRole('checkbox')
  await boxes.nth(0).tap()
  await boxes.nth(2).tap()
  await expect(boxes.nth(0)).toBeChecked()
  await expect(boxes.nth(1)).not.toBeChecked()
  await expect(boxes.nth(2)).toBeChecked()
})

test('UC07.1 on a phone: the Filter dropdown has equal side gutters', async ({ page, section }) => {
  const dt = await section('full-table')
  await dt.getByRole('button', { name: 'Filter', exact: true }).tap()
  const box = (await page.locator('.dt-dd').first().boundingBox())!
  const right = page.viewportSize()!.width - box.x - box.width
  expect(Math.abs(box.x - right)).toBeLessThanOrEqual(1)
})

test('UC07.5 on a phone: the pinned Name column stays in view while the table scrolls sideways', async ({
  page,
  section,
}) => {
  const dt = await section('full-table')
  const wrap = dt.locator('.dt-table-wrap')
  await wrap.evaluate((el) => el.scrollBy(200, 0))
  expect(await wrap.evaluate((el) => el.scrollLeft)).toBe(200)
  const wrapX = (await wrap.boundingBox())!.x
  const name = (await dt.locator('tbody td[data-col-key="name"]').first().boundingBox())!
  expect(Math.abs(name.x - wrapX)).toBeLessThanOrEqual(1) // wrap border
  // The next column scrolled under it
  const next = dt.locator('tbody td[data-col-key="name"] + td').first()
  expect((await next.boundingBox())!.x).toBeLessThan(name.x + name.width)

  // The pinned header's menu paints above the pinned body cells
  await dt.getByRole('button', { name: /^Name options/ }).tap()
  const menu = (await page.getByRole('dialog', { name: 'Name options' }).boundingBox())!
  const onTop = await page.evaluate(
    ([x, y]) => !!document.elementFromPoint(x, y)?.closest('[role=dialog]'),
    [menu.x + 4, menu.y + menu.height - 4],
  )
  expect(onTop).toBe(true)
})

test('UC07.5 on a phone: a header button reached with the arrow keys is not hidden under the pinned column', async ({
  page,
  showcase,
}) => {
  const { dt } = await showcase('users')
  const wrap = dt.locator('.dt-table-wrap')
  const scrollLeft = () => wrap.evaluate((el) => el.scrollLeft)
  // Scrolled, a button already clear of the pinned cell: no scroll
  await wrap.evaluate((el) => el.scrollBy(100, 0))
  const pinned = (await dt.locator('thead th.dt-pinned').boundingBox())!
  const clear = dt.locator('thead th[data-col-key]:nth-child(4) button.dt-th-sort')
  expect((await clear.boundingBox())!.x).toBeGreaterThanOrEqual(pinned.x + pinned.width)
  await clear.focus()
  expect(await scrollLeft()).toBe(100)

  await page.keyboard.press('End')
  expect(await scrollLeft()).toBeGreaterThan(100)
  const second = dt.locator('thead th[data-col-key]:nth-child(3) button.dt-th-sort')
  for (let i = 0; i < 20 && !(await second.evaluate((el) => el === document.activeElement)); i++)
    await page.keyboard.press('ArrowLeft')
  await expect(second).toBeFocused()
  const stuck = (await dt.locator('thead th.dt-pinned').boundingBox())!
  const button = (await second.boundingBox())!
  expect(button.x).toBeGreaterThanOrEqual(stuck.x + stuck.width)
})

test('UC07.5 on a phone: a header button left of the pinned column is not scrolled back', async ({
  page,
  showcase,
}) => {
  await showcase('users')
  // Role dragged in front of the pinned User column
  // The encoded view (base64 of compact JSON), no padding nor +/ to escape here
  const view = btoa(JSON.stringify({ o: ['role', 'name'] }))
  await page.goto(`${SHOWCASE_URL}/users/?view=${view}`)
  const dt = page.locator('.dt').first()
  await expect(dt.locator('thead th[data-col-key]').first()).toHaveAttribute('data-col-key', 'role')
  const wrap = dt.locator('.dt-table-wrap')
  await wrap.evaluate((el) => el.scrollBy(30, 0))
  const roleMenu = dt.getByRole('button', { name: /^Role options/ })
  const box = (await roleMenu.boundingBox())!
  const wrapBox = (await wrap.boundingBox())!
  expect(box.x).toBeGreaterThanOrEqual(wrapBox.x)
  // Reached by ArrowLeft from the pinned column's sort button
  await dt.locator('thead th.dt-pinned button.dt-th-sort').focus()
  await page.keyboard.press('ArrowLeft')
  await expect(roleMenu).toBeFocused()
  expect(await wrap.evaluate((el) => el.scrollLeft)).toBe(30)
})

test('UC11.2 on a phone: a header menu filters in place, within the screen', async ({
  page,
  section,
}) => {
  const dt = await section('full-table')
  await dt.getByRole('button', { name: /^Skills options/ }).tap()
  const menu = page.getByRole('dialog', { name: 'Skills options' })
  await menu.getByRole('button', { name: /Filter/ }).tap()
  // The pane replaces the menu's items, back row focused so no keyboard pops up yet
  await expect(menu.getByRole('button', { name: '‹ Skills' })).toBeFocused()
  await expectInViewport(page, menu)
  await menu.getByRole('button', { name: 'All', exact: true }).tap()
  await menu.getByRole('button', { name: '‹ Skills' }).tap()
  await expect(menu.getByRole('button', { name: 'Hide column' })).toBeVisible()
})

test('#39 on a phone: toolbarEnd comes before the search line on a phone, not after it', async ({
  page,
  section,
}) => {
  const dt = await section('persisted-table')
  const end = (await dt.locator('.dt-toolbar-end').boundingBox())!
  const search = (await dt.getByRole('textbox', { name: 'Search…' }).boundingBox())!
  expect(end.y + end.height).toBeLessThanOrEqual(search.y)
  await expectInViewport(page, dt.locator('.dt-toolbar-end'))
})

test('U21 on a phone: tapping a checkbox cell beside the box selects the row', async ({
  section,
}) => {
  const sel = await section('row-selection')
  const box = sel.locator('tbody').getByRole('checkbox').first()
  const cell = sel.locator('tbody td').first()
  const b = (await cell.boundingBox())!
  expect(Math.min(b.width, b.height)).toBeGreaterThanOrEqual(24)
  await cell.tap({ position: { x: 3, y: 3 } })
  await expect(box).toBeChecked()
})

test('U20 on a phone: opening a toolbar dropdown leaves the keyboard down', async ({
  page,
  section,
}) => {
  const dt = await section('full-table')
  for (const name of ['Columns', 'Sort', 'Filter']) {
    await dt.getByRole('button', { name, exact: true }).tap()
    const focused = await page.evaluate(() => ({
      text: document.activeElement?.matches('input[type="text"], input:not([type])'),
      inPanel: !!document.activeElement?.closest('.dt-dd'),
    }))
    expect(focused, name).toEqual({ text: false, inPanel: true })
    await page.keyboard.press('Escape')
  }
})

test.describe('at 320 px', () => {
  test.use({ viewport: { width: 320, height: 640 } })

  test('UC07.1 at 320 px: the toolbar, end slot included, fits without side-scrolling the page', async ({
    page,
    section,
  }) => {
    const dt = await section('persisted-table')
    expect(await pageScrollsSideways(page)).toBe(false)
    await expectInViewport(page, dt.getByRole('textbox', { name: 'Search…' }))
    await expectInViewport(page, dt.locator('.dt-toolbar-end'))
  })
})
