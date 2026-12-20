import axios from 'axios'
import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  changeMyPassword,
  disableMfa,
  enableMfa,
  getMyAccount,
  getMyMfaStatus,
  regenerateRecoveryCodes,
  registerAccount,
  startMfaSetup,
  updateMyAccount
} from './account'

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

  describe('multi-factor sign-in', () => {
    const CODES = Array.from({ length: 10 }, (_, index) => `abcde-fghi${index}`)

    it('loads the status', async () => {
      const status = { enabled: true, enabledAt: '2026-12-21T10:00:00Z', recoveryCodesRemaining: 8 }
      const get = vi.spyOn(axios, 'get').mockResolvedValue({ data: status } as never)

      await expect(getMyMfaStatus()).resolves.toEqual(status)
      expect(get).toHaveBeenCalledWith('/api/user/me/mfa')
    })

    it('starts the setup with the current password', async () => {
      const setup = { secret: 'JBSWY3DPEHPK3PXP', otpauthUri: 'otpauth://totp/Albedo:dora?secret=JBSWY3DPEHPK3PXP' }
      const post = vi.spyOn(axios, 'post').mockResolvedValue({ data: setup } as never)

      await expect(startMfaSetup('Correct-horse-1')).resolves.toEqual(setup)
      expect(post).toHaveBeenCalledWith('/api/user/me/mfa/setup', { currentPassword: 'Correct-horse-1' })
    })

    it('enables with a code and returns the recovery codes', async () => {
      const post = vi.spyOn(axios, 'post').mockResolvedValue({ data: { recoveryCodes: CODES } } as never)

      await expect(enableMfa('123456')).resolves.toEqual({ recoveryCodes: CODES })
      expect(post).toHaveBeenCalledWith('/api/user/me/mfa/enable', { code: '123456' })
    })

    it('disables with the password and a code', async () => {
      const post = vi.spyOn(axios, 'post').mockResolvedValue({ status: 204, data: '' } as never)

      await expect(disableMfa({ currentPassword: 'Correct-horse-1', code: 'abcde-fghij' })).resolves.toBeUndefined()
      expect(post).toHaveBeenCalledWith('/api/user/me/mfa/disable', { currentPassword: 'Correct-horse-1', code: 'abcde-fghij' })
    })

    it('regenerates the recovery codes with the password and a code', async () => {
      const post = vi.spyOn(axios, 'post').mockResolvedValue({ data: { recoveryCodes: CODES } } as never)

      await expect(regenerateRecoveryCodes({ currentPassword: 'Correct-horse-1', code: '654321' }))
        .resolves.toEqual({ recoveryCodes: CODES })
      expect(post).toHaveBeenCalledWith('/api/user/me/mfa/recovery-codes', { currentPassword: 'Correct-horse-1', code: '654321' })
    })
  })
})
