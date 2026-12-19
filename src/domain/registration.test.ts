import { describe, expect, it } from 'vitest'

import {
  ACCOUNT_CONFLICT_MESSAGE,
  PASSWORD_RULE,
  RegistrationForm,
  registrationErrorFromApi,
  validatePassword,
  validateRegistration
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

  it('rejects the reserved username', () => {
    expect(validateRegistration({ ...valid, username: 'Me' }).username).toBe('This username is not available.')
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
