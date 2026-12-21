import { describe, expect, it } from 'vitest'
import { t } from '@/i18n'

import {
  accountStates,
  canResetMfa,
  DEFAULT_FILTERS,
  filtersFromQuery,
  filtersToParams,
  filtersToQuery,
  MAX_PAGE,
  mfaResetErrorKey,
  pageCount,
  pageRange,
  roleLabel,
  userDisplayName
} from './adminUsers'

describe('users list filters in the URL', () => {
  it('uses defaults for an empty query', () => {
    expect(filtersFromQuery({})).toEqual(DEFAULT_FILTERS)
  })

  it('reads every filter', () => {
    expect(filtersFromQuery({ q: ' ana ', role: 'ROLE_ADMIN', enabled: 'disabled', page: '3' }))
      .toEqual({ query: 'ana', role: 'ROLE_ADMIN', enabled: 'disabled', page: 3 })
  })

  it('ignores unknown and malformed values', () => {
    expect(filtersFromQuery({ role: 'ROLE_ROOT', enabled: 'yes', page: '-2' })).toEqual(DEFAULT_FILTERS)
    expect(filtersFromQuery({ page: 'abc' }).page).toBe(1)
    expect(filtersFromQuery({ page: '0' }).page).toBe(1)
    expect(filtersFromQuery({ page: '200000000' }).page).toBe(MAX_PAGE)
    expect(filtersFromQuery({ q: ['first', 'second'], page: ['2'] })).toMatchObject({ query: 'first', page: 2 })
  })

  it('leaves defaults out of the URL', () => {
    expect(filtersToQuery(DEFAULT_FILTERS)).toEqual({})
    expect(filtersToQuery({ query: '  ', role: '', enabled: 'all', page: 1 })).toEqual({})
  })

  it('round-trips filters through the URL', () => {
    const filters = { query: 'ana', role: 'ROLE_EDITOR' as const, enabled: 'enabled' as const, page: 2 }
    const query = filtersToQuery(filters)

    expect(query).toEqual({ q: 'ana', role: 'ROLE_EDITOR', enabled: 'enabled', page: '2' })
    expect(filtersFromQuery(query as Record<string, string>)).toEqual(filters)
  })
})

describe('users list API parameters', () => {
  it('converts the one-based page to the zero-based API page', () => {
    expect(filtersToParams(DEFAULT_FILTERS)).toEqual({ page: 0, size: 20 })
  })

  it('maps the enabled filter to a boolean', () => {
    expect(filtersToParams({ ...DEFAULT_FILTERS, enabled: 'enabled' }).enabled).toBe(true)
    expect(filtersToParams({ ...DEFAULT_FILTERS, enabled: 'disabled' }).enabled).toBe(false)
  })

  it('passes search text and role', () => {
    expect(filtersToParams({ query: ' ana ', role: 'ROLE_USER', enabled: 'all', page: 3 }, 10))
      .toEqual({ query: 'ana', role: 'ROLE_USER', page: 2, size: 10 })
  })
})

describe('pagination helpers', () => {
  it('counts pages, with at least one page', () => {
    expect(pageCount(0, 20)).toBe(1)
    expect(pageCount(20, 20)).toBe(1)
    expect(pageCount(21, 20)).toBe(2)
  })

  it('describes the visible range', () => {
    expect(pageRange(1, 20, 0)).toEqual({ from: 0, to: 0 })
    expect(pageRange(1, 20, 5)).toEqual({ from: 1, to: 5 })
    expect(pageRange(2, 20, 45)).toEqual({ from: 21, to: 40 })
    expect(pageRange(3, 20, 45)).toEqual({ from: 41, to: 45 })
  })
})

describe('user presentation', () => {
  it('prefers the display name, then first and last name', () => {
    expect(userDisplayName({ displayName: ' Ana B ', firstName: 'Ana', lastName: 'Silva' })).toBe('Ana B')
    expect(userDisplayName({ displayName: null, firstName: 'Ana', lastName: 'Silva' })).toBe('Ana Silva')
    expect(userDisplayName({ firstName: 'Ana', lastName: null })).toBe('Ana')
    expect(userDisplayName({})).toBe('')
  })

  it('labels roles', () => {
    expect(roleLabel('ROLE_USER')).toBe('Reader')
    expect(roleLabel('ROLE_EDITOR')).toBe('Writer')
    expect(roleLabel('ROLE_ADMIN')).toBe('Administrator')
    expect(roleLabel('ROLE_OTHER')).toBe('OTHER')
  })

  it('reports enabled, disabled, and locked states', () => {
    expect(accountStates({ enabled: true, locked: false }).map((state) => t(state.labelKey))).toEqual(['Enabled'])
    expect(accountStates({ enabled: false, locked: true }).map((state) => t(state.labelKey))).toEqual(['Disabled', 'Locked'])
  })

  it('lists two-step sign-in when it is on', () => {
    expect(accountStates({ enabled: true, locked: false, mfaEnabled: true }).map((state) => t(state.labelKey)))
      .toEqual(['Enabled', 'Two-step sign-in'])
    expect(accountStates({ enabled: true, locked: true, mfaEnabled: false }).map((state) => state.tone))
      .toEqual(['active', 'locked'])
  })
})

describe('two-step sign-in reset', () => {
  it('is offered only when it is on and the account is not your own', () => {
    expect(canResetMfa({ mfaEnabled: true }, false)).toBe(true)
    expect(canResetMfa({ mfaEnabled: true }, true)).toBe(false)
    expect(canResetMfa({ mfaEnabled: false }, false)).toBe(false)
  })

  it('explains a refused reset', () => {
    expect(t(mfaResetErrorKey(409, true) as string)).toBe('You cannot reset two-step sign-in for your own account here. Turn it off from your account page.')
    expect(t(mfaResetErrorKey(409, false) as string)).toBe('Two-step sign-in is already off for this account, so there is nothing to reset.')
    expect(mfaResetErrorKey(404, false)).toBe('adminUser.errors.gone')
    expect(mfaResetErrorKey(500, false)).toBeUndefined()
    expect(mfaResetErrorKey(undefined, false)).toBeUndefined()
  })
})
