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
