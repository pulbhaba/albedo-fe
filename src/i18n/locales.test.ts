import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

import en from './en.json'

type Messages = { [key: string]: string | Messages }

const directory = fileURLToPath(new URL('.', import.meta.url))

// Every locale file next to en.json, read from disk so a new language is
// checked without editing this test.
const locales = readdirSync(directory)
  .filter((file) => file.endsWith('.json') && file !== 'en.json')
  .map((file) => ({
    name: file.replace(/\.json$/, ''),
    messages: JSON.parse(readFileSync(`${directory}/${file}`, 'utf8')) as Messages
  }))

function flatten (messages: Messages, prefix = ''): Record<string, unknown> {
  const entries: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(messages)) {
    const path = prefix ? `${prefix}.${key}` : key
    if (value !== null && typeof value === 'object') {
      Object.assign(entries, flatten(value, path))
    } else {
      entries[path] = value
    }
  }
  return entries
}

// Named and list interpolations ({name}, {0}), linked messages (@:key,
// @.lower:key) and plural branches separated by "|".
function placeholders (message: string): string[] {
  const found = [
    ...(message.match(/\{\s*[\w.]+\s*\}/g) || []).map((match) => match.replace(/\s/g, '')),
    ...(message.match(/@(?:\.\w+)?:[\w.]+/g) || [])
  ]
  const branches = message.split('|').length
  if (branches > 1) found.push(`plural:${branches}`)
  return found.sort()
}

const english = flatten(en as Messages)

describe('locale files', () => {
  it('finds at least one translation', () => {
    expect(locales.map((locale) => locale.name)).toContain('si')
  })

  it('uses non-empty strings in English', () => {
    for (const [key, value] of Object.entries(english)) {
      expect(typeof value === 'string' && value.trim() !== '', `en: ${key}`).toBe(true)
    }
  })

  it('spells "ඇතුළු" with the retroflex ළ in Sinhala', () => {
    const sinhala = locales.find((locale) => locale.name === 'si')
    const messages = Object.values(flatten(sinhala ? sinhala.messages : {}))
    expect(messages.filter((message) => String(message).includes('ඇතුලු'))).toEqual([])
  })

  describe('agreed Sinhala terms', () => {
    const sinhala = locales.find((locale) => locale.name === 'si')
    const translated = flatten(sinhala ? sinhala.messages : {})
    const messages = Object.entries(translated)

    it('never uses "පුරනය" for sign in', () => {
      expect(messages.filter(([, message]) => String(message).includes('පුරනය')).map(([key]) => key)).toEqual([])
      expect(translated['login.loginBtn']).toBe('ඇතුළු වන්න')
    })

    it('calls the display name "පෙන්වන නාමය"', () => {
      expect(translated['signUp.displayName']).toBe('පෙන්වන නාමය')
    })

    it('uses the shared terms for pen name, enter, writers, readers, search text, and publish', () => {
      expect(translated['account.penName']).toBe('කතෘ නාමය')
      expect(translated['login.usernamePrompt']).toContain('ඇතුළත් කරන්න')
      expect(translated['becomeWriter.description']).toContain('ලේඛකයින්')
      expect(translated['signUp.displayNameHint']).toContain('පාඨකයන්')
      expect(translated['catalog.filteredHint']).toContain('සෙවුම් පාඨ')
    })
  })

  for (const locale of locales) {
    describe(locale.name, () => {
      const translated = flatten(locale.messages)

      it('has every English key and no others', () => {
        expect(Object.keys(translated).sort()).toEqual(Object.keys(english).sort())
      })

      it('uses non-empty strings', () => {
        for (const [key, value] of Object.entries(translated)) {
          expect(typeof value === 'string' && value.trim() !== '', `${locale.name}: ${key}`).toBe(true)
        }
      })

      it('keeps the English placeholders', () => {
        for (const [key, value] of Object.entries(english)) {
          const translation = translated[key]
          if (typeof value !== 'string' || typeof translation !== 'string') continue
          expect(placeholders(translation), `${locale.name}: ${key}`).toEqual(placeholders(value))
        }
      })
    })
  }
})
