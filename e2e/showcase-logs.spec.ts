import { expect, test } from './fixtures'

test('showcase logs: a saved search lands in the URL and survives a reload', async ({
  page,
  showcase,
}) => {
  const { dt, errors } = await showcase('logs')
  const levels = dt.locator('tbody tr td[data-col-key="level"]')
  await expect(levels.filter({ hasNotText: 'error' }).first()).toBeVisible()

  const errorsOnly = page.getByRole('link', { name: 'Errors only' })
  const slow = page.getByRole('link', { name: /^Slow/ })
  await expect(errorsOnly).not.toHaveAttribute('aria-current')
  // A plain click applies the view in place: the page (and its marker) survives, the URL follows
  await page.evaluate(() => ((window as unknown as { marker: number }).marker = 1))
  await errorsOnly.click()
  await expect(page).toHaveURL(/[?&]view=/)
  expect(await page.evaluate(() => (window as unknown as { marker?: number }).marker)).toBe(1)
  await expect(errorsOnly).toHaveAttribute('aria-current', 'true')
  await expect(slow).not.toHaveAttribute('aria-current')
  await expect(levels.filter({ hasNotText: 'error' })).toHaveCount(0)
  await expect(dt.locator('tbody tr.log-error')).toHaveCount(100)

  await page.reload()
  await expect(dt.locator('tbody tr.log-error')).toHaveCount(100)
  await expect(levels.filter({ hasNotText: 'error' })).toHaveCount(0)
  await expect(errorsOnly).toHaveAttribute('aria-current', 'true')

  // Every saved search is recognized as active once applied
  for (const name of ['Slow (≥ 1 s)', '5xx by service', 'Checkout errors']) {
    const link = page.getByRole('link', { name })
    await link.click()
    await expect(link).toHaveAttribute('aria-current', 'true')
    await expect(errorsOnly).not.toHaveAttribute('aria-current')
  }

  // Opening a saved search's link directly (a new tab) shows that view
  // Resolved against the page, as the browser does (goto would resolve it against baseURL)
  await page.goto(new URL((await slow.getAttribute('href'))!, page.url()).href)
  await expect(slow).toHaveAttribute('aria-current', 'true')
  await expect(errorsOnly).not.toHaveAttribute('aria-current')
  const durations = await dt.locator('tbody tr td[data-col-key="durationMs"]').allInnerTexts()
  expect(durations.length).toBeGreaterThan(0)
  for (const d of durations) expect(Number(d.replace(/\D/g, ''))).toBeGreaterThanOrEqual(1000)
  expect(errors).toEqual([])
})
