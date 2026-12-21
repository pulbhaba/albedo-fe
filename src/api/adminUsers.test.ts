import axios from 'axios'
import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  errorStatus,
  getAdminUser,
  grantAdminUserRole,
  listAdminUsers,
  readAdminUser,
  resetAdminUserMfa,
  revokeAdminUserRole,
  setAdminUserEnabled
} from './adminUsers'

const USER = { id: 1, username: 'ana', roles: ['ROLE_USER'], enabled: true, locked: false, mfaEnabled: false }
/** As sent by auth services from before two-step sign-in. */
const OLD_USER = { id: 2, username: 'ben', roles: ['ROLE_USER'], enabled: true, locked: false }

afterEach(() => {
  vi.restoreAllMocks()
})

describe('admin users API', () => {
  it('lists users with only the filters that are set', async () => {
    const get = vi.spyOn(axios, 'get').mockResolvedValue({ data: { items: [], total: 0, page: 0, size: 20 } } as never)

    await listAdminUsers({ query: '  ana ', role: 'ROLE_EDITOR', enabled: false, page: 2, size: 20 })
    await listAdminUsers({ query: '   ' })

    expect(get).toHaveBeenNthCalledWith(1, '/api/admin/users', {
      params: { query: 'ana', role: 'ROLE_EDITOR', enabled: false, page: 2, size: 20 }
    })
    expect(get).toHaveBeenNthCalledWith(2, '/api/admin/users', { params: {} })
  })

  it('loads one user by encoded username', async () => {
    const get = vi.spyOn(axios, 'get').mockResolvedValue({ data: USER } as never)

    await expect(getAdminUser('a b/c')).resolves.toEqual(USER)
    expect(get).toHaveBeenCalledWith('/api/admin/users/a%20b%2Fc')
  })

  it('grants a role with PUT and no body', async () => {
    const put = vi.spyOn(axios, 'put').mockResolvedValue({ data: USER } as never)

    await grantAdminUserRole('ana', 'ROLE_EDITOR')

    expect(put).toHaveBeenCalledWith('/api/admin/users/ana/roles/ROLE_EDITOR')
  })

  it('revokes a role with DELETE', async () => {
    const del = vi.spyOn(axios, 'delete').mockResolvedValue({ data: USER } as never)

    await revokeAdminUserRole('ana', 'ROLE_ADMIN')

    expect(del).toHaveBeenCalledWith('/api/admin/users/ana/roles/ROLE_ADMIN')
  })

  it('sends the enabled flag as a JSON boolean', async () => {
    const put = vi.spyOn(axios, 'put').mockResolvedValue({ data: { ...USER, enabled: false } } as never)

    const updated = await setAdminUserEnabled('ana', false)

    expect(put).toHaveBeenCalledWith('/api/admin/users/ana/enabled', { enabled: false })
    expect(updated.enabled).toBe(false)
  })

  it('reads a missing two-step sign-in flag as off', async () => {
    vi.spyOn(axios, 'get')
      .mockResolvedValueOnce({ data: OLD_USER } as never)
      .mockResolvedValueOnce({ data: { items: [OLD_USER, { ...USER, mfaEnabled: true }], total: 2, page: 0, size: 20 } } as never)

    await expect(getAdminUser('ben')).resolves.toEqual({ ...OLD_USER, mfaEnabled: false })
    const page = await listAdminUsers()
    expect(page.items.map((user) => user.mfaEnabled)).toEqual([false, true])
    expect(page.total).toBe(2)
  })

  it('keeps only a true two-step sign-in flag', () => {
    expect(readAdminUser({ ...USER, mfaEnabled: true }).mfaEnabled).toBe(true)
    expect(readAdminUser({ ...USER, mfaEnabled: null }).mfaEnabled).toBe(false)
    expect(readAdminUser({ ...USER, mfaEnabled: 'yes' as never }).mfaEnabled).toBe(false)
  })

  it('resets two-step sign-in with DELETE and returns the updated account', async () => {
    const del = vi.spyOn(axios, 'delete').mockResolvedValue({ data: { ...USER, mfaEnabled: false } } as never)

    const updated = await resetAdminUserMfa('a b')

    expect(del).toHaveBeenCalledWith('/api/admin/users/a%20b/mfa')
    expect(updated.mfaEnabled).toBe(false)
  })

  it('passes a refused reset on to the caller', async () => {
    vi.spyOn(axios, 'delete').mockRejectedValue({ response: { status: 409 } })

    await expect(resetAdminUserMfa('ana')).rejects.toEqual({ response: { status: 409 } })
  })

  it('reads the HTTP status from an error', () => {
    expect(errorStatus({ response: { status: 409 } })).toBe(409)
    expect(errorStatus(new Error('network'))).toBeUndefined()
    expect(errorStatus(null)).toBeUndefined()
  })
})
