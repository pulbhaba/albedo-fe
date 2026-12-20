import type { CompletionStatus, Genre, Novel } from '@/api/novels'
import { intlLocale, t } from '@/i18n'
import { formatNumber, formatRelativeTime } from '@/i18n/format'

export const COMPLETION_STATUSES: readonly CompletionStatus[] = ['ongoing', 'completed', 'hiatus']

export function completionStatusLabel (status?: string | null): string {
  const known = COMPLETION_STATUSES.includes(status as CompletionStatus) ? status : 'ongoing'
  return t(`novel.status.${known}`)
}

export function authorLabel (novel: Pick<Novel, 'authorName' | 'authorId'>): string {
  return novel.authorName?.trim() || novel.authorId || t('novel.unknownAuthor')
}

/** Genre name from the genre list, else the slug in words ("slice-of-life" → "Slice of life"). */
export function genreName (slug: string, genres: readonly Genre[] = []): string {
  const known = genres.find((genre) => genre.slug === slug)

  if (known) {
    return known.name
  }

  const words = slug.replace(/-/g, ' ').trim()
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : slug
}

/** English-only count; being replaced by `countLabel` as pages are localised. */
export function pluralize (count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`
}

/**
 * A count with its noun in the current language, such as "3 chapters", from a
 * plural message under `counts.<key>` ("{count} chapter | {count} chapters").
 */
export function countLabel (key: string, count: number): string {
  return t(`counts.${key}`, { count: formatNumber(count) }, count)
}

const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ['year', 365 * 24 * 60 * 60],
  ['month', 30 * 24 * 60 * 60],
  ['week', 7 * 24 * 60 * 60],
  ['day', 24 * 60 * 60],
  ['hour', 60 * 60],
  ['minute', 60]
]

/** "3 days ago" style time; "just now" under a minute; "" for missing or invalid input. */
export function relativeTime (value?: string | null, now: Date = new Date()): string {
  if (!value) {
    return ''
  }

  const time = new Date(value).getTime()

  if (Number.isNaN(time)) {
    return ''
  }

  const seconds = Math.round((time - now.getTime()) / 1000)

  if (Math.abs(seconds) < 60) {
    return t('time.justNow')
  }

  for (const [unit, size] of UNITS) {
    if (Math.abs(seconds) >= size) {
      return formatRelativeTime(Math.round(seconds / size), unit)
    }
  }

  return t('time.justNow')
}

/** Calendar date such as "Dec 20, 2026" in the current language; "" for missing or invalid input. */
export function formatDate (value?: string | null): string {
  if (!value) {
    return ''
  }

  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? ''
    : date.toLocaleDateString(intlLocale(), { year: 'numeric', month: 'short', day: 'numeric' })
}

/** Stable small hash of a string, for picking fallback cover colours. */
function hashString (value: string): number {
  let hash = 0

  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) | 0
  }

  return Math.abs(hash)
}

/** ASCII and general punctuation, which never count as an initial. */
const PUNCTUATION = /^[!-/:-@[-`{-~\u00A0-\u00BF\u2000-\u206F\u2E00-\u2E7F\u3000-\u303F]$/

/** First letter or digit of a word, in any script; "" when it has none. */
function initialOf (word: string): string {
  return Array.from(word).find((character) => !PUNCTUATION.test(character)) || ''
}

export interface CoverFallback {
  /** CSS background for the generated cover. */
  background: string
  /** Up to two initials from the title. */
  initials: string
}

/**
 * A generated cover for novels without one (or whose image fails): a gradient
 * whose hue follows the novel, with the title's initials.
 */
export function coverFallback (novel: Pick<Novel, 'id' | 'title'>): CoverFallback {
  const hue = hashString(`${novel.id}:${novel.title}`) % 360
  const second = (hue + 40) % 360
  const initials = novel.title
    .split(/\s+/)
    .map(initialOf)
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase()

  return {
    background: `linear-gradient(160deg, hsl(${hue} 45% 32%), hsl(${second} 55% 16%))`,
    initials: initials || '?'
  }
}

/** Only absolute http(s) URLs are used as cover images. */
export function safeCoverUrl (value?: string | null): string | null {
  if (!value) {
    return null
  }

  try {
    const url = new URL(value)
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null
  } catch {
    return null
  }
}
