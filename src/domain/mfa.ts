/**
 * Client-side rules for two-step sign-in (TOTP MFA) on the account page. They
 * mirror the auth service so most typing mistakes are caught before a request;
 * the service remains the authority.
 */

import QRCode from 'qrcode'

import { Message, msg } from '@/i18n/message'
import { httpStatus, isNetworkError, serverMessage } from '@/i18n/serverErrors'

/** At or below this many unused recovery codes the account page warns. */
export const LOW_RECOVERY_CODES = 2

export type MfaField = 'currentPassword' | 'code'
export type MfaErrors = Partial<Record<MfaField | 'form', Message>>

/** Which codes a form accepts: the app's 6 digits only, or a recovery code as well. */
export type MfaCodeKind = 'totp' | 'totpOrRecovery'

const TOTP = /^\d{6}$/
// Ten Base32 characters, as `xxxxx-xxxxx`; case, spaces and hyphens are ignored.
const RECOVERY = /^[a-z2-7]{10}$/

/** The code without spaces, as apps often show `123 456`. */
export function normalizeCode (value: string): string {
  return value.replace(/\s+/g, '')
}

export function isTotpCode (value: string): boolean {
  return TOTP.test(normalizeCode(value))
}

export function isRecoveryCode (value: string): boolean {
  return RECOVERY.test(normalizeCode(value).replace(/-/g, '').toLowerCase())
}

export function validateMfaCode (value: string, kind: MfaCodeKind): Message | undefined {
  const code = normalizeCode(value)

  if (kind === 'totp') {
    if (!code) {
      return msg('account.mfa.errors.codeRequired')
    }

    return isTotpCode(code) ? undefined : msg('account.mfa.errors.codeFormat')
  }

  if (!code) {
    return msg('account.mfa.errors.codeOrRecoveryRequired')
  }

  return isTotpCode(code) || isRecoveryCode(code) ? undefined : msg('account.mfa.errors.codeOrRecoveryFormat')
}

export function validateMfaPassword (currentPassword: string): MfaErrors {
  return currentPassword ? {} : { currentPassword: msg('account.errors.currentPasswordRequired') }
}

/** Password and code, as turning MFA off or creating new recovery codes asks. */
export function validateMfaConfirmation (currentPassword: string, code: string, kind: MfaCodeKind): MfaErrors {
  const errors = validateMfaPassword(currentPassword)
  const codeError = validateMfaCode(code, kind)

  if (codeError) {
    errors.code = codeError
  }

  return errors
}

/** True when the service refused because MFA is in another state (`409`), so the status should be reloaded. */
export function isMfaConflict (error: unknown): boolean {
  return httpStatus(error) === 409
}

// The service's wording for a code it rejected; other `400`s are missing or
// malformed fields.
const INVALID_CODE_MESSAGE = /verification code is not valid/i
const MISSING_PASSWORD_MESSAGE = /^currentPassword\b/
const MISSING_CODE_MESSAGE = /^code\b.*required/i

/**
 * Places an MFA request error next to the field it concerns. A wrong current
 * password has the same status and shape as on the password change; a `400`
 * is a wrong code only when the service says the code is not valid.
 * `codeKind` chooses the wording of code errors; without it they are a
 * generic invalid request.
 */
export function mfaErrorFromApi (error: unknown, codeKind?: MfaCodeKind): MfaErrors {
  if (isNetworkError(error)) {
    return { form: msg('account.errors.network') }
  }

  const status = httpStatus(error)
  const message = serverMessage(error)

  if (status === 409) {
    return { form: msg('account.mfa.errors.conflict') }
  }

  if (status === 429) {
    return { form: msg('errors.rateLimited') }
  }

  if (status === 403) {
    if (!message || /current password is incorrect/i.test(message)) {
      return { currentPassword: msg('account.errors.wrongCurrentPassword') }
    }

    return { form: msg('account.mfa.errors.locked') }
  }

  if (status === 400) {
    if (MISSING_PASSWORD_MESSAGE.test(message)) {
      return { currentPassword: msg('account.errors.currentPasswordRequired') }
    }

    if (codeKind && INVALID_CODE_MESSAGE.test(message)) {
      return {
        code: msg(codeKind === 'totp' ? 'account.mfa.errors.wrongCode' : 'account.mfa.errors.wrongCodeOrRecovery')
      }
    }

    if (codeKind && MISSING_CODE_MESSAGE.test(message)) {
      return {
        code: msg(codeKind === 'totp' ? 'account.mfa.errors.codeRequired' : 'account.mfa.errors.codeOrRecoveryRequired')
      }
    }

    return { form: msg('errors.invalidRequest') }
  }

  return { form: msg('account.mfa.errors.failed') }
}

/** The Base32 secret in groups of four for typing into an app: `JBSW Y3DP EHPK 3PXP`. */
export function formatSecret (secret: string): string {
  return (secret.replace(/[\s=]/g, '').toUpperCase().match(/.{1,4}/g) ?? []).join(' ')
}

export function isLowOnRecoveryCodes (remaining: number): boolean {
  return remaining <= LOW_RECOVERY_CODES
}

/** Plain text for copying or saving the recovery codes: an optional heading, then one code per line. */
export function recoveryCodesText (codes: readonly string[], heading = ''): string {
  return [...(heading ? [heading, ''] : []), ...codes].join('\n') + '\n'
}

/**
 * The setup QR code as an SVG image source. Scanners, above all password
 * managers that read a screenshot and phone cameras pointed at a screen, need
 * the 4-module quiet zone the QR specification asks for, and SVG stays sharp
 * at any display size or pixel density.
 */
export async function mfaQrImageSrc (otpauthUri: string): Promise<string> {
  const svg = await QRCode.toString(otpauthUri, { type: 'svg', errorCorrectionLevel: 'M', margin: 4 })
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}
