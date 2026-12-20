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
// Control, format, surrogate, and private-use code points, plus line and
// paragraph separators, as the services refuse them. Unassigned code points
// (Cn) are not included: browsers' Unicode data lags, so a newer emoji can look
// unassigned here. Names accept them, as the auth service does; emails refuse
// them as well.
const HIDDEN = new RegExp('^[\\p{Cc}\\p{Cf}\\p{Cs}\\p{Co}\\p{Zl}\\p{Zp}]$', 'u')
const UNASSIGNED = new RegExp('^\\p{Cn}$', 'u')
// Not a visible joiner neighbour. Unassigned code points count as visible.
const INVISIBLE_OR_SPACE = new RegExp('^[\\p{Cc}\\p{Cf}\\p{Cs}\\p{Co}\\p{Z}\\s]$', 'u')
// Variation selectors: VS1-VS16, VS17-VS256, and the Mongolian free variation selectors.
const VARIATION_SELECTOR = new RegExp('^[\\uFE00-\\uFE0F\\u{E0100}-\\u{E01EF}\\u180B-\\u180D\\u180F]$', 'u')
/* eslint-enable prefer-regex-literals */

const ZERO_WIDTH_NON_JOINER = '\u200C'
const ZERO_WIDTH_JOINER = '\u200D'

/**
 * Letters and marks that render as blank, so they do not count as a visible
 * neighbour of a joiner: Hangul fillers, the Braille blank, and the combining
 * grapheme joiner.
 */
const INVISIBLE_FILLERS = new Set(['\u115F', '\u1160', '\u3164', '\uFFA0', '\u2800', '\u034F'])

/**
 * Viramas (canonical combining class 9, Unicode 15). A joiner right after one
 * selects a conjunct form in Indic scripts, so it is allowed there even at the
 * end of a word.
 */
const VIRAMA_CODE_POINTS = [
  0x094D, 0x09CD, 0x0A4D, 0x0ACD, 0x0B4D, 0x0BCD, 0x0C4D, 0x0CCD, 0x0D3B,
  0x0D3C, 0x0D4D, 0x0DCA, 0x0E3A, 0x0EBA, 0x0F84, 0x1039, 0x103A, 0x1714,
  0x1715, 0x1734, 0x17D2, 0x1A60, 0x1B44, 0x1BAA, 0x1BAB, 0x1BF2, 0x1BF3,
  0x2D7F, 0xA806, 0xA82C, 0xA8C4, 0xA953, 0xA9C0, 0xAAF6, 0xABED, 0x10A3F,
  0x11046, 0x11070, 0x1107F, 0x110B9, 0x11133, 0x11134, 0x111C0, 0x11235,
  0x112EA, 0x1134D, 0x11442, 0x114C2, 0x115BF, 0x1163F, 0x116B6, 0x1172B,
  0x11839, 0x1193D, 0x1193E, 0x119E0, 0x11A34, 0x11A47, 0x11A99, 0x11C3F,
  0x11D44, 0x11D45, 0x11D97, 0x11F41, 0x11F42
]

const VIRAMA = new RegExp(`^[${VIRAMA_CODE_POINTS.map((codePoint) => `\\u{${codePoint.toString(16)}}`).join('')}]$`, 'u')

function isVirama (character: string | undefined): boolean {
  return character !== undefined && VIRAMA.test(character)
}

/** Length in Unicode code points, as the service counts it. */
export function codePointLength (value: string): number {
  return Array.from(value).length
}

function isJoiner (character: string | undefined): boolean {
  return character === ZERO_WIDTH_JOINER || character === ZERO_WIDTH_NON_JOINER
}

/** A letter, mark, number, punctuation, or symbol that is not blank. */
function isVisibleCharacter (character: string | undefined): boolean {
  return character !== undefined &&
    !INVISIBLE_OR_SPACE.test(character) &&
    !INVISIBLE_FILLERS.has(character) &&
    !VARIATION_SELECTOR.test(character)
}

/**
 * True when `characters[index]` shows something. A variation selector counts
 * only when it modifies a visible character, as in an emoji + VS16 sequence.
 */
function isVisibleAt (characters: string[], index: number): boolean {
  const character = characters[index]

  if (character !== undefined && VARIATION_SELECTOR.test(character)) {
    return isVisibleCharacter(characters[index - 1])
  }

  return isVisibleCharacter(character)
}

/**
 * True when the joiner at `index` is allowed: between two visible characters,
 * or right after a virama (alone or as ZWNJ + ZWJ), whatever follows.
 */
function isAllowedJoiner (characters: string[], index: number): boolean {
  const character = characters[index]

  if (!isJoiner(character) || index === 0) {
    return false
  }

  const previous = characters[index - 1]

  if (isVirama(previous)) {
    return true
  }

  if (character === ZERO_WIDTH_JOINER && previous === ZERO_WIDTH_NON_JOINER && isVirama(characters[index - 2])) {
    return true
  }

  return isVisibleAt(characters, index - 1) && isVisibleAt(characters, index + 1)
}

/**
 * True when the text has a character that can hide or reorder text: control
 * characters, line or paragraph separators, lone surrogates, private-use or
 * unassigned code points, or format characters (bidi controls, zero-width
 * spaces and joiners, BOM). Used for email addresses, which never need a
 * joiner.
 */
export function hasHiddenCharacter (value: string): boolean {
  return Array.from(value).some((character) => HIDDEN.test(character) || UNASSIGNED.test(character))
}

/**
 * True when the text has a character the service refuses in a one-line name.
 * Like `hasHiddenCharacter`, except that unassigned code points are accepted
 * (and count as visible), and a zero-width joiner or non-joiner is
 * allowed between two visible characters (Sinhala conjuncts, emoji sequences)
 * or right after a virama. A joiner at the start, next to whitespace, a blank
 * filler, or another hidden character is otherwise refused.
 */
export function hasDisallowedCharacter (value: string): boolean {
  const characters = Array.from(value)

  return characters.some((character, index) =>
    HIDDEN.test(character) && !isAllowedJoiner(characters, index)
  )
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
