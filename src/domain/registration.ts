/**
 * Client-side checks for the sign-up form. They mirror the auth service rules
 * (`UsernamePolicy`, `PasswordPolicy`, `AccountFieldPolicy`) so most mistakes are reported before
 * a request is sent; the service remains the authority.
 */

export interface RegistrationForm {
  username: string
  displayName: string
  emailAddress: string
  password: string
  confirmPassword: string
}

export type RegistrationField = keyof RegistrationForm

export type RegistrationErrors = Partial<Record<RegistrationField | 'form', string>>

export const USERNAME_MIN_LENGTH = 3
export const USERNAME_MAX_LENGTH = 32
export const DISPLAY_NAME_MAX_LENGTH = 50
export const EMAIL_MAX_LENGTH = 254
export const PASSWORD_MIN_LENGTH = 12

export const PASSWORD_RULE =
  'Use at least 12 characters with an uppercase letter, a lowercase letter, a digit, and a symbol.'

/** The auth service's `UsernamePolicy.INVALID_MESSAGE`, capitalised. */
export const USERNAME_RULE =
  `Username must be ${USERNAME_MIN_LENGTH} to ${USERNAME_MAX_LENGTH} characters of ASCII letters, digits, '_', '-' or '.', ` +
  "start with a letter or digit, and not contain '..' or end with '.'."

/** The auth service's `UsernamePolicy.NOT_AVAILABLE_MESSAGE`. */
export const USERNAME_NOT_AVAILABLE = 'This username is not available.'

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
export function validateUsername (username: string): string | undefined {
  if (!username) {
    return 'Choose a username.'
  }

  if (RESERVED_USERNAMES.includes(username.toLowerCase())) {
    return USERNAME_NOT_AVAILABLE
  }

  return USERNAME_PATTERN.test(username) ? undefined : USERNAME_RULE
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

export function validatePassword (password: string): string | undefined {
  if (
    password.length < PASSWORD_MIN_LENGTH ||
    /\s/.test(password) ||
    !UPPERCASE.test(password) ||
    !LOWERCASE.test(password) ||
    !DIGIT.test(password) ||
    ONLY_LETTERS_AND_DIGITS.test(password)
  ) {
    return PASSWORD_RULE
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
    errors.displayName = `Use at most ${DISPLAY_NAME_MAX_LENGTH} characters.`
  } else if (CONTROL_CHARACTERS.test(displayName)) {
    errors.displayName = 'Use a single line of text.'
  }

  if (!emailAddress) {
    errors.emailAddress = 'Enter your email address.'
  } else if (emailAddress.length > EMAIL_MAX_LENGTH || !/^[^@\s]+@[^@\s]+$/.test(emailAddress)) {
    errors.emailAddress = 'Enter a valid email address.'
  }

  const passwordError = validatePassword(form.password)
  if (passwordError) {
    errors.password = passwordError
  }

  if (!form.confirmPassword) {
    errors.confirmPassword = 'Enter your password again.'
  } else if (form.confirmPassword !== form.password) {
    errors.confirmPassword = 'The passwords do not match.'
  }

  return errors
}

export const ACCOUNT_CONFLICT_MESSAGE = 'An account with this username or email address already exists.'

/**
 * Places an auth service error message next to the field it concerns. The
 * service reports one problem at a time as `{ message }`: 400 for invalid
 * input and 409 when the username or email address is already taken. Messages
 * other than the invalid-format ones are shown as the service wrote them.
 */
export function registrationErrorFromApi (error: unknown): RegistrationErrors {
  const response = (error as { response?: { status?: number, data?: unknown } } | undefined)?.response
  const data = response?.data as { message?: unknown } | string | undefined
  const message = typeof data === 'string'
    ? data
    : typeof data?.message === 'string' ? data.message.trim() : ''

  if (!response) {
    return { form: 'Could not reach the sign-up service. Check your connection and try again.' }
  }

  const status = response.status

  if (status === 409 && !message) {
    return { form: ACCOUNT_CONFLICT_MESSAGE }
  }

  if (!message || status === undefined || status >= 500) {
    return { form: 'Could not create your account. Please try again.' }
  }

  if (/^password/i.test(message)) {
    return { password: message }
  }

  if (/displayName/.test(message)) {
    return { displayName: message.replace(/^displayName/, 'Display name') }
  }

  if (/^emailAddress must be a valid email address/.test(message)) {
    return { emailAddress: 'Enter a valid email address.' }
  }

  if (/email/i.test(message)) {
    return { emailAddress: message.replace(/^emailAddress/, 'Email address') }
  }

  if (/^username must be /i.test(message)) {
    return { username: USERNAME_RULE }
  }

  if (/username/i.test(message)) {
    return { username: message }
  }

  return { form: message }
}
