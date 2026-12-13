import { expect, test } from './fixtures'

test('B49 a column width is a minimum, even when the columns overflow the scroll area', async ({
  section,
}) => {
  const dt = await section('full-table')
  // Rendered vs declared width of every header that declares one
  const widths = await dt
    .locator('th[data-col-key]')
    .evaluateAll((ths) =>
      ths
        .filter((th) => (th as HTMLElement).style.width)
        .map((th) => [
          parseFloat((th as HTMLElement).style.width),
          th.getBoundingClientRect().width,
        ]),
    )
  expect(widths.length).toBeGreaterThan(3)
  // Their sum overflows even the desktop viewport, so automatic layout would shrink them
  expect(widths.reduce((sum, [declared]) => sum + declared, 0)).toBeGreaterThan(
    await dt.locator('.dt-table-wrap').evaluate((el) => el.clientWidth),
  )
  for (const [declared, rendered] of widths) expect(rendered).toBeGreaterThanOrEqual(declared - 0.5)
})
