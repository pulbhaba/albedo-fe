import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import i18n, {
  currentLocale,
  documentTitle,
  initialLocale,
  intlLocale,
  LOCALE_NAMES,
  LOCALE_STORAGE_KEY,
  savedLocale,
  setLocale,
  SUPPORTED_LOCALES,
  t
} from './index'
import { formatDate, formatList, formatNumber } from './format'

function memoryStorage (): Storage {
  const items = new Map<string, string>()
  return {
    get length () { return items.size },
    clear: () => items.clear(),
    getItem: (key) => items.get(key) ?? null,
    key: (index) => Array.from(items.keys())[index] ?? null,
    removeItem: (key) => { items.delete(key) },
    setItem: (key, value) => { items.set(key, String(value)) }
  }
}

describe('initial language', () => {
  it('uses the saved choice first', () => {
    expect(initialLocale('si', ['en-US'])).toBe('si')
    expect(initialLocale('en', ['si-LK'])).toBe('en')
  })

  it('ignores a saved value that is not a supported language', () => {
    expect(initialLocale('fr', ['si'])).toBe('si')
    expect(initialLocale('', ['en'])).toBe('en')
  })

  it('follows the browser when it prefers Sinhala', () => {
    expect(initialLocale(null, ['si'])).toBe('si')
    expect(initialLocale(null, ['si-LK', 'en'])).toBe('si')
    expect(initialLocale(null, ['SI-lk'])).toBe('si')
  })

  it('defaults to English otherwise', () => {
    expect(initialLocale(null, ['en-GB', 'si'])).toBe('en')
    expect(initialLocale(null, ['ta-LK'])).toBe('en')
    expect(initialLocale(null, ['sid'])).toBe('en')
    expect(initialLocale(null, [])).toBe('en')
  })
})

describe('language switch', () => {
  let lang = ''

  beforeEach(() => {
    vi.stubGlobal('localStorage', memoryStorage())
    vi.stubGlobal('document', { documentElement: { setAttribute: (name: string, value: string) => { if (name === 'lang') lang = value } } })
  })

  afterEach(() => {
    setLocale('en')
    vi.unstubAllGlobals()
  })

  it('offers English and Sinhala, each named in itself', () => {
    expect(SUPPORTED_LOCALES).toEqual(['en', 'si'])
    expect(LOCALE_NAMES).toEqual({ en: 'English', si: 'සිංහල' })
  })

  it('switches the text, remembers the choice, and sets <html lang>', () => {
    setLocale('si')

    expect(currentLocale()).toBe('si')
    expect(i18n.global.locale.value).toBe('si')
    expect(t('nav.signOut')).toBe('ඉවත් වන්න')
    expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBe('si')
    expect(lang).toBe('si')
    expect(initialLocale(localStorage.getItem(LOCALE_STORAGE_KEY), ['en'])).toBe('si')

    setLocale('en')

    expect(t('nav.signOut')).toBe('Sign out')
    expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBe('en')
    expect(lang).toBe('en')
  })

  it('still switches when storage is blocked', () => {
    vi.stubGlobal('localStorage', { ...memoryStorage(), setItem: () => { throw new Error('blocked') } })

    expect(() => setLocale('si')).not.toThrow()
    expect(currentLocale()).toBe('si')
  })

  it('starts in English when reading storage throws', () => {
    vi.stubGlobal('localStorage', { ...memoryStorage(), getItem: () => { throw new Error('blocked') } })

    expect(savedLocale()).toBeNull()
    expect(() => initialLocale(undefined, ['en'])).not.toThrow()
    expect(initialLocale(undefined, ['en'])).toBe('en')
  })

  it('uses the agreed Sinhala terms', () => {
    setLocale('si')

    expect(t('login.loginBtn')).toBe('ඇතුළු වන්න')
    expect(t('account.penName')).toBe('කතෘ නාමය')
    expect(t('validation.emailRequired')).toContain('ඇතුළත් කරන්න')
  })

  it('titles the browser tab in the current language', () => {
    expect(documentTitle('routes.library')).toBe('Library · Siththara')
    expect(documentTitle()).toBe('Siththara')

    setLocale('si')

    expect(documentTitle('routes.library')).toBe('පුස්තකාලය · සිත්තරා')
    expect(documentTitle('routes.novel', 'The Long Tide')).toBe('The Long Tide · සිත්තරා')

    // A title kept as a message follows the language.
    const chapterTitle = { key: 'reader.pageTitle', params: { chapter: { key: 'reader.untitledChapter' }, novel: 'The Long Tide' } }
    expect(documentTitle('routes.chapter', chapterTitle)).toBe('නම් නොකළ පරිච්ඡේදය · The Long Tide · සිත්තරා')
    setLocale('en')
    expect(documentTitle('routes.chapter', chapterTitle)).toBe('Untitled chapter · The Long Tide · Siththara')
  })
})

describe('formatting in the selected language', () => {
  afterEach(() => setLocale('en'))

  it('formats numbers and dates with the language, not the browser default', () => {
    const date = Date.UTC(2026, 2, 1, 12)
    const options: Intl.DateTimeFormatOptions = { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' }

    expect(intlLocale()).toBe('en-US')
    expect(formatNumber(12345)).toBe('12,345')
    expect(formatDate(date, options)).toBe('March 1, 2026')

    setLocale('si')

    expect(intlLocale()).toBe('si-LK')
    expect(formatDate(date, options)).toBe(new Intl.DateTimeFormat('si-LK', options).format(date))
    expect(formatDate(date, options)).not.toBe('March 1, 2026')
    expect(formatNumber(12345)).toBe(new Intl.NumberFormat('si-LK').format(12345))
  })

  it('joins lists in the language', () => {
    expect(formatList(['a', 'b', 'c'])).toBe('a, b, and c')
  })
})
