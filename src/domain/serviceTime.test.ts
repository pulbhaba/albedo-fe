import { describe, expect, it } from 'vitest'

import { parseServiceTime } from './serviceTime'

describe('parseServiceTime', () => {
  it('reads a time without a zone as UTC', () => {
    expect(parseServiceTime('2026-12-21T05:00:00')?.toISOString()).toBe('2026-12-21T05:00:00.000Z')
    expect(parseServiceTime('2026-12-21T05:00')?.toISOString()).toBe('2026-12-21T05:00:00.000Z')
  })

  it('accepts fractional seconds of any length', () => {
    expect(parseServiceTime('2026-12-21T05:00:00.123456')?.toISOString()).toBe('2026-12-21T05:00:00.123Z')
    expect(parseServiceTime('2026-12-21T05:00:00.5')?.toISOString()).toBe('2026-12-21T05:00:00.500Z')
  })

  it('keeps an explicit zone or offset', () => {
    expect(parseServiceTime('2026-12-21T05:00:00Z')?.toISOString()).toBe('2026-12-21T05:00:00.000Z')
    expect(parseServiceTime('2026-12-21T05:00:00.123456+00:00')?.toISOString()).toBe('2026-12-21T05:00:00.123Z')
    expect(parseServiceTime('2026-12-21T16:00:00+11:00')?.toISOString()).toBe('2026-12-21T05:00:00.000Z')
    expect(parseServiceTime('2026-12-21T00:30:00-0530')?.toISOString()).toBe('2026-12-21T06:00:00.000Z')
  })

  it('returns null for a missing or invalid value', () => {
    expect(parseServiceTime(undefined)).toBeNull()
    expect(parseServiceTime(null)).toBeNull()
    expect(parseServiceTime('')).toBeNull()
    expect(parseServiceTime('  ')).toBeNull()
    expect(parseServiceTime('not a date')).toBeNull()
    expect(parseServiceTime('2026-13-45T99:00:00')).toBeNull()
  })
})
