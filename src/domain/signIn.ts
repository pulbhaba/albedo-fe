/**
 * How the sign-in page reacts when the code step fails for a reason other
 * than the code itself.
 */

import { Message } from '@/i18n/message'
import { errorMessageFor } from '@/i18n/serverErrors'

export type MfaStepFailure =
  /** The password is wrong or the account is locked: start again from the password. */
  | { restart: true }
  /** A passing problem (rate limit, network, server): stay on the code step with this message. */
  | { restart: false, message: Message }

/** True when the token endpoint refused the credentials themselves (`invalid_grant`). */
export function isInvalidGrant (error: unknown): boolean {
  const data = (error as { response?: { data?: unknown } } | null | undefined)?.response?.data
  return (data as { error?: unknown } | null | undefined)?.error === 'invalid_grant'
}

export function mfaStepFailure (error: unknown): MfaStepFailure {
  if (isInvalidGrant(error)) {
    return { restart: true }
  }

  return { restart: false, message: errorMessageFor(error) }
}
