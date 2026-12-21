/** An ISO date-time with a time part, optionally followed by `Z` or a `±hh:mm` / `±hhmm` / `±hh` offset. */
const ISO_DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}(:?\d{2})?)?$/i
const ZONE = /(Z|[+-]\d{2}(:?\d{2})?)$/i

/**
 * The instant of a service timestamp, or `null` for a missing or invalid value.
 *
 * The auth service sends UTC times without a zone (`2026-12-21T05:00:00.123456`),
 * which `new Date` would read as local time; such a value is read as UTC.
 * A value with `Z` or an offset (the novels service) keeps its offset.
 */
export function parseServiceTime (value?: string | null): Date | null {
  const text = value?.trim()

  if (!text) {
    return null
  }

  const iso = ISO_DATE_TIME.test(text)
  const date = new Date(iso && !ZONE.test(text) ? `${text}Z` : text)
  return Number.isNaN(date.getTime()) ? null : date
}
