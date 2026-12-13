import { expect, test } from './fixtures'

test('UC03.5 review selected rows a search hides', async ({ page, section }) => {
  const dt = await section('row-selection')
  const names = () => dt.locator('tbody tr td:nth-child(2)').allInnerTexts()
  const tick = (name: string) => dt.getByRole('checkbox', { name: `Select row ${name}` }).click()
  const search = dt.getByRole('textbox', { name: 'Search…' })
  const chip = dt.locator('.dt-chip--selected-only')

  await tick('Alice Martin')
  await tick('Bob Chen')
  await tick('Clara Dubois')
  await search.fill('alice')
  expect(await names()).toEqual(['Alice Martin'])
  // The app's bar counts the selected rows the search hides too
  await expect(page.getByText('3 selected')).toBeVisible()

  await page.getByRole('button', { name: 'Show selected' }).click()
  expect(await names()).toEqual(['Alice Martin', 'Bob Chen', 'Clara Dubois'])
  await expect(chip).toContainText('Selected only')
  await expect(page.getByRole('button', { name: 'Show all', exact: true })).toBeVisible()

  // Unticking keeps the row listed
  await tick('Bob Chen')
  await expect(page.getByText('2 selected')).toBeVisible()
  expect(await names()).toEqual(['Alice Martin', 'Bob Chen', 'Clara Dubois'])

  // The chip's × returns to the searched view, search kept
  await chip.getByRole('button', { name: 'Show all rows' }).click()
  await expect(chip).toHaveCount(0)
  expect(await names()).toEqual(['Alice Martin'])
  await expect(search).toHaveValue('alice')

  // A search hiding every selected row leaves the bar and its toggle working
  await search.fill('zzz')
  await expect(dt.locator('.dt-tr[data-proc-idx]')).toHaveCount(0)
  await page.getByRole('button', { name: 'Show selected' }).click()
  expect(await names()).toEqual(['Alice Martin', 'Clara Dubois'])
  await page.getByRole('button', { name: 'Show all', exact: true }).click()
  await expect(dt.locator('.dt-tr[data-proc-idx]')).toHaveCount(0)
})
