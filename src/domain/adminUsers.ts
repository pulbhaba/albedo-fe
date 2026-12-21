import type { LocationQuery, LocationQueryRaw } from 'vue-router'

import type { AdminRole, AdminUser, AdminUserListParams } from '@/api/adminUsers'
import { t } from '@/i18n'

export const ADMIN_USERS_PAGE_SIZE = 20

/**
 * Highest page read from the URL. The service rejects pages whose offset
 * passes its integer range; this cap stays well inside it.
 */
export const MAX_PAGE = 100000

export interface RoleOption {
  role: AdminRole
  /** Locale key of the role's name. */
  labelKey: string
  /** Locale key of what the role lets its holder do. */
  grantsKey: string
}

/** Roles are independent: none implies another. */
export const ROLE_OPTIONS: readonly RoleOption[] = [
  {
    role: 'ROLE_USER',
    labelKey: 'roles.reader',
    grantsKey: 'roles.grants.reader'
  },
  {
    role: 'ROLE_EDITOR',
    labelKey: 'roles.writer',
    grantsKey: 'roles.grants.writer'
  },
  {
    role: 'ROLE_ADMIN',
    labelKey: 'roles.admin',
    grantsKey: 'roles.grants.admin'
  }
]

export type EnabledFilter = 'all' | 'enabled' | 'disabled'

/** Users list filters as they appear in the page URL. `page` is one-based. */
export interface AdminUserFilters {
  query: string
  role: AdminRole | ''
  enabled: EnabledFilter
  page: number
}

export const DEFAULT_FILTERS: AdminUserFilters = { query: '', role: '', enabled: 'all', page: 1 }

function first (value: LocationQuery[string] | undefined): string {
  const item = Array.isArray(value) ? value[0] : value
  return typeof item === 'string' ? item : ''
}

function isRole (value: string): value is AdminRole {
  return ROLE_OPTIONS.some((option) => option.role === value)
}

/** Reads filters from the route query, ignoring unknown or malformed values. */
export function filtersFromQuery (query: LocationQuery): AdminUserFilters {
  const role = first(query.role)
  const enabled = first(query.enabled)
  const page = Number.parseInt(first(query.page), 10)

  return {
    query: first(query.q).trim(),
    role: isRole(role) ? role : '',
    enabled: enabled === 'enabled' || enabled === 'disabled' ? enabled : 'all',
    page: Number.isInteger(page) && page > 0 ? Math.min(page, MAX_PAGE) : 1
  }
}

/** Route query for the filters; defaults are left out to keep URLs short. */
export function filtersToQuery (filters: AdminUserFilters): LocationQueryRaw {
  const query: LocationQueryRaw = {}
  const text = filters.query.trim()

  if (text) {
    query.q = text
  }

  if (filters.role) {
    query.role = filters.role
  }

  if (filters.enabled !== 'all') {
    query.enabled = filters.enabled
  }

  if (filters.page > 1) {
    query.page = String(filters.page)
  }

  return query
}

/** API parameters for the filters (the API's page is zero-based). */
export function filtersToParams (filters: AdminUserFilters, size = ADMIN_USERS_PAGE_SIZE): AdminUserListParams {
  const params: AdminUserListParams = { page: filters.page - 1, size }

  if (filters.query.trim()) {
    params.query = filters.query.trim()
  }

  if (filters.role) {
    params.role = filters.role
  }

  if (filters.enabled !== 'all') {
    params.enabled = filters.enabled === 'enabled'
  }

  return params
}

export function pageCount (total: number, size: number): number {
  return size > 0 ? Math.max(1, Math.ceil(total / size)) : 1
}

/** "21–40 of 75" style range for a one-based page. */
export function pageRange (page: number, size: number, total: number): { from: number, to: number } {
  if (total <= 0) {
    return { from: 0, to: 0 }
  }

  const from = (page - 1) * size + 1
  return { from: Math.min(from, total), to: Math.min(page * size, total) }
}

/** The account's display name, falling back to first and last name. */
export function userDisplayName (user: Pick<AdminUser, 'displayName' | 'firstName' | 'lastName'>): string {
  const displayName = user.displayName?.trim()

  if (displayName) {
    return displayName
  }

  return [user.firstName, user.lastName].map((part) => part?.trim()).filter(Boolean).join(' ')
}

/** The role's name in the current language; an unknown role shows its code. */
export function roleLabel (role: string): string {
  const key = ROLE_OPTIONS.find((option) => option.role === role)?.labelKey
  return key ? t(key) : role.replace(/^ROLE_/, '')
}

export interface AccountState {
  /** Locale key of the state's name. */
  labelKey: string
  tone: 'active' | 'disabled' | 'locked' | 'mfa'
}

/**
 * Account states to show as badges; a disabled account may also be locked.
 * Two-step sign-in is listed when it is on.
 */
export function accountStates (user: Pick<AdminUser, 'enabled' | 'locked'> & Partial<Pick<AdminUser, 'mfaEnabled'>>): AccountState[] {
  const states: AccountState[] = [
    user.enabled ? { labelKey: 'accountState.enabled', tone: 'active' } : { labelKey: 'accountState.disabled', tone: 'disabled' }
  ]

  if (user.locked) {
    states.push({ labelKey: 'accountState.locked', tone: 'locked' })
  }

  if (user.mfaEnabled) {
    states.push({ labelKey: 'accountState.mfa', tone: 'mfa' })
  }

  return states
}

/**
 * Whether an administrator may reset this account's two-step sign-in here.
 * Their own account is left to the self-service turn-off on the account page,
 * which asks for their password and a code.
 */
export function canResetMfa (user: Pick<AdminUser, 'mfaEnabled'>, isSelf: boolean): boolean {
  return user.mfaEnabled && !isSelf
}

/**
 * Locale key for a failed two-step sign-in reset, or `undefined` to use the
 * general save error. A 409 is either the administrator's own account or an
 * account with nothing to reset.
 */
export function mfaResetErrorKey (status: number | undefined, isSelf: boolean): string | undefined {
  if (status === 404) {
    return 'adminUser.errors.gone'
  }

  if (status === 409) {
    return isSelf ? 'adminUser.mfa.errors.self' : 'adminUser.mfa.errors.nothingToReset'
  }

  return undefined
}
