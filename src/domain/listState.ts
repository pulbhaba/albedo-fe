/**
 * Shared rules for showing a list: its loading, empty, error, and ready
 * states, empty-state copy, and strict reading of list responses.
 */

import { t } from '@/i18n'
import { formatNumber } from '@/i18n/format'

/** A list response the client cannot read, such as an HTML page or a non-list body. */
export class MalformedResponseError extends Error {
  /** What was expected, such as `list` or `novel`; for logs only. */
  readonly what: string

  constructor (what = 'list') {
    super(`The service sent an unexpected ${what}.`)
    this.name = 'MalformedResponseError'
    this.what = what
  }
}

/** The parts of an HTTP response the readers below look at. */
export interface ResponseLike {
  status?: number
  data?: unknown
}

/** The body, or `null` when the response legitimately has none (`204`, no data). */
function bodyOf (response: ResponseLike): unknown {
  return response.status === 204 || response.data === null || response.data === undefined ? null : response.data
}

function isObject (value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * The array a list endpoint answered with. No body reads as an empty list;
 * any other body that is not an array throws, so the page shows its error
 * state instead of claiming the list is empty.
 */
export function readList<T> (response: ResponseLike): T[] {
  const body = bodyOf(response)

  if (body === null) {
    return []
  }

  if (!Array.isArray(body)) {
    throw new MalformedResponseError()
  }

  return body as T[]
}

/**
 * A `{ items, ... }` page. No body reads as an empty page; a body that is
 * not an object with an `items` array throws. Each field in `defaults` is
 * taken from the body when it has the same type, otherwise from `defaults`,
 * which receives the items (for example to count them).
 */
export function readPage<T, D extends object> (
  response: ResponseLike,
  defaults: (items: T[]) => D
): D & { items: T[] } {
  const body = bodyOf(response)

  if (body !== null && (!isObject(body) || !Array.isArray(body.items))) {
    throw new MalformedResponseError()
  }

  const items = (body === null ? [] : body.items) as T[]
  const fallback = defaults(items)
  const page: Record<string, unknown> = { ...(body || {}) }

  Object.entries(fallback).forEach(([key, value]) => {
    const current = page[key]
    const valid = typeof current === typeof value && (typeof value !== 'number' || isCount(current))

    if (!valid) {
      page[key] = value
    }
  })

  return { ...page, items } as D & { items: T[] }
}

/** A single object the endpoint must answer with; anything else throws. */
export function readObject<T extends object> (response: ResponseLike, what = 'response'): T {
  const body = bodyOf(response)

  if (!isObject(body)) {
    throw new MalformedResponseError(what)
  }

  return body as T
}

/** An array field of an object; a missing field reads as empty, any other non-array throws. */
export function listField<T> (value: unknown): T[] {
  return readList<T>({ data: value })
}

function isCount (value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
}

export type ListStatus = 'loading' | 'error' | 'empty' | 'ready'

export interface ListStateInput {
  loading: boolean
  /** Anything truthy, such as a message, means the list failed. */
  error?: unknown
  /** The items shown, or `null` before the first answer. */
  items: readonly unknown[] | null | undefined
}

/**
 * Which state a list shows. A list that already shows rows keeps them while
 * it refreshes; an empty or unloaded list shows the loading state instead of
 * an empty message that may be stale.
 */
export function listStatus ({ loading, error, items }: ListStateInput): ListStatus {
  const count = items?.length ?? 0

  if (loading && count === 0) {
    return 'loading'
  }

  if (error) {
    return 'error'
  }

  if (items == null) {
    return 'loading'
  }

  return count === 0 ? 'empty' : 'ready'
}

export interface EmptyCopy {
  title: string
  description: string
}

/**
 * Empty-result copy for a filtered list: past the end of the results, no
 * match for the filters, or nothing at all yet. `noun` names a set of
 * plural messages under `lists.<noun>` (for example `novels`).
 */
export function emptyListCopy (
  options: { total: number, filtered: boolean, noun: string, none: EmptyCopy, filteredHint?: string }
): EmptyCopy {
  const { total, filtered, noun, none } = options

  if (total > 0) {
    const count = formatNumber(total)
    return {
      title: t(`lists.${noun}.pastEndTitle`),
      description: filtered
        ? t(`lists.${noun}.pastEndFiltered`, { count }, total)
        : t(`lists.${noun}.pastEnd`, { count }, total)
    }
  }

  if (filtered) {
    return {
      title: t(`lists.${noun}.noMatchTitle`),
      description: options.filteredHint || t('lists.noMatchHint')
    }
  }

  return none
}

/** What the admin writer-request queue says about its pending requests. */
export function pendingSummary (status: ListStatus, pending: number): string {
  if (status === 'loading' || status === 'error') {
    return ''
  }

  return pending === 0 ? t('lists.nonePending') : t('lists.pending', { count: formatNumber(pending) }, pending)
}

/** Pending requests first, then the rest; each group keeps its order. */
export function pendingFirst<T extends { status: string }> (requests: readonly T[]): T[] {
  return [
    ...requests.filter((request) => request.status === 'PENDING'),
    ...requests.filter((request) => request.status !== 'PENDING')
  ]
}

/** State of the genre choices on the novel form. */
export type GenreChoiceState = 'loading' | 'failed' | 'empty' | 'ready'

export function genreChoiceState (genres: { loaded: boolean, failed: boolean, items: readonly unknown[] }): GenreChoiceState {
  if (genres.items.length) {
    return 'ready'
  }

  if (genres.failed) {
    return 'failed'
  }

  return genres.loaded ? 'empty' : 'loading'
}
