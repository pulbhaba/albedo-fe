/**
 * Client-side checks for the sign-up form. They mirror the auth service rules
 * (`UsernamePolicy`, `PasswordPolicy`, `AccountFieldPolicy`) so most mistakes are reported before
 * a request is sent; the service remains the authority. Messages are
 * `Message` values, translated when shown, so they follow a language switch.
 */

import { Message, msg } from '@/i18n/message'
import { httpStatus, isNetworkError, serverMessage } from '@/i18n/serverErrors'

export interface RegistrationForm {
  username: string
  displayName: string
  emailAddress: string
  password: string
  confirmPassword: string
}

export type RegistrationField = keyof RegistrationForm

export type RegistrationErrors = Partial<Record<RegistrationField | 'form', Message>>

export const USERNAME_MIN_LENGTH = 3
export const USERNAME_MAX_LENGTH = 32
export const DISPLAY_NAME_MAX_LENGTH = 50
export const EMAIL_MAX_LENGTH = 254
export const PASSWORD_MIN_LENGTH = 12

export function passwordRule (): Message {
  return msg('validation.passwordRule', { min: PASSWORD_MIN_LENGTH })
}

/** The auth service's `UsernamePolicy.INVALID_MESSAGE`. */
export function usernameRule (): Message {
  return msg('validation.usernameRule', { min: USERNAME_MIN_LENGTH, max: USERNAME_MAX_LENGTH })
}

/** The auth service's `UsernamePolicy.NOT_AVAILABLE_MESSAGE`. */
export function usernameNotAvailable (): Message {
  return msg('validation.usernameNotAvailable')
}

export function emailInUse (): Message {
  return msg('validation.emailInUse')
}

export function accountConflict (): Message {
  return msg('validation.accountConflict')
}

/** "Use at most {max} characters." */
export function maxLengthMessage (max: number): Message {
  return msg('validation.maxLength', { max })
}

/** Names that would be ambiguous in URLs (`UsernamePolicy.RESERVED`), compared ignoring case. */
export const RESERVED_USERNAMES: readonly string[] = [
  'me', 'api', 'user', 'users', 'public', 'oauth2', 'login', 'logout', 'null', 'undefined'
]

/** `UsernamePolicy.PATTERN`: length, allowed characters, first character, and dots. */
const USERNAME_PATTERN = /^(?=.{3,32}$)(?!.*\.\.)[A-Za-z0-9][A-Za-z0-9_.-]*[A-Za-z0-9_-]$/

/**
 * Checks a username against the auth service rule, in the service's order:
 * reserved names first, then the format.
 */
export function validateUsername (username: string): Message | undefined {
  if (!username) {
    return msg('validation.usernameRequired')
  }

  if (RESERVED_USERNAMES.includes(username.toLowerCase())) {
    return usernameNotAvailable()
  }

  return USERNAME_PATTERN.test(username) ? undefined : usernameRule()
}

// Unicode property escapes are built with RegExp so the TypeScript target
// (ES5 syntax) does not reject the `u` flag; browsers in the support matrix
// all implement them.
/* eslint-disable prefer-regex-literals */
const CONTROL_CHARACTERS = new RegExp('[\\p{Cc}\\u2028\\u2029]', 'u')
const UPPERCASE = new RegExp('\\p{Lu}', 'u')
const LOWERCASE = new RegExp('\\p{Ll}', 'u')
const DIGIT = new RegExp('\\p{Nd}', 'u')
const ONLY_LETTERS_AND_DIGITS = new RegExp('^[\\p{L}\\p{Nd}]*$', 'u')
/* eslint-enable prefer-regex-literals */

function characterCount (value: string): number {
  return Array.from(value).length
}

export function validatePassword (password: string): Message | undefined {
  if (
    password.length < PASSWORD_MIN_LENGTH ||
    /\s/.test(password) ||
    !UPPERCASE.test(password) ||
    !LOWERCASE.test(password) ||
    !DIGIT.test(password) ||
    ONLY_LETTERS_AND_DIGITS.test(password)
  ) {
    return passwordRule()
  }

  return undefined
}

export function validateRegistration (form: RegistrationForm): RegistrationErrors {
  const errors: RegistrationErrors = {}
  const username = form.username.trim()
  const displayName = form.displayName.trim()
  const emailAddress = form.emailAddress.trim()

  const usernameError = validateUsername(username)
  if (usernameError) {
    errors.username = usernameError
  }

  if (displayName && characterCount(displayName) > DISPLAY_NAME_MAX_LENGTH) {
    errors.displayName = maxLengthMessage(DISPLAY_NAME_MAX_LENGTH)
  } else if (CONTROL_CHARACTERS.test(displayName)) {
    errors.displayName = msg('validation.singleLine')
  }

  if (!emailAddress) {
    errors.emailAddress = msg('validation.emailRequired')
  } else if (emailAddress.length > EMAIL_MAX_LENGTH || !/^[^@\s]+@[^@\s]+$/.test(emailAddress)) {
    errors.emailAddress = msg('validation.emailInvalid')
  }

  const passwordError = validatePassword(form.password)
  if (passwordError) {
    errors.password = passwordError
  }

  if (!form.confirmPassword) {
    errors.confirmPassword = msg('validation.passwordAgain')
  } else if (form.confirmPassword !== form.password) {
    errors.confirmPassword = msg('validation.passwordMismatch')
  }

  return errors
}

/**
 * Places an auth service error next to the field it concerns. The service
 * reports one problem at a time as `{ message }`: 400 for invalid input and
 * 409 when the username or email address is already taken. Its English text
 * is only matched, never shown: each case maps to a localised message, and
 * anything unrecognised gets a generic one.
 */
export function registrationErrorFromApi (error: unknown): RegistrationErrors {
  if (isNetworkError(error)) {
    return { form: msg('signUp.errors.network') }
  }

  const status = httpStatus(error)
  const message = serverMessage(error)

  if (status === 409) {
    if (/email/i.test(message)) {
      return { emailAddress: emailInUse() }
    }

    if (/username/i.test(message)) {
      return { username: usernameNotAvailable() }
    }

    return { form: accountConflict() }
  }

  if (!message || status === undefined || status >= 500) {
    return { form: msg('signUp.errors.failed') }
  }

  if (/^password/i.test(message)) {
    return { password: passwordRule() }
  }

  if (/displayName/.test(message)) {
    return { displayName: /at most|characters long/i.test(message) ? maxLengthMessage(DISPLAY_NAME_MAX_LENGTH) : msg('validation.singleLine') }
  }

  if (/email/i.test(message)) {
    return { emailAddress: /already|in use|taken|exists/i.test(message) ? emailInUse() : msg('validation.emailInvalid') }
  }

  if (/username/i.test(message)) {
    return { username: /not available|already|taken|exists/i.test(message) ? usernameNotAvailable() : usernameRule() }
  }

  return { form: msg('errors.invalidRequest') }
}
