import { t } from './index'
import { formatNumber } from './format'

/**
 * Text that is translated when it is shown rather than when it is made, so a
 * message kept in component state (a validation error, a notice) follows a
 * language switch. Store a `Message` and show it with `translate()`.
 */
export interface Message {
  readonly key: string
  /** Named values; numbers are formatted and nested messages translated when shown. */
  readonly params?: Readonly<Record<string, unknown>>
  /** Chooses the plural form; also available as `{count}` unless `params` sets it. */
  readonly count?: number
}

/** A message, or text that needs no translation (such as a title). */
export type Text = Message | string

export function msg (key: string, params?: Record<string, unknown>, count?: number): Message {
  return { key, ...(params ? { params } : {}), ...(count !== undefined ? { count } : {}) }
}

export function isMessage (value: unknown): value is Message {
  return typeof value === 'object' && value !== null && typeof (value as Message).key === 'string'
}

function shownValue (value: unknown): unknown {
  if (typeof value === 'number') {
    return formatNumber(value)
  }

  return isMessage(value) ? translate(value) : value
}

/**
 * The text in the current language; `''` for nothing. Called while rendering,
 * it re-renders when the language changes.
 */
export function translate (text: Text | null | undefined): string {
  if (!text) {
    return ''
  }

  if (typeof text === 'string') {
    return text
  }

  const params: Record<string, unknown> = {}
  Object.entries(text.params ?? {}).forEach(([name, value]) => { params[name] = shownValue(value) })

  if (text.count !== undefined) {
    if (!('count' in params)) {
      params.count = formatNumber(text.count)
    }

    return t(text.key, params, text.count)
  }

  return t(text.key, params)
}

/** Every value of an error map translated, for tests and plain-text use. */
export function translateAll<K extends string> (messages: Partial<Record<K, Text>>): Partial<Record<K, string>> {
  const result: Partial<Record<K, string>> = {}
  ;(Object.keys(messages) as K[]).forEach((name) => { result[name] = translate(messages[name]) })
  return result
}
