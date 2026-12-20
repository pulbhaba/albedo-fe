/**
 * Shared rules for showing a list: its loading, empty, error, and ready
 * states, empty-state copy, and tolerant reading of list responses.
 */

/** The array in a list response, or `[]` when the body is missing or malformed. */
export function asList<T> (value: unknown): T[] {
  return Array.isArray(value) ? value as T[] : []
}

/**
 * A `{ items, ... }` list response with `items` always an array. A numeric
 * `total` is kept; a missing or invalid one becomes `fallbackTotal` when
 * given (paged lists need a count), otherwise it is left out.
 */
export function asPage<P extends { items: readonly unknown[] }> (value: P | null | undefined, fallbackTotal?: 'items'): P {
  const body = value && typeof value === 'object' ? value as Record<string, unknown> : {}
  const items = asList(body.items)
  const page: Record<string, unknown> = { ...body, items }

  if (fallbackTotal === 'items' && !isCount(body.total)) {
    page.total = items.length
  }

  return page as P
}

function isCount (value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
}

export type ListStatus = 'loading' | 'error' | 'empty' | 'ready'

export interface ListStateInput {
  loading: boolean
  error?: string | null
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
 * match for the filters, or nothing at all yet.
 */
export function emptyListCopy (
  options: { total: number, filtered: boolean, noun: string, none: EmptyCopy, filteredHint?: string }
): EmptyCopy {
  const { total, filtered, noun, none } = options

  if (total > 0) {
    return {
      title: `No ${noun} on this page`,
      description: `There ${total === 1 ? 'is 1 matching' : `are ${total} matching`} ${total === 1 ? singular(noun) : noun}; this page is past the end of the list.`
    }
  }

  if (filtered) {
    return {
      title: `No ${noun} match these filters`,
      description: options.filteredHint || 'Try other search text, or clear the filters.'
    }
  }

  return none
}

function singular (noun: string): string {
  return noun.endsWith('s') ? noun.slice(0, -1) : noun
}

/** What the admin writer-request queue says about its pending requests. */
export function pendingSummary (status: ListStatus, pending: number): string {
  if (status === 'loading' || status === 'error') {
    return ''
  }

  return pending === 0 ? 'None pending' : `${pending} pending`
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
