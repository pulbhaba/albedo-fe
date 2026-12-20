import type { LocationQuery, LocationQueryRaw } from 'vue-router'

import type { CatalogParams, CatalogSort, CompletionStatus } from '@/api/novels'

export const CATALOG_PAGE_SIZE = 24

/** The service accepts offsets up to 100000. */
export const MAX_CATALOG_OFFSET = 100000
export const MAX_CATALOG_PAGE = Math.floor(MAX_CATALOG_OFFSET / CATALOG_PAGE_SIZE) + 1

/** The service accepts search text up to 100 characters. */
export const MAX_SEARCH_LENGTH = 100

/** Sort orders; each is labelled by `catalog.sort.<value>`. */
export const SORT_OPTIONS: readonly CatalogSort[] = ['updated', 'popular', 'new', 'title']

/** Completion filters; each is labelled by `novel.status.<value>`. */
export const STATUS_OPTIONS: readonly CompletionStatus[] = ['ongoing', 'completed', 'hiatus']

/** Catalog filters as they appear in the page URL. `page` is one-based. */
export interface CatalogFilters {
  query: string
  genre: string
  status: CompletionStatus | ''
  sort: CatalogSort
  page: number
}

export const DEFAULT_CATALOG_FILTERS: CatalogFilters = {
  query: '',
  genre: '',
  status: '',
  sort: 'updated',
  page: 1
}

const GENRE_SLUG = /^[a-z0-9][a-z0-9-]{0,49}$/

function first (value: LocationQuery[string] | undefined): string {
  const item = Array.isArray(value) ? value[0] : value
  return typeof item === 'string' ? item : ''
}

function isSort (value: string): value is CatalogSort {
  return (SORT_OPTIONS as readonly string[]).includes(value)
}

function isStatus (value: string): value is CompletionStatus {
  return (STATUS_OPTIONS as readonly string[]).includes(value)
}

/** Reads catalog filters from the route query, ignoring malformed values. */
export function catalogFiltersFromQuery (query: LocationQuery): CatalogFilters {
  const genre = first(query.genre).trim().toLowerCase()
  const status = first(query.status)
  const sort = first(query.sort)
  const page = Number.parseInt(first(query.page), 10)

  return {
    query: first(query.q).trim().slice(0, MAX_SEARCH_LENGTH),
    genre: GENRE_SLUG.test(genre) ? genre : '',
    status: isStatus(status) ? status : '',
    sort: isSort(sort) ? sort : DEFAULT_CATALOG_FILTERS.sort,
    page: Number.isInteger(page) && page > 0 ? Math.min(page, MAX_CATALOG_PAGE) : 1
  }
}

/** Route query for the filters; defaults are left out to keep URLs short. */
export function catalogFiltersToQuery (filters: CatalogFilters): LocationQueryRaw {
  const query: LocationQueryRaw = {}
  const text = filters.query.trim()

  if (text) {
    query.q = text
  }

  if (filters.genre) {
    query.genre = filters.genre
  }

  if (filters.status) {
    query.status = filters.status
  }

  if (filters.sort !== DEFAULT_CATALOG_FILTERS.sort) {
    query.sort = filters.sort
  }

  if (filters.page > 1) {
    query.page = String(filters.page)
  }

  return query
}

/** `GET /novels` parameters for the filters. */
export function catalogParams (filters: CatalogFilters, limit = CATALOG_PAGE_SIZE): CatalogParams {
  const params: CatalogParams = {
    sort: filters.sort,
    limit,
    offset: Math.min((filters.page - 1) * limit, MAX_CATALOG_OFFSET)
  }
  const text = filters.query.trim()

  if (text) {
    params.q = text
  }

  if (filters.genre) {
    params.genre = filters.genre
  }

  if (filters.status) {
    params.status = filters.status
  }

  return params
}

export function hasActiveFilters (filters: CatalogFilters): boolean {
  return Boolean(filters.query || filters.genre || filters.status)
}

export function catalogPageCount (total: number, size = CATALOG_PAGE_SIZE): number {
  return size > 0 ? Math.min(Math.max(1, Math.ceil(total / size)), MAX_CATALOG_PAGE) : 1
}
