import { intlLocale } from './index'

/**
 * Number and date formatting in the selected language. Every helper uses the
 * app's language rather than the browser default, so a Sinhala page shows
 * Sinhala month names and an English page English ones.
 */

export function formatNumber (value: number, options?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(intlLocale(), options).format(value)
}

export function formatDate (date: Date | number, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat(intlLocale(), options).format(date)
}

export function formatRelativeTime (value: number, unit: Intl.RelativeTimeFormatUnit): string {
  return new Intl.RelativeTimeFormat(intlLocale(), { numeric: 'auto' }).format(value, unit)
}

/** "a, b and c" in the current language. */
export function formatList (items: readonly string[]): string {
  const ListFormat = (Intl as unknown as { ListFormat?: new (locale: string, options: object) => { format (list: readonly string[]): string } }).ListFormat
  return ListFormat
    ? new ListFormat(intlLocale(), { style: 'long', type: 'conjunction' }).format(items)
    : items.join(', ')
}
