import { describe, expect, it } from 'vitest'

import type { MyAccount } from '@/api/account'
import {
  buildProfileUpdate,
  codePointLength,
  emailInUse,
  formatMemberSince,
  hasDisallowedCharacter,
  hasHiddenCharacter,
  invisibleCharacterMessage,
  passwordRule,
  PasswordForm,
  passwordErrorFromApi,
  ProfileForm,
  profileErrorFromApi,
  profileFormFrom,
  validatePasswordChange,
  validateProfile,
  wrongCurrentPasswordMessage
} from './account'
import { setLocale } from '@/i18n'
import { isMessage, translate } from '@/i18n/message'
import { passwordRule as registrationPasswordRule } from './registration'

/** Messages as the user sees them, in the current language. */
function shown (value: unknown): unknown {
  if (isMessage(value)) return translate(value)
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, isMessage(item) ? translate(item) : item]))
  }
  return value
}

const ACCOUNT: MyAccount = {
  id: 7,
  username: 'dora',
  firstName: 'Dora',
  lastName: null,
  emailAddress: 'dora@example.com',
  displayName: 'Dora Writes',
  roles: ['ROLE_EDITOR'],
  createdTime: '2026-03-01T23:30:00'
}

const form = (changes: Partial<ProfileForm> = {}): ProfileForm => ({ ...profileFormFrom(ACCOUNT), ...changes })

function apiError (status: number, message?: string) {
  return { response: { status, data: message === undefined ? {} : { message, statusCode: status, data: { error: 'x' } } } }
}

describe('pen name characters', () => {
  it('counts code points, not UTF-16 units', () => {
    expect(codePointLength('😀'.repeat(50))).toBe(50)
    expect(shown(validateProfile(form({ displayName: '😀'.repeat(50) })))).toEqual({})
    expect(shown(validateProfile(form({ displayName: '😀'.repeat(51) })).displayName)).toBe('Use at most 50 characters.')
  })

  it('trims before counting', () => {
    expect(shown(validateProfile(form({ displayName: `  ${'a'.repeat(50)}  ` })))).toEqual({})
  })

  it.each([
    ['tab', 'Dora\tWrites'],
    ['line break', 'Dora\nWrites'],
    ['line separator', 'Dora\u2028Writes'],
    ['right-to-left override', 'Dora\u202EWrites'],
    ['zero-width space', 'Dora\u200BWrites'],
    ['byte-order mark', 'Do\uFEFFra'],
    ['lone surrogate', 'Dora\uD800'],
    ['leading zero-width joiner', '\u200DDora'],
    ['trailing zero-width joiner', 'Dora\u200D'],
    ['joiner next to a format character', 'Do\u200D\u200Bra'],
    ['leading zero-width non-joiner', '\u200Cසිත්තර'],
    ['trailing zero-width non-joiner', 'සිත්තර\u200C'],
    ['doubled joiner', 'සිත්\u200D\u200Dතර'],
    ['joiner followed by a non-joiner', 'සිත්\u200D\u200Cතර'],
    ['joiner after a space', 'Dora \u200DWrites'],
    ['non-joiner before a space', 'Dora\u200C Writes'],
    ['joiner next to a right-to-left override', 'Do\u202E\u200Dra'],
    ['lone joiner', '\u200C'],
    ['private-use character', 'Do\uE000ra'],
    ['word joiner', 'Dora\u2060Writes'],
    ['left-to-right isolate', 'Dora\u2066Writes'],
    ['right-to-left isolate', 'Dora\u2067Writes'],
    ['first strong isolate', 'Dora\u2068Writes'],
    ['pop directional isolate', 'Dora\u2069Writes'],
    ['tag character', 'Dora\u{E0041}Writes'],
    ['joiner at the start before a virama', '\u200D\u094Dष'],
    ['joiner after a Hangul filler', 'Do\u3164\u200Dra'],
    ['joiner before a Hangul choseong filler', 'Do\u200D\u115Fra'],
    ['joiner after a Hangul jungseong filler', 'Do\u1160\u200Dra'],
    ['joiner before a halfwidth Hangul filler', 'Do\u200D\uFFA0ra'],
    ['joiner after a Braille blank', 'Do\u2800\u200Dra'],
    ['joiner before a combining grapheme joiner', 'Do\u200D\u034Fra'],
    ['joiner after a standalone variation selector', '\uFE0F\u200Dra'],
    ['joiner before a variation selector', 'Do\u200D\uFE0Fra'],
    ['joiner after doubled variation selectors', 'Do\uFE0F\uFE0F\u200Dra'],
    ['joiner after a standalone Mongolian variation selector', '\u180B\u200Dra']
  ])('rejects a %s', (_, value) => {
    expect(hasDisallowedCharacter(value)).toBe(true)
    expect(shown(validateProfile(form({ displayName: value })).displayName)).toBe(translate(invisibleCharacterMessage()))
  })

  it('allows a zero-width joiner between visible characters', () => {
    const family = '👩\u200D👩\u200D👧'
    expect(hasDisallowedCharacter(family)).toBe(false)
    expect(hasDisallowedCharacter('සිත්\u200Dතර')).toBe(false)
  })

  it('allows Sinhala pen names with a joiner or non-joiner between letters', () => {
    const withJoiner = 'ශ්\u200Dරී ලංකා'
    const withNonJoiner = 'සිත්\u200Cතර'
    expect(hasDisallowedCharacter(withJoiner)).toBe(false)
    expect(hasDisallowedCharacter(withNonJoiner)).toBe(false)
    expect(shown(validateProfile(form({ displayName: withJoiner, firstName: withNonJoiner })))).toEqual({})
  })

  it('allows an emoji sequence with a variation selector', () => {
    expect(hasDisallowedCharacter('\u{1F3F3}\uFE0F\u200D\u{1F308}')).toBe(false)
    expect(hasDisallowedCharacter('\u2764\uFE0F\u200D\u{1F525}')).toBe(false)
  })

  it('accepts unassigned code points, which may be newer emoji the browser does not know yet', () => {
    expect(hasDisallowedCharacter('Do\u0378ra')).toBe(false)
    expect(shown(validateProfile(form({ displayName: 'Do\u0378ra' })).displayName)).toBeUndefined()
  })

  it.each([
    ['before an unassigned code point', 'Do\u200D\u0378ra'],
    ['after an unassigned code point', 'Do\u0378\u200Cra'],
    ['between unassigned code points', '\u0378\u200D\u0379']
  ])('allows a joiner %s', (_, value) => {
    expect(hasDisallowedCharacter(value)).toBe(false)
    expect(shown(validateProfile(form({ displayName: value })).displayName)).toBeUndefined()
  })

  it.each([
    ['Malayalam chillu before a space', 'അവന\u0d4d\u200d പോയി'],
    ['Kannada joiner at the end', 'ಕ\u0ccd\u200d'],
    ['Devanagari non-joiner and joiner pair', 'क\u094d\u200c\u200dष'],
    ['Sinhala joiner after al-lakuna', 'ශ්\u200Dරී']
  ])('allows a joiner right after a virama: %s', (_, value) => {
    expect(hasDisallowedCharacter(value)).toBe(false)
    expect(shown(validateProfile(form({ displayName: value })).displayName)).toBeUndefined()
  })
})

describe('hidden characters in email addresses', () => {
  it.each([
    ['zero-width joiner', 'do\u200Dra@example.com'],
    ['zero-width non-joiner', 'do\u200Cra@example.com'],
    ['zero-width space', 'do\u200Bra@example.com'],
    ['right-to-left override', 'do\u202Era@example.com'],
    ['private-use character', 'do\uE000ra@example.com'],
    ['unassigned code point', 'Do\u0378ra@example.com'],
    ['joiner after a virama', 'क\u094d\u200dष@example.com']
  ])('rejects a %s', (_, value) => {
    expect(hasHiddenCharacter(value)).toBe(true)
    expect(shown(validateProfile(form({ emailAddress: value })).emailAddress)).toBe('Enter a valid email address.')
  })

  it('accepts a plain address', () => {
    expect(hasHiddenCharacter('dora@example.com')).toBe(false)
  })
})

describe('profile validation', () => {
  it('accepts the loaded account and blank optional fields', () => {
    expect(shown(validateProfile(form()))).toEqual({})
    expect(shown(validateProfile(form({ displayName: '  ', firstName: '', lastName: '' })))).toEqual({})
  })

  it('limits first and last names to 100 characters', () => {
    const errors = validateProfile(form({ firstName: 'a'.repeat(101), lastName: 'b'.repeat(100) }))
    expect(shown(errors)).toEqual({ firstName: 'Use at most 100 characters.' })
  })

  it('requires a valid email address', () => {
    expect(shown(validateProfile(form({ emailAddress: '  ' })).emailAddress)).toMatch(/cannot be removed/)
    expect(shown(validateProfile(form({ emailAddress: 'not-an-address' })).emailAddress)).toBe('Enter a valid email address.')
    expect(shown(validateProfile(form({ emailAddress: `${'a'.repeat(250)}@b.cd` })).emailAddress)).toBe('Enter a valid email address.')
  })
})

describe('profile update body', () => {
  it('is empty when nothing changed', () => {
    expect(buildProfileUpdate(ACCOUNT, form({ displayName: ' Dora Writes ' }))).toEqual({})
  })

  it('sends only changed fields, trimmed, with null for cleared names', () => {
    expect(buildProfileUpdate(ACCOUNT, form({
      displayName: '',
      lastName: ' Explorer ',
      emailAddress: ' new@example.com '
    }))).toEqual({ displayName: null, lastName: 'Explorer', emailAddress: 'new@example.com' })
  })
})

describe('profile errors from the service', () => {
  it('shows a 409 on the email field', () => {
    expect(shown(profileErrorFromApi(apiError(409, translate(emailInUse()))))).toEqual({ emailAddress: translate(emailInUse()) })
  })

  it('maps 400 messages to their fields', () => {
    expect(shown(profileErrorFromApi(apiError(400, 'displayName must be at most 50 characters.'))))
      .toEqual({ displayName: 'Use at most 50 characters.' })
    expect(shown(profileErrorFromApi(apiError(400, 'lastName must not contain control or invisible formatting characters.'))))
      .toEqual({ lastName: translate(invisibleCharacterMessage()) })
    expect(shown(profileErrorFromApi(apiError(400, 'emailAddress must be a valid email address.'))))
      .toEqual({ emailAddress: 'Enter a valid email address.' })
    expect(shown(profileErrorFromApi(apiError(400, 'These fields cannot be changed here: username.'))))
      .toEqual({ form: 'Some of these details cannot be changed here.' })
  })

  it('never shows the service text', () => {
    expect(shown(profileErrorFromApi(apiError(400, 'Request body is missing or malformed.'))))
      .toEqual({ form: 'The request was not accepted. Check the details and try again.' })
    expect(shown(profileErrorFromApi(apiError(400, 'firstName is odd.')))).toEqual({ firstName: 'Check this value.' })
  })

  it('reports network and server failures on the form', () => {
    expect(shown(profileErrorFromApi(new Error('offline')).form)).toMatch(/Could not reach/)
    expect(shown(profileErrorFromApi(apiError(500, 'boom')).form)).toBe('Could not save your profile. Please try again.')
  })
})

describe('password change', () => {
  const valid: PasswordForm = {
    currentPassword: 'Old-password-1',
    newPassword: 'New-password-2',
    confirmPassword: 'New-password-2'
  }

  it('reuses the sign-up password rule', () => {
    expect(translate(passwordRule())).toBe(translate(registrationPasswordRule()))
    expect(shown(validatePasswordChange(valid))).toEqual({})
    expect(shown(validatePasswordChange({ ...valid, newPassword: 'weak', confirmPassword: 'weak' })))
      .toEqual({ newPassword: translate(passwordRule()) })
  })

  it('requires the current password and a matching confirmation', () => {
    expect(shown(validatePasswordChange({ currentPassword: '', newPassword: valid.newPassword, confirmPassword: 'other' })))
      .toEqual({ currentPassword: 'Enter your current password.', confirmPassword: 'The passwords do not match.' })
    expect(shown(validatePasswordChange({ ...valid, confirmPassword: '' }).confirmPassword)).toBe('Enter the new password again.')
  })

  it('maps service errors', () => {
    expect(shown(passwordErrorFromApi(apiError(403, 'Current password is incorrect.'))))
      .toEqual({ currentPassword: translate(wrongCurrentPasswordMessage()) })
    expect(shown(passwordErrorFromApi(apiError(403, 'The account cannot change its password right now.')).form))
      .toMatch(/locked/)
    expect(shown(passwordErrorFromApi(apiError(400, 'Password must be at least 12 characters and contain an uppercase letter.'))))
      .toEqual({ newPassword: translate(passwordRule()) })
    expect(shown(passwordErrorFromApi(apiError(400, 'currentPassword is required.'))))
      .toEqual({ currentPassword: 'Enter your current password.' })
    expect(shown(passwordErrorFromApi(new Error('offline')).form)).toMatch(/Could not reach/)
    expect(shown(passwordErrorFromApi(apiError(502)).form)).toBe('Could not change your password. Please try again.')
  })
})

describe('member since', () => {
  it('uses the calendar date of createdTime', () => {
    expect(formatMemberSince(ACCOUNT.createdTime)).toBe('March 1, 2026')
    expect(formatMemberSince(null)).toBe('')
    expect(formatMemberSince('garbage')).toBe('')
  })

  it('follows the selected language', () => {
    setLocale('si')
    try {
      expect(formatMemberSince(ACCOUNT.createdTime)).toBe(new Intl.DateTimeFormat('si-LK', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' }).format(Date.UTC(2026, 2, 1)))
      expect(formatMemberSince(ACCOUNT.createdTime)).not.toBe('March 1, 2026')
      expect(shown(passwordErrorFromApi(new Error('offline')).form)).not.toMatch(/[A-Za-z]{3}/)
    } finally {
      setLocale('en')
    }
  })
})
