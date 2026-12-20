import { describe, expect, it } from 'vitest'
import { translate } from '@/i18n/message'

import {
  DEFAULT_NOVEL_FILTERS,
  genreFieldRefusal,
  genreNameError,
  genreSlugError,
  isTakenDown,
  maxNovelPage,
  moderationStateLabel,
  moderationSummary,
  normalizeGenreName,
  novelFiltersFromQuery,
  novelFiltersToParams,
  novelFiltersToQuery,
  suggestGenreSlug,
  takedownReasonError,
  takedownReasonRefusal,
  takedownReasonLength
} from './moderation'

describe('admin novel filters', () => {
  it('reads filters from the URL and ignores malformed values', () => {
    expect(novelFiltersFromQuery({})).toEqual(DEFAULT_NOVEL_FILTERS)
    expect(novelFiltersFromQuery({ q: ' salt ', state: 'taken_down', page: '3' }))
      .toEqual({ query: 'salt', state: 'taken_down', page: 3 })
    expect(novelFiltersFromQuery({ q: ['a', 'b'], state: 'draft', page: '-2' }))
      .toEqual({ query: 'a', state: '', page: 1 })
    expect(novelFiltersFromQuery({ page: 'x' }).page).toBe(1)
  })

  it('caps the page at the last offset the service accepts', () => {
    expect(maxNovelPage()).toBe(5001)
    expect(novelFiltersFromQuery({ page: '999999' }).page).toBe(5001)
    expect(novelFiltersToParams({ query: '', state: '', page: 5001 }).offset).toBe(100000)
  })

  it('caps search text at 100 code points', () => {
    expect(novelFiltersFromQuery({ q: 'x'.repeat(150) }).query).toHaveLength(100)
    expect(novelFiltersFromQuery({ q: '😀'.repeat(150) }).query).toBe('😀'.repeat(100))
  })

  it('writes only non-default filters to the URL', () => {
    expect(novelFiltersToQuery(DEFAULT_NOVEL_FILTERS)).toEqual({})
    expect(novelFiltersToQuery({ query: ' salt ', state: 'published', page: 2 }))
      .toEqual({ q: 'salt', state: 'published', page: '2' })
  })

  it('round-trips through the URL', () => {
    const filters = { query: 'salt', state: 'taken_down' as const, page: 4 }
    expect(novelFiltersFromQuery(novelFiltersToQuery(filters) as never)).toEqual(filters)
  })

  it('turns the one-based page into an offset', () => {
    expect(novelFiltersToParams(DEFAULT_NOVEL_FILTERS)).toEqual({ limit: 20, offset: 0 })
    expect(novelFiltersToParams({ query: ' salt ', state: 'taken_down', page: 3 }))
      .toEqual({ q: 'salt', state: 'taken_down', limit: 20, offset: 40 })
  })
})

describe('moderation state', () => {
  it('labels states', () => {
    expect(moderationStateLabel('published')).toBe('Published')
    expect(moderationStateLabel('taken_down')).toBe('Taken down')
  })

  it('summarizes the last administrator action', () => {
    const format = (value: string) => `<${value}>`

    expect(moderationSummary({ state: 'taken_down', at: 'T1', by: 'admin1' }, format)).toBe('Taken down by admin1 on <T1>.')
    expect(moderationSummary({ state: 'taken_down', at: null, by: null }, format)).toBe('Taken down.')
    expect(moderationSummary({ state: 'published', at: 'T2', by: 'admin2' }, format)).toBe('Visible to readers. Restored by admin2 on <T2>.')
    expect(moderationSummary({ state: 'published', at: null, by: null }, format)).toMatch(/No administrator/)
  })

  it('knows when a manuscript is taken down', () => {
    expect(isTakenDown({ moderation: { state: 'taken_down', reason: 'x', at: '2026-12-20T00:00:00Z' } })).toBe(true)
    expect(isTakenDown({ moderation: null })).toBe(false)
    expect(isTakenDown({})).toBe(false)
    expect(isTakenDown(null)).toBe(false)
  })

  it('requires a trimmed takedown reason of at most 500 characters', () => {
    expect(translate(takedownReasonError('   '))).toMatch(/reason/)
    expect(translate(takedownReasonError(` ${'x'.repeat(500)} `))).toBe('')
    expect(translate(takedownReasonError('x'.repeat(501)))).toMatch(/500/)
    expect(translate(takedownReasonError('Line one\nline two'))).toBe('')
  })

  it('counts takedown reasons in code points after trimming, as the service does', () => {
    expect('😀'.repeat(300).length).toBe(600)
    expect(takedownReasonLength(` ${'😀'.repeat(300)} `)).toBe(300)
    expect(translate(takedownReasonError('😀'.repeat(300)))).toBe('')
    expect(translate(takedownReasonError('😀'.repeat(500)))).toBe('')
    expect(translate(takedownReasonError('😀'.repeat(501)))).toMatch(/500/)
    expect(takedownReasonLength('   ')).toBe(0)
  })
})

describe('genre slugs and names', () => {
  it.each([
    ['Slice of Life', 'slice-of-life'],
    ['Sci-Fi', 'sci-fi'],
    ['  LitRPG  ', 'litrpg'],
    ['Café Noir', 'cafe-noir'],
    ['Non--Fiction!!', 'non-fiction'],
    ['Space & Time 2', 'space-time-2'],
    ['ශ්‍රී', ''],
    [`${'a'.repeat(39)} b`, 'a'.repeat(39)]
  ])('suggests a slug for %j', (name, slug) => {
    expect(suggestGenreSlug(name)).toBe(slug)
    if (slug) {
      expect(translate(genreSlugError(slug))).toBe('')
    }
  })

  it('checks slugs with the service pattern and length', () => {
    expect(translate(genreSlugError(''))).toMatch(/Enter/)
    expect(translate(genreSlugError('sci-fi'))).toBe('')
    expect(translate(genreSlugError('a1-b2-c3'))).toBe('')
    expect(translate(genreSlugError('Sci-Fi'))).toMatch(/lower-case/)
    expect(translate(genreSlugError('sci--fi'))).toMatch(/lower-case/)
    expect(translate(genreSlugError('-scifi'))).toMatch(/lower-case/)
    expect(translate(genreSlugError('sci_fi'))).toMatch(/lower-case/)
    expect(translate(genreSlugError('a'.repeat(40)))).toBe('')
    expect(translate(genreSlugError('a'.repeat(41)))).toMatch(/40/)
  })

  it('normalizes and checks names', () => {
    expect(normalizeGenreName('  Slice   of\tLife ')).toBe('Slice of Life')
    expect(translate(genreNameError('   '))).toMatch(/Enter/)
    expect(translate(genreNameError(` ${'n'.repeat(60)} `))).toBe('')
    expect(translate(genreNameError('n'.repeat(61)))).toMatch(/60/)
    expect(translate(genreNameError('😀'.repeat(60)))).toBe('')
    expect(translate(genreNameError(`  ${'😀'.repeat(30)}   ${'😀'.repeat(29)} `))).toBe('')
    expect(translate(genreNameError('😀'.repeat(61)))).toMatch(/60/)
  })
})

describe('moderation refusals from the novels service', () => {
  // The novels service's exact wording (albedo_novels_core/domain/metadata.py).
  const refused = (field: string, message: string) => ({ response: { status: 400, data: { error: 'validation_error', field, message } } })

  it('names a refused takedown reason', () => {
    expect(translate(takedownReasonRefusal(refused('reason', 'reason must not contain control or format characters other than line breaks and tabs.'))))
      .toBe('The reason was not accepted. Keep it to 500 characters and remove control or invisible characters.')
    expect(translate(takedownReasonRefusal(refused('reason', 'reason must be 500 characters or fewer.'))))
      .toBe('Keep the reason to 500 characters or fewer.')
    expect(takedownReasonRefusal(refused('state', 'state is odd.'))).toBeNull()
    expect(takedownReasonRefusal({ response: { status: 500 } })).toBeNull()
  })

  it('keeps the reason length message specific', () => {
    expect(translate(takedownReasonError('x'.repeat(501)))).toBe('Keep the reason to 500 characters or fewer.')
  })

  it('places a refused genre slug or name on its field', () => {
    const shownRefusal = (field: string, message: string) => {
      const result = genreFieldRefusal(refused(field, message))
      return result && { field: result.field, message: translate(result.message) }
    }

    expect(shownRefusal('slug', 'slug must be lower-case letters and digits in words joined by single hyphens, for example science-fiction.'))
      .toEqual({ field: 'slug', message: 'Use lower-case letters and digits, with single hyphens between words.' })
    expect(shownRefusal('slug', 'slug must be 40 characters or fewer.')).toEqual({ field: 'slug', message: 'Use at most 40 characters.' })
    expect(shownRefusal('name', 'name must not contain control or format characters.'))
      .toEqual({ field: 'name', message: 'Remove line breaks and invisible formatting characters (such as direction marks or zero-width spaces).' })
    expect(shownRefusal('name', 'name must be 60 characters or fewer.')).toEqual({ field: 'name', message: 'Use at most 60 characters.' })
    expect(shownRefusal('name', 'name is required and must be a non-empty string.')).toEqual({ field: 'name', message: 'Enter a name.' })
    expect(genreFieldRefusal(refused('retired', 'retired must be a boolean.'))).toBeNull()
  })
})
