import { describe, expect, it } from 'vitest'

import { translate } from '@/i18n/message'
import { duplicateRoleRequestMessage, getApiErrorMessage } from './roleRequests'

const refused = (message: string) => ({ response: { status: 400, data: { message } } })

describe('writer request errors', () => {
  it('names a pending request or an existing role from the auth service wording', () => {
    expect(translate(duplicateRoleRequestMessage(refused('A pending role update request already exists.'))))
      .toBe('You already have a pending writer request. An administrator will review it.')
    expect(translate(duplicateRoleRequestMessage(refused('User already has the requested role.'))))
      .toMatch(/already has writer access/)
  })

  it('leaves other failures to the generic message', () => {
    expect(duplicateRoleRequestMessage(refused('evidence must be 500 characters or fewer.'))).toBeNull()
    expect(duplicateRoleRequestMessage({ response: { status: 409, data: { message: 'A pending role update request already exists.' } } })).toBeNull()
    expect(translate(getApiErrorMessage(refused('anything'), 'becomeWriter.requestFailed'))).toBe('Could not request writer access.')
  })
})
