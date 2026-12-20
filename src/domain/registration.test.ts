import { describe, expect, it } from 'vitest'

import {
  accountConflict,
  emailInUse,
  passwordRule,
  RegistrationForm,
  registrationErrorFromApi,
  usernameNotAvailable,
  usernameRule,
  validatePassword,
  validateRegistration,
  validateUsername
} from './registration'
import { isMessage, translate } from '@/i18n/message'

/** Messages as the user sees them, in the current language. */
function shown (value: unknown): unknown {
  if (isMessage(value)) return translate(value)
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, isMessage(item) ? translate(item) : item]))
  }
  return value
}

const valid: RegistrationForm = {
  username: 'dora',
  displayName: 'Dora the Writer',
  emailAddress: 'dora@example.com',
  password: 'Correct-horse-1',
  confirmPassword: 'Correct-horse-1'
}

describe('sign-up validation', () => {
  it('accepts a complete form and an empty display name', () => {
    expect(shown(validateRegistration(valid))).toEqual({})
    expect(shown(validateRegistration({ ...valid, displayName: '  ' }))).toEqual({})
  })

  it('mirrors the auth service password policy', () => {
    expect(shown(validatePassword('Correct-horse-1'))).toBeUndefined()
    expect(shown(validatePassword('Short-1a'))).toBe(translate(passwordRule()))
    expect(shown(validatePassword('alllowercase-123'))).toBe(translate(passwordRule()))
    expect(shown(validatePassword('NoDigitsHere-abc'))).toBe(translate(passwordRule()))
    expect(shown(validatePassword('NoSymbols12345abc'))).toBe(translate(passwordRule()))
    expect(shown(validatePassword('Has space-123abc'))).toBe(translate(passwordRule()))
  })

  it('reports each invalid field', () => {
    const errors = validateRegistration({
      username: 'two words',
      displayName: 'x'.repeat(51),
      emailAddress: 'not-an-address',
      password: 'weak',
      confirmPassword: 'other'
    })

    expect(Object.keys(errors).sort()).toEqual(
      ['confirmPassword', 'displayName', 'emailAddress', 'password', 'username']
    )
  })

  it('counts display name characters rather than UTF-16 units', () => {
    expect(shown(validateRegistration({ ...valid, displayName: '\u{1F4DA}'.repeat(50) }))).toEqual({})
    expect(shown(validateRegistration({ ...valid, displayName: '\u{1F4DA}'.repeat(51) }).displayName)).toBeTruthy()
  })

  it('rejects reserved usernames ignoring case', () => {
    expect(shown(validateRegistration({ ...valid, username: 'Me' }).username)).toBe(translate(usernameNotAvailable()))
    for (const name of ['api', 'USER', 'users', 'Public', 'oauth2', 'login', 'logout', 'null', 'Undefined']) {
      expect(shown(validateUsername(name))).toBe(translate(usernameNotAvailable()))
    }
  })

  it('mirrors the auth service username rule', () => {
    for (const name of ['abc', 'a'.repeat(32), 'dora.writer', 'Dora_99', '9lives', 'a-b.c_d', 'me2', 'users1']) {
      expect(shown(validateUsername(name))).toBeUndefined()
    }

    for (const name of ['ab', 'a'.repeat(33), '_dora', '-dora', '.dora', 'dora.', 'do..ra', 'two words', 'dóra', 'dora!', 'do/ra', 'dora\n']) {
      expect(shown(validateUsername(name))).toBe(translate(usernameRule()))
    }

    expect(shown(validateUsername(''))).toBe('Choose a username.')
  })

  it('trims the username before checking it, as the form sends it trimmed', () => {
    expect(shown(validateRegistration({ ...valid, username: '  dora  ' }).username)).toBeUndefined()
  })
})

describe('sign-up service errors', () => {
  const apiError = (status: number, message?: string) => ({ response: { status, data: message ? { message } : {} } })

  it('maps service messages to fields', () => {
    expect(shown(registrationErrorFromApi(apiError(400, 'This username is not available.')))).toEqual({
      username: translate(usernameNotAvailable())
    })
    expect(shown(registrationErrorFromApi(apiError(400, 'Password must be at least 12 characters.')).password)).toBeTruthy()
    expect(shown(registrationErrorFromApi(apiError(400, 'displayName must be at most 50 characters.')))).toEqual({
      displayName: 'Use at most 50 characters.'
    })
    expect(shown(registrationErrorFromApi(apiError(400, 'emailAddress must be a valid email address.')).emailAddress)).toBeTruthy()
  })

  it('shows the username rule for a malformed username', () => {
    expect(shown(registrationErrorFromApi(apiError(400,
      "username must be 3 to 32 characters of ASCII letters, digits, '_', '-' or '.', start with a letter or digit, and not contain '..' or end with '.'."
    )))).toEqual({ username: translate(usernameRule()) })
    expect(translate(usernameRule())).toBe(
      "Username must be 3 to 32 characters of ASCII letters, digits, '_', '-' or '.', start with a letter or digit, and not contain '..' or end with '.'."
    )
  })

  it('shows a taken email address as taken, not as invalid', () => {
    expect(shown(registrationErrorFromApi(apiError(409, 'This email address is already used by another account.')))).toEqual({
      emailAddress: translate(emailInUse())
    })
  })

  it('places a duplicate username conflict on the username field', () => {
    expect(shown(registrationErrorFromApi(apiError(409, 'This username is already taken.')))).toEqual({
      username: translate(usernameNotAvailable())
    })
  })

  it('shows a generic conflict as a form-level error', () => {
    expect(shown(registrationErrorFromApi(apiError(409, 'An account with these details already exists.')))).toEqual({
      form: translate(accountConflict())
    })
    expect(shown(registrationErrorFromApi(apiError(409)))).toEqual({ form: translate(accountConflict()) })
  })

  it('falls back to a form-level message', () => {
    expect(shown(registrationErrorFromApi(apiError(500)).form)).toBeTruthy()
    expect(shown(registrationErrorFromApi(new Error('offline')).form)).toMatch(/reach/)
    expect(shown(registrationErrorFromApi(apiError(400, 'Request body is missing or malformed.')))).toEqual({
      form: 'The request was not accepted. Check the details and try again.'
    })
  })
})
