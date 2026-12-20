/**
 * Client-side rules for the account page. They mirror the auth service
 * (`AccountFieldPolicy`, `PasswordPolicy`) so most mistakes are reported before
 * a request is sent; the service remains the authority. The password rule is
 * shared with sign-up.
 */

import type { MyAccount, MyAccountUpdate } from '@/api/account'
import { DISPLAY_NAME_MAX_LENGTH, EMAIL_MAX_LENGTH, validatePassword } from './registration'

export { DISPLAY_NAME_MAX_LENGTH, EMAIL_MAX_LENGTH, PASSWORD_RULE } from './registration'

export const PERSON_NAME_MAX_LENGTH = 100

export interface ProfileForm {
  displayName: string
  firstName: string
  lastName: string
  emailAddress: string
}

export type ProfileField = keyof ProfileForm
export type ProfileErrors = Partial<Record<ProfileField | 'form', string>>

export interface PasswordForm {
  currentPassword: string
  newPassword: string
  confirmPassword: string
}

export type PasswordField = keyof PasswordForm
export type PasswordErrors = Partial<Record<PasswordField | 'form', string>>

export const INVISIBLE_CHARACTER_MESSAGE =
  'Remove line breaks and invisible formatting characters (such as direction marks or zero-width spaces).'

export const EMAIL_IN_USE_MESSAGE = 'This email address is already used by another account.'

export const WRONG_CURRENT_PASSWORD_MESSAGE =
  'Current password is incorrect. Repeated failed attempts can lock your account.'

// Built with RegExp so the ES5 TypeScript target accepts the `u` flag.
/* eslint-disable prefer-regex-literals */
const LINE_BREAKING_OR_CONTROL = new RegExp('[\\p{Cc}\\p{Zl}\\p{Zp}\\p{Cs}]', 'u')
const FORMAT = new RegExp('^\\p{Cf}$', 'u')
const INVISIBLE_OR_SPACE = new RegExp('^[\\p{C}\\p{Z}\\s]$', 'u')
/* eslint-enable prefer-regex-literals */

const ZERO_WIDTH_NON_JOINER = '\u200C'
const ZERO_WIDTH_JOINER = '\u200D'

/** Length in Unicode code points, as the service counts it. */
export function codePointLength (value: string): number {
  return Array.from(value).length
}

/** A letter, mark, number, punctuation, or symbol: not whitespace or hidden. */
function isVisible (character: string | undefined): boolean {
  return character !== undefined && !INVISIBLE_OR_SPACE.test(character)
}

function isRefused (character: string): boolean {
  return LINE_BREAKING_OR_CONTROL.test(character) || FORMAT.test(character)
}

/**
 * True when the text has a character that can hide or reorder text: control
 * characters, line or paragraph separators, lone surrogates, or format
 * characters (bidi controls, zero-width spaces and joiners, BOM). Used for
 * email addresses, which never need a joiner.
 */
export function hasHiddenCharacter (value: string): boolean {
  return Array.from(value).some(isRefused)
}

/**
 * True when the text has a character the service refuses in a one-line name.
 * Like `hasHiddenCharacter`, except that a zero-width joiner or non-joiner is
 * allowed between two visible characters, as scripts such as Sinhala and emoji
 * sequences need. A joiner at either end, next to whitespace, or next to
 * another hidden character is refused.
 */
export function hasDisallowedCharacter (value: string): boolean {
  const characters = Array.from(value)

  return characters.some((character, index) => {
    if (!isRefused(character)) {
      return false
    }

    return !(
      (character === ZERO_WIDTH_JOINER || character === ZERO_WIDTH_NON_JOINER) &&
      isVisible(characters[index - 1]) &&
      isVisible(characters[index + 1])
    )
  })
}

function optionalTextError (value: string, maximum: number): string | undefined {
  const trimmed = value.trim()

  if (!trimmed) {
    return undefined
  }

  if (codePointLength(trimmed) > maximum) {
    return `Use at most ${maximum} characters.`
  }

  if (hasDisallowedCharacter(trimmed)) {
    return INVISIBLE_CHARACTER_MESSAGE
  }

  return undefined
}

export function profileFormFrom (account: MyAccount): ProfileForm {
  return {
    displayName: account.displayName ?? '',
    firstName: account.firstName ?? '',
    lastName: account.lastName ?? '',
    emailAddress: account.emailAddress ?? ''
  }
}

export function validateProfile (form: ProfileForm): ProfileErrors {
  const errors: ProfileErrors = {}
  const emailAddress = form.emailAddress.trim()

  const displayNameError = optionalTextError(form.displayName, DISPLAY_NAME_MAX_LENGTH)
  if (displayNameError) {
    errors.displayName = displayNameError
  }

  const firstNameError = optionalTextError(form.firstName, PERSON_NAME_MAX_LENGTH)
  if (firstNameError) {
    errors.firstName = firstNameError
  }

  const lastNameError = optionalTextError(form.lastName, PERSON_NAME_MAX_LENGTH)
  if (lastNameError) {
    errors.lastName = lastNameError
  }

  if (!emailAddress) {
    errors.emailAddress = 'Enter your email address. It cannot be removed.'
  } else if (
    emailAddress.length > EMAIL_MAX_LENGTH ||
    hasHiddenCharacter(emailAddress) ||
    !/^[^@\s]+@[^@\s]+$/.test(emailAddress)
  ) {
    errors.emailAddress = 'Enter a valid email address.'
  }

  return errors
}

function optionalValue (value: string): string | null {
  return value.trim() || null
}

/**
 * The fields that differ from the stored account, trimmed. A cleared pen name
 * or first/last name is sent as `null`. Empty when nothing changed.
 */
export function buildProfileUpdate (account: MyAccount, form: ProfileForm): MyAccountUpdate {
  const update: MyAccountUpdate = {}
  const optionalFields = ['displayName', 'firstName', 'lastName'] as const

  optionalFields.forEach((field) => {
    const next = optionalValue(form[field])
    if (next !== (account[field] ?? null)) {
      update[field] = next
    }
  })

  const emailAddress = form.emailAddress.trim()
  if (emailAddress !== (account.emailAddress ?? '')) {
    update.emailAddress = emailAddress
  }

  return update
}

interface ApiErrorShape {
  status?: number
  message: string
}

function apiError (error: unknown): ApiErrorShape | null {
  const response = (error as { response?: { status?: number, data?: unknown } } | null)?.response

  if (!response) {
    return null
  }

  const data = response.data as { message?: unknown } | string | undefined
  const message = typeof data === 'string'
    ? data.trim()
    : typeof data?.message === 'string' ? data.message.trim() : ''

  return { status: response.status, message }
}

const FIELD_LABELS: Record<ProfileField, string> = {
  displayName: 'Pen name',
  firstName: 'First name',
  lastName: 'Last name',
  emailAddress: 'Email address'
}

/** Places a profile update error next to the field it concerns. */
export function profileErrorFromApi (error: unknown): ProfileErrors {
  const failure = apiError(error)

  if (!failure) {
    return { form: 'Could not reach the account service. Check your connection and try again.' }
  }

  const { status, message } = failure

  if (status === 409) {
    return { emailAddress: EMAIL_IN_USE_MESSAGE }
  }

  if (status !== 400 || !message) {
    return { form: 'Could not save your profile. Please try again.' }
  }

  const field = (Object.keys(FIELD_LABELS) as ProfileField[]).find((name) => message.startsWith(name))

  if (field === 'emailAddress') {
    return { emailAddress: 'Enter a valid email address.' }
  }

  if (field && /control or invisible formatting/.test(message)) {
    return { [field]: INVISIBLE_CHARACTER_MESSAGE }
  }

  if (field) {
    return { [field]: message.replace(field, FIELD_LABELS[field]) }
  }

  return { form: message }
}

export function validatePasswordChange (form: PasswordForm): PasswordErrors {
  const errors: PasswordErrors = {}

  if (!form.currentPassword) {
    errors.currentPassword = 'Enter your current password.'
  }

  const newPasswordError = validatePassword(form.newPassword)
  if (newPasswordError) {
    errors.newPassword = newPasswordError
  }

  if (!form.confirmPassword) {
    errors.confirmPassword = 'Enter the new password again.'
  } else if (form.confirmPassword !== form.newPassword) {
    errors.confirmPassword = 'The passwords do not match.'
  }

  return errors
}

/** Places a password change error next to the field it concerns. */
export function passwordErrorFromApi (error: unknown): PasswordErrors {
  const failure = apiError(error)

  if (!failure) {
    return { form: 'Could not reach the account service. Check your connection and try again.' }
  }

  const { status, message } = failure

  if (status === 403) {
    if (!message || /current password is incorrect/i.test(message)) {
      return { currentPassword: WRONG_CURRENT_PASSWORD_MESSAGE }
    }

    return { form: 'Your account cannot change its password right now. It may be locked after too many failed attempts; try again later or ask an administrator.' }
  }

  if (status === 400 && message) {
    if (/^currentPassword/.test(message)) {
      return { currentPassword: 'Enter your current password.' }
    }

    if (/^password/i.test(message)) {
      return { newPassword: message }
    }

    return { form: message }
  }

  return { form: 'Could not change your password. Please try again.' }
}

/**
 * "March 1, 2026" from the service's zone-less `createdTime`. The date part is
 * read as a calendar date, so the day never shifts with the browser time zone.
 */
export function formatMemberSince (createdTime?: string | null, locale = 'en-US'): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(createdTime ?? '')

  if (!match) {
    return ''
  }

  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])))

  return new Intl.DateTimeFormat(locale, { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' }).format(date)
}
