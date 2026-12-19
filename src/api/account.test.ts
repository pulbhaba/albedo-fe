import axios from 'axios'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { changeMyPassword, getMyAccount, registerAccount, updateMyAccount } from './account'

const ACCOUNT = {
  id: 7,
  username: 'dora',
  firstName: 'Dora',
  lastName: null,
  emailAddress: 'dora@example.com',
  displayName: 'Dora Writes',
  roles: ['ROLE_EDITOR'],
  createdTime: '2026-03-01T09:30:00'
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('account API', () => {
  it('registers through the public endpoint', async () => {
    const post = vi.spyOn(axios, 'post').mockResolvedValue({ data: { username: 'dora' } } as never)

    await registerAccount({ username: 'dora', password: 'Correct-horse-1', emailAddress: 'dora@example.com' })

    expect(post).toHaveBeenCalledWith('/api/public/user/register', {
      username: 'dora',
      password: 'Correct-horse-1',
      emailAddress: 'dora@example.com'
    })
  })

  it('loads the signed-in account', async () => {
    const get = vi.spyOn(axios, 'get').mockResolvedValue({ data: ACCOUNT } as never)

    await expect(getMyAccount()).resolves.toEqual(ACCOUNT)
    expect(get).toHaveBeenCalledWith('/api/user/me')
  })

  it('patches only the fields it is given, keeping null to clear', async () => {
    const patch = vi.spyOn(axios, 'patch').mockResolvedValue({ data: { ...ACCOUNT, displayName: null } } as never)

    const updated = await updateMyAccount({ displayName: null })

    expect(patch).toHaveBeenCalledWith('/api/user/me', { displayName: null })
    expect(updated.displayName).toBeNull()
  })

  it('changes the password with PUT', async () => {
    const put = vi.spyOn(axios, 'put').mockResolvedValue({ status: 204, data: '' } as never)

    await expect(changeMyPassword({ currentPassword: 'Old-password-1', newPassword: 'New-password-2' }))
      .resolves.toBeUndefined()
    expect(put).toHaveBeenCalledWith('/api/user/me/password', {
      currentPassword: 'Old-password-1',
      newPassword: 'New-password-2'
    })
  })
})
