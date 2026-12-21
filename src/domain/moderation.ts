import type { LocationQuery, LocationQueryRaw } from 'vue-router'

import type { ModerationState, ModeratedNovelListParams, NovelModeration } from '@/api/moderation'
import type { Novel } from '@/api/novels'
import { intlLocale, t } from '@/i18n'
import { Message, msg, Text } from '@/i18n/message'
import { httpStatus, serverField, serverMessage } from '@/i18n/serverErrors'
import { codePointLength } from './account'
import { parseServiceTime } from './serviceTime'

export const ADMIN_NOVELS_PAGE_SIZE = 20

/** Highest `offset` the service accepts. */
export const MAX_OFFSET = 100000

/**
 * Takedown reasons are trimmed and 1–500 characters long. Like every limit
 * here, characters are Unicode code points, as the service counts them.
 */
export const TAKEDOWN_REASON_MAX = 500

/** Genre slugs: lower-case words of letters and digits joined by single hyphens. */
export const GENRE_SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/
export const GENRE_SLUG_MAX = 40
export const GENRE_NAME_MAX = 60

export type StateFilter = ModerationState | ''

/** State filters; each is labelled by `labelKey`. */
export const STATE_OPTIONS: readonly { value: StateFilter, labelKey: string }[] = [
  { value: '', labelKey: 'adminNovels.allStates' },
  { value: 'published', labelKey: 'moderationState.published' },
  { value: 'taken_down', labelKey: 'moderationState.taken_down' }
]

/** Novels list filters as they appear in the page URL. `page` is one-based. */
export interface AdminNovelFilters {
  query: string
  state: StateFilter
  page: number
}

/** Longest search text the service accepts. */
export const MAX_QUERY_LENGTH = 100

export const DEFAULT_NOVEL_FILTERS: AdminNovelFilters = { query: '', state: '', page: 1 }

/** The last page whose offset the service still accepts. */
export function maxNovelPage (size = ADMIN_NOVELS_PAGE_SIZE): number {
  return Math.floor(MAX_OFFSET / size) + 1
}

function first (value: LocationQuery[string] | undefined): string {
  const item = Array.isArray(value) ? value[0] : value
  return typeof item === 'string' ? item : ''
}

function isState (value: string): value is ModerationState {
  return value === 'published' || value === 'taken_down'
}

/** Reads filters from the route query, ignoring unknown or malformed values. */
export function novelFiltersFromQuery (query: LocationQuery): AdminNovelFilters {
  const state = first(query.state)
  const page = Number.parseInt(first(query.page), 10)

  return {
    query: Array.from(first(query.q).trim()).slice(0, MAX_QUERY_LENGTH).join('').trim(),
    state: isState(state) ? state : '',
    page: Number.isInteger(page) && page > 0 ? Math.min(page, maxNovelPage()) : 1
  }
}

/** Route query for the filters; defaults are left out to keep URLs short. */
export function novelFiltersToQuery (filters: AdminNovelFilters): LocationQueryRaw {
  const query: LocationQueryRaw = {}
  const text = filters.query.trim()

  if (text) {
    query.q = text
  }

  if (filters.state) {
    query.state = filters.state
  }

  if (filters.page > 1) {
    query.page = String(filters.page)
  }

  return query
}

/** API parameters for the filters (the API pages by `offset`). */
export function novelFiltersToParams (filters: AdminNovelFilters, size = ADMIN_NOVELS_PAGE_SIZE): ModeratedNovelListParams {
  const params: ModeratedNovelListParams = {
    limit: size,
    offset: Math.min((filters.page - 1) * size, MAX_OFFSET)
  }

  if (filters.query.trim()) {
    params.q = filters.query.trim()
  }

  if (filters.state) {
    params.state = filters.state
  }

  return params
}

export function moderationStateLabel (state: ModerationState): string {
  return t(state === 'taken_down' ? 'moderationState.taken_down' : 'moderationState.published')
}

/** Date and time such as "Dec 20, 2026, 10:00 AM" in the current language; the input for invalid values. */
export function formatDateTime (value: string): string {
  const date = parseServiceTime(value)
  return date
    ? date.toLocaleString(intlLocale(), { dateStyle: 'medium', timeStyle: 'short' })
    : value
}

/**
 * One line describing the last administrator action: "Taken down by admin1
 * on …", "Restored by admin1 on …", or that nobody has acted.
 */
export function moderationSummary (
  moderation: Pick<NovelModeration, 'state' | 'at' | 'by'>,
  format: (value: string) => string = formatDateTime
): string {
  // Which parts are known picks the sentence: by and on, by only, on only, or neither.
  const variant = moderation.by && moderation.at ? 'ByOn' : moderation.by ? 'By' : moderation.at ? 'On' : ''
  const params = { by: moderation.by ?? '', time: moderation.at ? format(moderation.at) : '' }

  if (moderation.state === 'taken_down') {
    return t(`moderation.summary.takenDown${variant}`, params)
  }

  if (variant) {
    return t(`moderation.summary.restored${variant}`, params)
  }

  return t('moderation.summary.neverActed')
}

/** Whether the author's novel is taken down (manuscript `moderation`). */
export function isTakenDown (novel: Pick<Novel, 'moderation'> | null | undefined): boolean {
  return novel?.moderation?.state === 'taken_down'
}

/** Length of a takedown reason as the service counts it: trimmed, in code points. */
export function takedownReasonLength (reason: string): number {
  return codePointLength(reason.trim())
}

/** Validation message for a takedown reason, or `''` when it can be sent. */
export function takedownReasonError (reason: string): Text {
  const length = takedownReasonLength(reason)

  if (!length) {
    return msg('moderation.errors.reasonRequired')
  }

  if (length > TAKEDOWN_REASON_MAX) {
    return msg('moderation.errors.reasonTooLong', { max: TAKEDOWN_REASON_MAX }, TAKEDOWN_REASON_MAX)
  }

  return ''
}

/**
 * Why the novels service refused a takedown reason (`parse_takedown_reason`):
 * too long, or with control or format characters, which the client does not
 * check. `null` when the request failed for another reason.
 */
export function takedownReasonRefusal (error: unknown): Message | null {
  if (httpStatus(error) !== 400 || serverField(error) !== 'reason') {
    return null
  }

  return /characters or fewer/.test(serverMessage(error))
    ? msg('moderation.errors.reasonTooLong', { max: TAKEDOWN_REASON_MAX }, TAKEDOWN_REASON_MAX)
    : msg('moderation.errors.reasonRefused')
}

/**
 * A genre field the novels service refused (`parse_genre_slug`,
 * `parse_genre_name`), from its exact wording: the slug format, hidden
 * characters, a length limit, or a missing value.
 */
export function genreFieldRefusal (error: unknown): { field: 'slug' | 'name', message: Message } | null {
  const field = serverField(error)

  if (httpStatus(error) !== 400 || (field !== 'slug' && field !== 'name')) {
    return null
  }

  const text = serverMessage(error)
  const limit = /(\d+) characters or fewer/.exec(text)

  if (/lower-case letters and digits in words joined by single hyphens/.test(text)) {
    return { field, message: msg('adminGenres.errors.slugFormat') }
  }

  if (/control or format characters/.test(text)) {
    return { field, message: msg('validation.invisibleCharacters') }
  }

  if (limit) {
    return { field, message: msg('validation.maxLength', { max: Number(limit[1]) }) }
  }

  if (/required/.test(text)) {
    return { field, message: msg(field === 'slug' ? 'adminGenres.errors.slugRequired' : 'adminGenres.errors.nameRequired') }
  }

  return { field, message: msg('validation.invalidValue') }
}

/** Trims and collapses whitespace, as the service stores genre names. */
export function normalizeGenreName (name: string): string {
  return name.trim().replace(/\s+/g, ' ')
}

/**
 * A slug suggestion for a genre name: accents removed, lower case, and every
 * run of other characters turned into one hyphen ("Slice of Life" →
 * `slice-of-life`, "Sci-Fi" → `sci-fi`).
 */
export function suggestGenreSlug (name: string): string {
  return name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, GENRE_SLUG_MAX)
    .replace(/^-+|-+$/g, '')
}

export function genreSlugError (slug: string): Text {
  if (!slug) {
    return msg('adminGenres.errors.slugRequired')
  }

  if (slug.length > GENRE_SLUG_MAX) {
    return msg('validation.maxLength', { max: GENRE_SLUG_MAX })
  }

  if (!GENRE_SLUG_PATTERN.test(slug)) {
    return msg('adminGenres.errors.slugFormat')
  }

  return ''
}

export function genreNameError (name: string): Text {
  const normalized = normalizeGenreName(name)

  if (!normalized) {
    return msg('adminGenres.errors.nameRequired')
  }

  if (codePointLength(normalized) > GENRE_NAME_MAX) {
    return msg('validation.maxLength', { max: GENRE_NAME_MAX })
  }

  return ''
}
