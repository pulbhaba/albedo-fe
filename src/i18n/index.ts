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
export function initialLocale (
  saved: string | null = storage()?.getItem(LOCALE_STORAGE_KEY) ?? null,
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

/** The browser tab title for a page title key. */
export function documentTitle (titleKey?: string): string {
  const app = t('app.name')
  return titleKey ? t('app.documentTitle', { page: t(titleKey), app }) : app
}

export default i18n
