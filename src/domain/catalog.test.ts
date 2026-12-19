import { describe, expect, it } from 'vitest'

import {
  CATALOG_PAGE_SIZE,
  catalogFiltersFromQuery,
  catalogFiltersToQuery,
  catalogPageCount,
  catalogParams,
  DEFAULT_CATALOG_FILTERS,
  hasActiveFilters,
  MAX_CATALOG_PAGE
} from './catalog'

describe('catalog filters in the URL', () => {
  it('reads every filter from the query', () => {
    expect(catalogFiltersFromQuery({ q: ' tide ', genre: 'Slice-of-life', status: 'completed', sort: 'popular', page: '3' })).toEqual({
      query: 'tide',
      genre: 'slice-of-life',
      status: 'completed',
      sort: 'popular',
      page: 3
    })
  })

  it('falls back to defaults for malformed values', () => {
    expect(catalogFiltersFromQuery({ genre: '../x', status: 'paused', sort: 'random', page: '-2' })).toEqual(DEFAULT_CATALOG_FILTERS)
    expect(catalogFiltersFromQuery({ page: '999999999' }).page).toBe(MAX_CATALOG_PAGE)
    expect(catalogFiltersFromQuery({ q: ['first', 'second'] }).query).toBe('first')
    expect(catalogFiltersFromQuery({ q: 'x'.repeat(150) }).query).toHaveLength(100)
  })

  it('leaves defaults out of the query and round-trips the rest', () => {
    expect(catalogFiltersToQuery(DEFAULT_CATALOG_FILTERS)).toEqual({})

    const filters = { query: 'tide', genre: 'fantasy', status: 'hiatus', sort: 'title', page: 2 } as const
    const query = catalogFiltersToQuery(filters)

    expect(query).toEqual({ q: 'tide', genre: 'fantasy', status: 'hiatus', sort: 'title', page: '2' })
    expect(catalogFiltersFromQuery(query as Record<string, string>)).toEqual(filters)
  })
})

describe('catalog API parameters', () => {
  it('turns the page into an offset and leaves empty filters out', () => {
    expect(catalogParams({ ...DEFAULT_CATALOG_FILTERS, page: 3 })).toEqual({
      sort: 'updated',
      limit: CATALOG_PAGE_SIZE,
      offset: 2 * CATALOG_PAGE_SIZE
    })
  })

  it('passes search, genre, and status', () => {
    expect(catalogParams({ query: 'tide', genre: 'fantasy', status: 'ongoing', sort: 'new', page: 1 })).toEqual({
      q: 'tide',
      genre: 'fantasy',
      status: 'ongoing',
      sort: 'new',
      limit: CATALOG_PAGE_SIZE,
      offset: 0
    })
  })

  it('keeps the offset within the service limit', () => {
    expect(catalogParams({ ...DEFAULT_CATALOG_FILTERS, page: MAX_CATALOG_PAGE }).offset).toBeLessThanOrEqual(100000)
  })

  it('counts pages and active filters', () => {
    expect(catalogPageCount(0)).toBe(1)
    expect(catalogPageCount(CATALOG_PAGE_SIZE + 1)).toBe(2)
    expect(hasActiveFilters(DEFAULT_CATALOG_FILTERS)).toBe(false)
    expect(hasActiveFilters({ ...DEFAULT_CATALOG_FILTERS, sort: 'popular' })).toBe(false)
    expect(hasActiveFilters({ ...DEFAULT_CATALOG_FILTERS, genre: 'fantasy' })).toBe(true)
  })
})
