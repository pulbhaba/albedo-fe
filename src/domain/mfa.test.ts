import { describe, expect, it } from 'vitest'

import {
  formatSecret,
  isLowOnRecoveryCodes,
  isMfaConflict,
  isRecoveryCode,
  isTotpCode,
  mfaErrorFromApi,
  mfaQrImageSrc,
  normalizeCode,
  recoveryCodesText,
  validateMfaCode,
  validateMfaConfirmation,
  validateMfaPassword
} from './mfa'

function failure (status: number, data: unknown = {}): unknown {
  return { response: { status, data } }
}

describe('MFA codes', () => {
  it('drops spaces from a typed code', () => {
    expect(normalizeCode(' 123 456 ')).toBe('123456')
  })

  it('recognises authenticator codes', () => {
    expect(isTotpCode('123456')).toBe(true)
    expect(isTotpCode('123 456')).toBe(true)
    expect(isTotpCode('12345')).toBe(false)
    expect(isTotpCode('12345a')).toBe(false)
  })

  it('recognises recovery codes whatever the case, spaces or hyphens', () => {
    expect(isRecoveryCode('abcde-fgh23')).toBe(true)
    expect(isRecoveryCode('ABCDE FGH23')).toBe(true)
    expect(isRecoveryCode('abcdefgh23')).toBe(true)
    expect(isRecoveryCode('abcde-fgh01')).toBe(false)
    expect(isRecoveryCode('abcde-fgh2')).toBe(false)
  })

  it('validates an authenticator-only code', () => {
    expect(validateMfaCode('', 'totp')?.key).toBe('account.mfa.errors.codeRequired')
    expect(validateMfaCode('12', 'totp')?.key).toBe('account.mfa.errors.codeFormat')
    expect(validateMfaCode('abcde-fgh23', 'totp')?.key).toBe('account.mfa.errors.codeFormat')
    expect(validateMfaCode('123 456', 'totp')).toBeUndefined()
  })

  it('validates an authenticator or recovery code', () => {
    expect(validateMfaCode(' ', 'totpOrRecovery')?.key).toBe('account.mfa.errors.codeOrRecoveryRequired')
    expect(validateMfaCode('12', 'totpOrRecovery')?.key).toBe('account.mfa.errors.codeOrRecoveryFormat')
    expect(validateMfaCode('123456', 'totpOrRecovery')).toBeUndefined()
    expect(validateMfaCode('abcde-fgh23', 'totpOrRecovery')).toBeUndefined()
  })

  it('asks for the current password and a code', () => {
    expect(validateMfaPassword('')).toEqual({ currentPassword: { key: 'account.errors.currentPasswordRequired' } })
    expect(validateMfaPassword('secret')).toEqual({})
    expect(Object.keys(validateMfaConfirmation('', '', 'totp'))).toEqual(['currentPassword', 'code'])
    expect(validateMfaConfirmation('secret', '123456', 'totp')).toEqual({})
  })
})

describe('MFA request errors', () => {
  it('reports a missing answer as a network problem', () => {
    expect(mfaErrorFromApi(new Error('offline'))).toEqual({ form: { key: 'account.errors.network' } })
  })

  it('places a wrong current password under the password field', () => {
    expect(mfaErrorFromApi(failure(403, { message: 'Current password is incorrect' })))
      .toEqual({ currentPassword: { key: 'account.errors.wrongCurrentPassword' } })
    expect(mfaErrorFromApi(failure(403))).toEqual({ currentPassword: { key: 'account.errors.wrongCurrentPassword' } })
  })

  it('reports a locked account on the form', () => {
    expect(mfaErrorFromApi(failure(403, { message: 'Account is locked' })))
      .toEqual({ form: { key: 'account.mfa.errors.locked' } })
  })

  it('places a wrong code under the code field', () => {
    const wrong = failure(400, { message: 'The verification code is not valid.' })
    expect(mfaErrorFromApi(wrong, 'totp')).toEqual({ code: { key: 'account.mfa.errors.wrongCode' } })
    expect(mfaErrorFromApi(wrong, 'totpOrRecovery')).toEqual({ code: { key: 'account.mfa.errors.wrongCodeOrRecovery' } })
  })

  it('places a missing code from the service under the code field', () => {
    const missing = failure(400, { message: 'code is required.' })
    expect(mfaErrorFromApi(missing, 'totp')).toEqual({ code: { key: 'account.mfa.errors.codeRequired' } })
    expect(mfaErrorFromApi(missing, 'totpOrRecovery')).toEqual({ code: { key: 'account.mfa.errors.codeOrRecoveryRequired' } })
  })

  it('places a missing password from the service under the password field', () => {
    expect(mfaErrorFromApi(failure(400, { message: 'currentPassword is required.' }), 'totp'))
      .toEqual({ currentPassword: { key: 'account.errors.currentPasswordRequired' } })
  })

  it('treats any other 400 as an invalid request, not a wrong code', () => {
    expect(mfaErrorFromApi(failure(400))).toEqual({ form: { key: 'errors.invalidRequest' } })
    expect(mfaErrorFromApi(failure(400), 'totp')).toEqual({ form: { key: 'errors.invalidRequest' } })
    expect(mfaErrorFromApi(failure(400, { message: 'Malformed request.' }), 'totpOrRecovery'))
      .toEqual({ form: { key: 'errors.invalidRequest' } })
    expect(mfaErrorFromApi(failure(400, { message: 'The verification code is not valid.' })))
      .toEqual({ form: { key: 'errors.invalidRequest' } })
  })

  it('reports the server wording for a locked account on the form', () => {
    expect(mfaErrorFromApi(failure(403, { message: 'The account cannot change two-factor authentication right now.' })))
      .toEqual({ form: { key: 'account.mfa.errors.locked' } })
    expect(mfaErrorFromApi(failure(403, { message: 'Current password is incorrect.' })))
      .toEqual({ currentPassword: { key: 'account.errors.wrongCurrentPassword' } })
  })

  it('reports a state conflict and recognises it', () => {
    const conflict = failure(409, { message: 'MFA is already enabled' })
    expect(mfaErrorFromApi(conflict)).toEqual({ form: { key: 'account.mfa.errors.conflict' } })
    expect(isMfaConflict(conflict)).toBe(true)
    expect(isMfaConflict(failure(400))).toBe(false)
  })

  it('reports rate limiting and other failures on the form', () => {
    expect(mfaErrorFromApi(failure(429))).toEqual({ form: { key: 'errors.rateLimited' } })
    expect(mfaErrorFromApi(failure(500))).toEqual({ form: { key: 'account.mfa.errors.failed' } })
  })
})

describe('MFA display helpers', () => {
  it('groups the secret in fours', () => {
    expect(formatSecret('jbswy3dpehpk3pxp')).toBe('JBSW Y3DP EHPK 3PXP')
    expect(formatSecret('JBSWY3DPEHPK3PXPAB==')).toBe('JBSW Y3DP EHPK 3PXP AB')
    expect(formatSecret('')).toBe('')
  })

  it('warns when few recovery codes are left', () => {
    expect(isLowOnRecoveryCodes(0)).toBe(true)
    expect(isLowOnRecoveryCodes(2)).toBe(true)
    expect(isLowOnRecoveryCodes(3)).toBe(false)
  })

  it('writes the codes one per line, after an optional heading', () => {
    expect(recoveryCodesText(['aaaaa-bbbbb', 'ccccc-ddddd'])).toBe('aaaaa-bbbbb\nccccc-ddddd\n')
    expect(recoveryCodesText(['aaaaa-bbbbb'], 'Heading')).toBe('Heading\n\naaaaa-bbbbb\n')
  })
})

describe('mfaQrImageSrc', () => {
  const uri = 'otpauth://totp/Albedo:reader%40example.com?secret=JBSWY3DPEHPK3PXP&issuer=Albedo&algorithm=SHA1&digits=6&period=30'

  async function svgOf (src: string): Promise<string> {
    const prefix = 'data:image/svg+xml;charset=utf-8,'
    expect(src.startsWith(prefix)).toBe(true)
    return decodeURIComponent(src.slice(prefix.length))
  }

  it('draws a sharp SVG on a white background', async () => {
    const svg = await svgOf(await mfaQrImageSrc(uri))

    expect(svg).toMatch(/^<svg /)
    expect(svg).toContain('shape-rendering="crispEdges"')
    expect(svg).toContain('fill="#ffffff"')
  })

  it('keeps a 4-module quiet zone around the code', async () => {
    const svg = await svgOf(await mfaQrImageSrc(uri))
    const size = Number(/viewBox="0 0 (\d+) \1"/.exec(svg)?.[1])
    const firstDarkModule = /stroke="#000000" d="M(\d+) (\d+)\.5h/.exec(svg)

    // A QR code is 21 + 4n modules wide, plus the quiet zone on both sides.
    expect((size - 8 - 21) % 4).toBe(0)
    expect(firstDarkModule?.slice(1)).toEqual(['4', '4'])
  })
})
