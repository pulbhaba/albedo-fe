import { describe, expect, it } from 'vitest'

import {
  ACCOUNT_CONFLICT_MESSAGE,
  PASSWORD_RULE,
  RegistrationForm,
  registrationErrorFromApi,
  USERNAME_NOT_AVAILABLE,
  USERNAME_RULE,
  validatePassword,
  validateRegistration,
  validateUsername
} from './registration'

const valid: RegistrationForm = {
  username: 'dora',
  displayName: 'Dora the Writer',
  emailAddress: 'dora@example.com',
  password: 'Correct-horse-1',
  confirmPassword: 'Correct-horse-1'
}

describe('sign-up validation', () => {
  it('accepts a complete form and an empty display name', () => {
    expect(validateRegistration(valid)).toEqual({})
    expect(validateRegistration({ ...valid, displayName: '  ' })).toEqual({})
  })

  it('mirrors the auth service password policy', () => {
    expect(validatePassword('Correct-horse-1')).toBeUndefined()
    expect(validatePassword('Short-1a')).toBe(PASSWORD_RULE)
    expect(validatePassword('alllowercase-123')).toBe(PASSWORD_RULE)
    expect(validatePassword('NoDigitsHere-abc')).toBe(PASSWORD_RULE)
    expect(validatePassword('NoSymbols12345abc')).toBe(PASSWORD_RULE)
    expect(validatePassword('Has space-123abc')).toBe(PASSWORD_RULE)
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
    expect(validateRegistration({ ...valid, displayName: '\u{1F4DA}'.repeat(50) })).toEqual({})
    expect(validateRegistration({ ...valid, displayName: '\u{1F4DA}'.repeat(51) }).displayName).toBeTruthy()
  })

  it('rejects reserved usernames ignoring case', () => {
    expect(validateRegistration({ ...valid, username: 'Me' }).username).toBe(USERNAME_NOT_AVAILABLE)
    for (const name of ['api', 'USER', 'users', 'Public', 'oauth2', 'login', 'logout', 'null', 'Undefined']) {
      expect(validateUsername(name)).toBe(USERNAME_NOT_AVAILABLE)
    }
  })

  it('mirrors the auth service username rule', () => {
    for (const name of ['abc', 'a'.repeat(32), 'dora.writer', 'Dora_99', '9lives', 'a-b.c_d', 'me2', 'users1']) {
      expect(validateUsername(name)).toBeUndefined()
    }

    for (const name of ['ab', 'a'.repeat(33), '_dora', '-dora', '.dora', 'dora.', 'do..ra', 'two words', 'dóra', 'dora!', 'do/ra', 'dora\n']) {
      expect(validateUsername(name)).toBe(USERNAME_RULE)
    }

    expect(validateUsername('')).toBe('Choose a username.')
  })

  it('trims the username before checking it, as the form sends it trimmed', () => {
    expect(validateRegistration({ ...valid, username: '  dora  ' }).username).toBeUndefined()
  })
})

describe('sign-up service errors', () => {
  const apiError = (status: number, message?: string) => ({ response: { status, data: message ? { message } : {} } })

  it('maps service messages to fields', () => {
    expect(registrationErrorFromApi(apiError(400, 'This username is not available.'))).toEqual({
      username: 'This username is not available.'
    })
    expect(registrationErrorFromApi(apiError(400, 'Password must be at least 12 characters.')).password).toBeTruthy()
    expect(registrationErrorFromApi(apiError(400, 'displayName must be at most 50 characters.'))).toEqual({
      displayName: 'Display name must be at most 50 characters.'
    })
    expect(registrationErrorFromApi(apiError(400, 'emailAddress must be a valid email address.')).emailAddress).toBeTruthy()
  })

  it('shows the service username rule with a capital letter', () => {
    expect(registrationErrorFromApi(apiError(400,
      "username must be 3 to 32 characters of ASCII letters, digits, '_', '-' or '.', start with a letter or digit, and not contain '..' or end with '.'."
    ))).toEqual({ username: USERNAME_RULE })
    expect(USERNAME_RULE).toBe(
      "Username must be 3 to 32 characters of ASCII letters, digits, '_', '-' or '.', start with a letter or digit, and not contain '..' or end with '.'."
    )
  })

  it('shows a taken email address as taken, not as invalid', () => {
    expect(registrationErrorFromApi(apiError(409, 'This email address is already used by another account.'))).toEqual({
      emailAddress: 'This email address is already used by another account.'
    })
  })

  it('places a duplicate username conflict on the username field', () => {
    expect(registrationErrorFromApi(apiError(409, 'This username is already taken.'))).toEqual({
      username: 'This username is already taken.'
    })
  })

  it('shows a generic conflict as a form-level error', () => {
    expect(registrationErrorFromApi(apiError(409, 'An account with these details already exists.'))).toEqual({
      form: 'An account with these details already exists.'
    })
    expect(registrationErrorFromApi(apiError(409))).toEqual({ form: ACCOUNT_CONFLICT_MESSAGE })
  })

  it('falls back to a form-level message', () => {
    expect(registrationErrorFromApi(apiError(500)).form).toBeTruthy()
    expect(registrationErrorFromApi(new Error('offline')).form).toMatch(/reach/)
    expect(registrationErrorFromApi(apiError(400, 'Request body is missing or malformed.'))).toEqual({
      form: 'Request body is missing or malformed.'
    })
  })
})
