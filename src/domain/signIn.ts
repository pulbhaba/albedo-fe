/**
 * How the sign-in page reacts when the code step fails for a reason other
 * than the code itself.
 */

import { Message } from '@/i18n/message'
import { errorMessageFor } from '@/i18n/serverErrors'

export type MfaStepFailure =
  /** The password is wrong or the account is locked or disabled: start again from the password. */
  | { restart: true }
  /** A passing problem (rate limit, network, server): stay on the code step with this message. */
  | { restart: false, message: Message }

/** True when the token endpoint refused the credentials themselves (`invalid_grant`). */
export function isInvalidGrant (error: unknown): boolean {
  const data = (error as { response?: { data?: unknown } } | null | undefined)?.response?.data
  return (data as { error?: unknown } | null | undefined)?.error === 'invalid_grant'
}

/**
 * The auth service refuses a wrong password or a locked account with `401`
 * and an empty body; `invalid_grant` is the OAuth wording for the same.
 */
export function mfaStepFailure (error: unknown): MfaStepFailure {
  const status = (error as { response?: { status?: unknown } } | null | undefined)?.response?.status
  if (status === 401 || isInvalidGrant(error)) {
    return { restart: true }
  }

  return { restart: false, message: errorMessageFor(error) }
}
