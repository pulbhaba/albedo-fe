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
