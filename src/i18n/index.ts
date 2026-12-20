import { ref } from 'vue'
import { createI18n } from 'vue-i18n'

import en from './en.json'
import si from './si.json'

export const SUPPORTED_LOCALES = ['en', 'si'] as const
export type AppLocale = typeof SUPPORTED_LOCALES[number]

export const DEFAULT_LOCALE: AppLocale = 'en'

/** Where the chosen language is kept between visits. */
export const LOCALE_STORAGE_KEY = 'siththara.locale'

/**
 * Each language named in itself, as a language menu shows it whatever the
 * current language is.
 */
export const LOCALE_NAMES: Record<AppLocale, string> = {
  en: 'English',
  si: 'සිංහල'
}

/** BCP 47 tags for `Intl` formatting in each language. */
const INTL_LOCALES: Record<AppLocale, string> = {
  en: 'en-US',
  si: 'si-LK'
}

export function isSupportedLocale (value: unknown): value is AppLocale {
  return typeof value === 'string' && (SUPPORTED_LOCALES as readonly string[]).includes(value)
}

function storage (): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

/**
 * The language to start in: the one chosen before, else Sinhala when the
 * browser prefers it, else English.
 */
/** The saved language, or `null` when there is none or storage cannot be read. */
export function savedLocale (): string | null {
  try {
    return storage()?.getItem(LOCALE_STORAGE_KEY) ?? null
  } catch {
    return null
  }
}

export function initialLocale (
  saved: string | null = savedLocale(),
  browserLanguages: readonly string[] = typeof navigator === 'undefined' ? [] : (navigator.languages || [navigator.language])
): AppLocale {
  if (isSupportedLocale(saved)) {
    return saved
  }

  const preferred = browserLanguages.find(Boolean)?.toLowerCase() ?? ''
  return preferred === 'si' || preferred.startsWith('si-') ? 'si' : DEFAULT_LOCALE
}

const i18n = createI18n({
  legacy: false,
  globalInjection: true,
  locale: initialLocale(),
  fallbackLocale: DEFAULT_LOCALE,
  missingWarn: false,
  fallbackWarn: false,
  messages: {
    en,
    si
  }
})

function syncDocumentLanguage (locale: AppLocale): void {
  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('lang', locale)
  }
}

export function currentLocale (): AppLocale {
  const locale = i18n.global.locale.value
  return isSupportedLocale(locale) ? locale : DEFAULT_LOCALE
}

/** The `Intl` locale tag of the current language. */
export function intlLocale (locale: AppLocale = currentLocale()): string {
  return INTL_LOCALES[locale]
}

/** Switches the language, remembers the choice, and updates `<html lang>`. */
export function setLocale (locale: AppLocale): void {
  i18n.global.locale.value = locale
  syncDocumentLanguage(locale)

  try {
    storage()?.setItem(LOCALE_STORAGE_KEY, locale)
  } catch {
    // Storage can be full or blocked; the choice then lasts for this visit.
  }
}

syncDocumentLanguage(currentLocale())

type TranslateParams = Record<string, unknown>

/**
 * Translates outside components (domain rules, API helpers). Call it when the
 * text is needed rather than at module load, so it follows the current
 * language. With `count`, picks the plural form and provides `{n}`/`{count}`.
 */
export function t (key: string, params?: TranslateParams | number, count?: number): string {
  const translate = i18n.global.t as (...args: unknown[]) => string

  if (typeof params === 'number') {
    return translate(key, params)
  }

  if (count !== undefined) {
    return translate(key, params ?? {}, count)
  }

  return params ? translate(key, params) : translate(key)
}

/** Message parameters for a tab title; a nested message is translated. */
function ownTitleParams (params: Readonly<Record<string, unknown>> = {}): Record<string, unknown> {
  const result: Record<string, unknown> = {}
  Object.keys(params).forEach((name) => {
    const value = params[name] as { key?: unknown, params?: Readonly<Record<string, unknown>> } | undefined
    result[name] = value && typeof value === 'object' && typeof value.key === 'string'
      ? t(value.key, ownTitleParams(value.params))
      : value
  })
  return result
}

/**
 * A page's own title for the browser tab, such as a novel's name, in place of
 * its route title. The app shell clears it on navigation and keeps it when the
 * language changes.
 */
export const pageTitle = ref<string | { key: string, params?: Readonly<Record<string, unknown>> } | null>(null)

/**
 * The browser tab title: the page's own title, else its route title key. The
 * own title is plain text or a message (see `Message`), translated here so it
 * follows the language.
 */
export function documentTitle (titleKey?: string, ownTitle: typeof pageTitle.value = null): string {
  const app = t('app.name')
  const own = typeof ownTitle === 'string' ? ownTitle : ownTitle ? t(ownTitle.key, ownTitleParams(ownTitle.params)) : ''
  const page = own || (titleKey ? t(titleKey) : '')
  return page ? t('app.documentTitle', { page, app }) : app
}

export default i18n
