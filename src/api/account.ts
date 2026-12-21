import axios from 'axios'

import { getAuthApiUrl } from '../config/runtime'

export interface RegistrationInput {
  username: string
  password: string
  emailAddress: string
  displayName?: string
}

export interface RegisteredUser {
  id?: number
  username: string
  displayName?: string | null
  emailAddress?: string | null
  roles?: string[]
}

/** Creates a reader account (`ROLE_USER`) with `POST /public/user/register`. */
export async function registerAccount (input: RegistrationInput): Promise<RegisteredUser> {
  const response = await axios.post<RegisteredUser>(`${getAuthApiUrl()}/public/user/register`, input)
  return response.data
}

/** The signed-in account as `GET /user/me` returns it. */
export interface MyAccount {
  id: number
  username: string
  firstName?: string | null
  lastName?: string | null
  emailAddress?: string | null
  /** The pen name shown to other users. */
  displayName?: string | null
  roles: string[]
  /** Server local time without a zone, for example `2026-03-01T09:30:00`. */
  createdTime?: string | null
}

/**
 * A partial profile update. Omitted fields stay unchanged; `null` clears the
 * pen name or a first/last name. The email address cannot be cleared.
 */
export interface MyAccountUpdate {
  displayName?: string | null
  firstName?: string | null
  lastName?: string | null
  emailAddress?: string
}

export interface PasswordChange {
  currentPassword: string
  newPassword: string
}

function meEndpoint (path = ''): string {
  return `${getAuthApiUrl()}/user/me${path}`
}

export async function getMyAccount (): Promise<MyAccount> {
  const response = await axios.get<MyAccount>(meEndpoint())
  return response.data
}

export async function updateMyAccount (update: MyAccountUpdate): Promise<MyAccount> {
  const response = await axios.patch<MyAccount>(meEndpoint(), update)
  return response.data
}

/**
 * Replaces the password (`204`). The service then revokes every refresh token
 * and other login session of the account; the current access token keeps
 * working until it expires.
 */
export async function changeMyPassword (change: PasswordChange): Promise<void> {
  await axios.put(meEndpoint('/password'), change)
}

/** Multi-factor sign-in status as `GET /user/me/mfa` returns it. */
export interface MfaStatus {
  enabled: boolean
  /** When MFA was turned on (ISO time), or `null` while it is off. */
  enabledAt: string | null
  /** Unused recovery codes left; `0` while MFA is off. */
  recoveryCodesRemaining: number
}

/** A pending authenticator secret from `POST /user/me/mfa/setup`. */
export interface MfaSetup {
  /** Base32 secret for manual entry in an authenticator app. */
  secret: string
  /** `otpauth://totp/...` URI, shown as a QR code. */
  otpauthUri: string
}

export interface MfaRecoveryCodes {
  recoveryCodes: string[]
}

/** The current password with an authenticator code, or a recovery code to turn MFA off. */
export interface MfaConfirmation {
  currentPassword: string
  code: string
}

export async function getMyMfaStatus (): Promise<MfaStatus> {
  const response = await axios.get<MfaStatus>(meEndpoint('/mfa'))
  return response.data
}

/**
 * Starts turning MFA on: checks the password and stores a pending secret,
 * replacing an older pending one. `409` when MFA is already on.
 */
export async function startMfaSetup (currentPassword: string): Promise<MfaSetup> {
  const response = await axios.post<MfaSetup>(meEndpoint('/mfa/setup'), { currentPassword })
  return response.data
}

/**
 * Confirms the pending secret with a code from the app and turns MFA on. The
 * service then revokes every refresh token and login session of the account.
 */
export async function enableMfa (code: string): Promise<MfaRecoveryCodes> {
  const response = await axios.post<MfaRecoveryCodes>(meEndpoint('/mfa/enable'), { code })
  return response.data
}

/** Turns MFA off (`204`). The code may be an authenticator or a recovery code. */
export async function disableMfa (confirmation: MfaConfirmation): Promise<void> {
  await axios.post(meEndpoint('/mfa/disable'), confirmation)
}

/** Replaces every recovery code with ten new ones. */
export async function regenerateRecoveryCodes (confirmation: MfaConfirmation): Promise<MfaRecoveryCodes> {
  const response = await axios.post<MfaRecoveryCodes>(meEndpoint('/mfa/recovery-codes'), confirmation)
  return response.data
}
