import { describe, expect, it } from 'vitest'

import {
  authorLabel,
  completionStatusLabel,
  coverFallback,
  formatDate,
  genreName,
  countLabel,
  relativeTime,
  safeCoverUrl
} from './novelFormat'
import { setLocale } from '@/i18n'

const NOW = new Date('2026-12-20T12:00:00Z')

describe('novel formatting', () => {
  it('labels completion status', () => {
    expect(completionStatusLabel('completed')).toBe('Completed')
    expect(completionStatusLabel('hiatus')).toBe('On hiatus')
    expect(completionStatusLabel(undefined)).toBe('Ongoing')
  })

  it('names the author and genres', () => {
    expect(authorLabel({ authorName: 'Dora', authorId: 'u1' })).toBe('Dora')
    expect(authorLabel({ authorName: ' ', authorId: 'u1' })).toBe('u1')
    expect(genreName('sci-fi', [{ slug: 'sci-fi', name: 'Sci-Fi' }])).toBe('Sci-Fi')
    expect(genreName('slice-of-life')).toBe('Slice of life')
  })

  it('counts with plural forms and grouped digits', () => {
    expect(countLabel('chapters', 1)).toBe('1 chapter')
    expect(countLabel('chapters', 0)).toBe('0 chapters')
    expect(countLabel('chapters', 1234)).toBe('1,234 chapters')
  })

  it('follows the selected language', () => {
    setLocale('si')
    try {
      expect(countLabel('chapters', 3)).toBe('පරිච්ඡේද 3')
      expect(completionStatusLabel('completed')).toBe('සම්පූර්ණයි')
      expect(relativeTime('2026-12-20T11:59:30Z', NOW)).toBe('දැන්')
      expect(formatDate('2026-12-20T12:00:00Z')).not.toMatch(/Dec/)
    } finally {
      setLocale('en')
    }
  })

  it('describes times relative to now', () => {
    expect(relativeTime('2026-12-20T11:59:30Z', NOW)).toBe('just now')
    expect(relativeTime('2026-12-20T09:00:00Z', NOW)).toBe('3 hours ago')
    expect(relativeTime('2026-12-19T12:00:00Z', NOW)).toBe('yesterday')
    expect(relativeTime('2026-12-06T12:00:00Z', NOW)).toBe('2 weeks ago')
    expect(relativeTime('2025-12-01T12:00:00Z', NOW)).toBe('last year')
    expect(relativeTime(null, NOW)).toBe('')
    expect(relativeTime('not a date', NOW)).toBe('')
    // A zone-less service time is UTC, whatever the viewer's time zone.
    expect(relativeTime('2026-12-20T09:00:00', NOW)).toBe('3 hours ago')
    expect(relativeTime('2026-12-20T20:00:00+11:00', NOW)).toBe('3 hours ago')
  })

  it('formats calendar dates', () => {
    expect(formatDate('2026-12-20T12:00:00Z')).toBe('Dec 20, 2026')
    expect(formatDate('')).toBe('')
  })

  it('generates a stable fallback cover with initials', () => {
    const cover = coverFallback({ id: 'n1', title: 'the long tide' })

    expect(cover).toEqual(coverFallback({ id: 'n1', title: 'the long tide' }))
    expect(cover.initials).toBe('TL')
    expect(cover.background).toMatch(/^linear-gradient/)
    expect(coverFallback({ id: 'n2', title: '— ' }).initials).toBe('?')
    expect(coverFallback({ id: 'n3', title: '"Quiet" (rain)' }).initials).toBe('QR')
    expect(coverFallback({ id: 'n4', title: 'සඳ එළිය' }).initials).toBe('සඑ')
  })

  it('accepts only http and https cover URLs', () => {
    expect(safeCoverUrl('https://cdn.example.com/c.jpg')).toBe('https://cdn.example.com/c.jpg')
    expect(safeCoverUrl('javascript:alert(1)')).toBeNull()
    expect(safeCoverUrl('/relative.png')).toBeNull()
    expect(safeCoverUrl(null)).toBeNull()
  })
})
