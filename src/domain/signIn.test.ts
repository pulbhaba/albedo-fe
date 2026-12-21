import { describe, expect, it } from 'vitest'

import { isInvalidGrant, mfaStepFailure } from './signIn'

function failure (status: number, data: unknown = {}): unknown {
  return { response: { status, data } }
}

describe('code step failures', () => {
  it('starts again from the password on invalid_grant', () => {
    const refused = failure(400, { error: 'invalid_grant', error_description: 'Bad credentials' })
    expect(isInvalidGrant(refused)).toBe(true)
    expect(mfaStepFailure(refused)).toEqual({ restart: true })
  })

  it('starts again from the password when the account is refused with 401', () => {
    expect(mfaStepFailure(failure(401, ''))).toEqual({ restart: true })
    expect(mfaStepFailure(failure(401))).toEqual({ restart: true })
    expect(mfaStepFailure({ response: { status: 401 } })).toEqual({ restart: true })
  })

  it('stays on the code step when rate limited', () => {
    expect(mfaStepFailure(failure(429))).toEqual({ restart: false, message: { key: 'errors.rateLimited' } })
  })

  it('stays on the code step without an answer', () => {
    expect(mfaStepFailure(new Error('offline'))).toEqual({ restart: false, message: { key: 'errors.network' } })
  })

  it('stays on the code step on a server failure', () => {
    expect(mfaStepFailure(failure(503))).toEqual({ restart: false, message: { key: 'errors.server' } })
    expect(isInvalidGrant(failure(500, { error: 'server_error' }))).toBe(false)
  })
})
