import { describe, expect, it } from 'vitest'

import type { MyAccount } from '@/api/account'
import {
  buildProfileUpdate,
  codePointLength,
  EMAIL_IN_USE_MESSAGE,
  formatMemberSince,
  hasDisallowedCharacter,
  hasHiddenCharacter,
  INVISIBLE_CHARACTER_MESSAGE,
  PASSWORD_RULE,
  PasswordForm,
  passwordErrorFromApi,
  ProfileForm,
  profileErrorFromApi,
  profileFormFrom,
  validatePasswordChange,
  validateProfile,
  WRONG_CURRENT_PASSWORD_MESSAGE
} from './account'
import { PASSWORD_RULE as REGISTRATION_PASSWORD_RULE } from './registration'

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
    expect(validateProfile(form({ displayName: '😀'.repeat(50) }))).toEqual({})
    expect(validateProfile(form({ displayName: '😀'.repeat(51) })).displayName).toBe('Use at most 50 characters.')
  })

  it('trims before counting', () => {
    expect(validateProfile(form({ displayName: `  ${'a'.repeat(50)}  ` }))).toEqual({})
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
    ['lone joiner', '\u200C']
  ])('rejects a %s', (_, value) => {
    expect(hasDisallowedCharacter(value)).toBe(true)
    expect(validateProfile(form({ displayName: value })).displayName).toBe(INVISIBLE_CHARACTER_MESSAGE)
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
    expect(validateProfile(form({ displayName: withJoiner, firstName: withNonJoiner }))).toEqual({})
  })

  it('allows an emoji sequence with a variation selector', () => {
    expect(hasDisallowedCharacter('\u{1F3F3}\uFE0F\u200D\u{1F308}')).toBe(false)
  })
})

describe('hidden characters in email addresses', () => {
  it.each([
    ['zero-width joiner', 'do\u200Dra@example.com'],
    ['zero-width non-joiner', 'do\u200Cra@example.com'],
    ['zero-width space', 'do\u200Bra@example.com'],
    ['right-to-left override', 'do\u202Era@example.com']
  ])('rejects a %s', (_, value) => {
    expect(hasHiddenCharacter(value)).toBe(true)
    expect(validateProfile(form({ emailAddress: value })).emailAddress).toBe('Enter a valid email address.')
  })

  it('accepts a plain address', () => {
    expect(hasHiddenCharacter('dora@example.com')).toBe(false)
  })
})

describe('profile validation', () => {
  it('accepts the loaded account and blank optional fields', () => {
    expect(validateProfile(form())).toEqual({})
    expect(validateProfile(form({ displayName: '  ', firstName: '', lastName: '' }))).toEqual({})
  })

  it('limits first and last names to 100 characters', () => {
    const errors = validateProfile(form({ firstName: 'a'.repeat(101), lastName: 'b'.repeat(100) }))
    expect(errors).toEqual({ firstName: 'Use at most 100 characters.' })
  })

  it('requires a valid email address', () => {
    expect(validateProfile(form({ emailAddress: '  ' })).emailAddress).toMatch(/cannot be removed/)
    expect(validateProfile(form({ emailAddress: 'not-an-address' })).emailAddress).toBe('Enter a valid email address.')
    expect(validateProfile(form({ emailAddress: `${'a'.repeat(250)}@b.cd` })).emailAddress).toBe('Enter a valid email address.')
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
    expect(profileErrorFromApi(apiError(409, EMAIL_IN_USE_MESSAGE))).toEqual({ emailAddress: EMAIL_IN_USE_MESSAGE })
  })

  it('maps 400 messages to their fields', () => {
    expect(profileErrorFromApi(apiError(400, 'displayName must be at most 50 characters.')))
      .toEqual({ displayName: 'Pen name must be at most 50 characters.' })
    expect(profileErrorFromApi(apiError(400, 'lastName must not contain control or invisible formatting characters.')))
      .toEqual({ lastName: INVISIBLE_CHARACTER_MESSAGE })
    expect(profileErrorFromApi(apiError(400, 'emailAddress must be a valid email address.')))
      .toEqual({ emailAddress: 'Enter a valid email address.' })
    expect(profileErrorFromApi(apiError(400, 'These fields cannot be changed here: username.')))
      .toEqual({ form: 'These fields cannot be changed here: username.' })
  })

  it('reports network and server failures on the form', () => {
    expect(profileErrorFromApi(new Error('offline')).form).toMatch(/Could not reach/)
    expect(profileErrorFromApi(apiError(500, 'boom')).form).toBe('Could not save your profile. Please try again.')
  })
})

describe('password change', () => {
  const valid: PasswordForm = {
    currentPassword: 'Old-password-1',
    newPassword: 'New-password-2',
    confirmPassword: 'New-password-2'
  }

  it('reuses the sign-up password rule', () => {
    expect(PASSWORD_RULE).toBe(REGISTRATION_PASSWORD_RULE)
    expect(validatePasswordChange(valid)).toEqual({})
    expect(validatePasswordChange({ ...valid, newPassword: 'weak', confirmPassword: 'weak' }))
      .toEqual({ newPassword: PASSWORD_RULE })
  })

  it('requires the current password and a matching confirmation', () => {
    expect(validatePasswordChange({ currentPassword: '', newPassword: valid.newPassword, confirmPassword: 'other' }))
      .toEqual({ currentPassword: 'Enter your current password.', confirmPassword: 'The passwords do not match.' })
    expect(validatePasswordChange({ ...valid, confirmPassword: '' }).confirmPassword).toBe('Enter the new password again.')
  })

  it('maps service errors', () => {
    expect(passwordErrorFromApi(apiError(403, 'Current password is incorrect.')))
      .toEqual({ currentPassword: WRONG_CURRENT_PASSWORD_MESSAGE })
    expect(passwordErrorFromApi(apiError(403, 'The account cannot change its password right now.')).form)
      .toMatch(/locked/)
    expect(passwordErrorFromApi(apiError(400, 'Password must be at least 12 characters and contain an uppercase letter.')))
      .toEqual({ newPassword: 'Password must be at least 12 characters and contain an uppercase letter.' })
    expect(passwordErrorFromApi(apiError(400, 'currentPassword is required.')))
      .toEqual({ currentPassword: 'Enter your current password.' })
    expect(passwordErrorFromApi(new Error('offline')).form).toMatch(/Could not reach/)
    expect(passwordErrorFromApi(apiError(502)).form).toBe('Could not change your password. Please try again.')
  })
})

describe('member since', () => {
  it('uses the calendar date of createdTime', () => {
    expect(formatMemberSince(ACCOUNT.createdTime)).toBe('March 1, 2026')
    expect(formatMemberSince(null)).toBe('')
    expect(formatMemberSince('garbage')).toBe('')
  })
})
