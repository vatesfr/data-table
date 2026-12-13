import { describe, it, expect } from 'vitest'
import { DT_STYLES } from '../styles'

const rule = (selector: string) =>
  DT_STYLES.match(new RegExp(`(?:^|\\})${selector.replace('.', '\\.')}\\{([^}]*)\\}`, 'm'))?.[1]

describe('table tokens', () => {
  it('pads header and body cells with --dt-cell-padding, defaulting to 8px 12px', () => {
    expect(rule('.dt-th')).toContain('padding:var(--dt-cell-padding,8px 12px)')
    expect(rule('.dt-td')).toContain('padding:var(--dt-cell-padding,8px 12px)')
  })

  it('styles the header row through its own tokens, over the shared defaults', () => {
    const th = rule('.dt-th')
    expect(th).toContain('background:var(--dt-header-background,var(--color-background-tertiary')
    expect(th).toContain('color:var(--dt-header-color,var(--color-text-secondary')
    expect(th).toContain('font-weight:var(--dt-header-font-weight,var(--font-weight-medium')
    expect(th).toContain('text-transform:var(--dt-header-text-transform,none)')
    // Buttons don't inherit text-transform or color by default
    expect(rule('.dt-th-sort')).toContain('text-transform:inherit')
    expect(rule('.dt-th-menu')).toContain('color:inherit')
    // The header menu sits inside the <th>, so it would inherit the header's case
    expect(rule('.dt-th-menu-panel')).toContain('text-transform:none')
  })
})
