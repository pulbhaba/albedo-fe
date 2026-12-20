import axios from 'axios'

import { getAuthApiUrl } from '../config/runtime'
import { readPage } from '../domain/listState'

/**
 * Account administration (`/admin/users` on the auth service). Every call
 * needs `ROLE_ADMIN`. Role changes and disabling apply when the user's access
 * token is next refreshed; access tokens already issued stay valid until they
 * expire.
 */

export type AdminRole = 'ROLE_USER' | 'ROLE_EDITOR' | 'ROLE_ADMIN'

export interface AdminUser {
  id: number
  username: string
  firstName?: string | null
  lastName?: string | null
  emailAddress?: string | null
  /** Sent by auth services that support display names. */
  displayName?: string | null
  roles: string[]
  enabled: boolean
  /** Sign-in is blocked by the failed-login lockout. */
  locked: boolean
  createdTime?: string | null
  lastUpdatedTime?: string | null
}

export interface AdminUserPage {
  items: AdminUser[]
  total: number
  /** Zero-based. */
  page: number
  size: number
}

export interface AdminUserListParams {
  query?: string
  role?: AdminRole
  enabled?: boolean
  /** Zero-based. */
  page?: number
  size?: number
}

function usersEndpoint (path = ''): string {
  return `${getAuthApiUrl()}/admin/users${path}`
}

function userPath (username: string): string {
  return `/${encodeURIComponent(username)}`
}

/** Drops empty values so the service applies its defaults. */
function listParams (params: AdminUserListParams): Record<string, string | number | boolean> {
  const result: Record<string, string | number | boolean> = {}
  const query = params.query?.trim()

  if (query) {
    result.query = query
  }

  if (params.role) {
    result.role = params.role
  }

  if (typeof params.enabled === 'boolean') {
    result.enabled = params.enabled
  }

  if (typeof params.page === 'number') {
    result.page = params.page
  }

  if (typeof params.size === 'number') {
    result.size = params.size
  }

  return result
}

export async function listAdminUsers (params: AdminUserListParams = {}): Promise<AdminUserPage> {
  const response = await axios.get<AdminUserPage>(usersEndpoint(), { params: listParams(params) })
  return readPage<AdminUser, Omit<AdminUserPage, 'items'>>(response, (items) => ({
    total: items.length,
    page: params.page ?? 0,
    size: params.size ?? items.length
  }))
}

export async function getAdminUser (username: string): Promise<AdminUser> {
  const response = await axios.get<AdminUser>(usersEndpoint(userPath(username)))
  return response.data
}

export async function grantAdminUserRole (username: string, role: AdminRole): Promise<AdminUser> {
  const response = await axios.put<AdminUser>(usersEndpoint(`${userPath(username)}/roles/${role}`))
  return response.data
}

export async function revokeAdminUserRole (username: string, role: AdminRole): Promise<AdminUser> {
  const response = await axios.delete<AdminUser>(usersEndpoint(`${userPath(username)}/roles/${role}`))
  return response.data
}

export async function setAdminUserEnabled (username: string, enabled: boolean): Promise<AdminUser> {
  const response = await axios.put<AdminUser>(usersEndpoint(`${userPath(username)}/enabled`), { enabled })
  return response.data
}

export function errorStatus (error: unknown): number | undefined {
  const status = (error as { response?: { status?: unknown } } | null)?.response?.status
  return typeof status === 'number' ? status : undefined
}
