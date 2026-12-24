import { describe, expect, it } from 'vitest'

import { inkDirection } from '@/lib/ink'

const go = (from: string, to: string) => inkDirection(new URL(from, 'https://x.test'), new URL(to, 'https://x.test'))

describe('the way the ink crosses the screen', () => {
  it('goes down into a page and up out of it', () => {
    expect(go('/en/fatwas', '/en/fatwas/12')).toBe('down')
    expect(go('/en/fatwas/12', '/en/fatwas')).toBe('up')
    expect(go('/en/fatwas', '/en/calendar')).toBe('down')
  })
  it('turns pages and months in order', () => {
    expect(go('/en/fatwas', '/en/fatwas?page=2')).toBe('next')
    expect(go('/en/fatwas?page=2', '/en/fatwas')).toBe('prev')
    expect(go('/ar/calendar?month=2026-12', '/ar/calendar?month=2027-01')).toBe('next')
  })
  it('swaps when only a filter changes', () => {
    expect(go('/en/fatwas', '/en/fatwas?topic=zakat')).toBe('swap')
  })
})
