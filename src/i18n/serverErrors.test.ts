import { afterEach, describe, expect, it } from 'vitest'

import { setLocale } from './index'
import { translate } from './message'
import { errorMessageFor, httpStatus, isNetworkError, serverField, serverMessage } from './serverErrors'

const failure = (status: number, data?: unknown) => ({ response: { status, data } })

describe('service errors', () => {
  afterEach(() => setLocale('en'))

  it('reads the status, message, and field for matching', () => {
    expect(httpStatus(failure(409))).toBe(409)
    expect(httpStatus(new Error('offline'))).toBeUndefined()
    expect(isNetworkError(new Error('offline'))).toBe(true)
    expect(serverMessage(failure(400, { message: ' title is required ' }))).toBe('title is required')
    expect(serverMessage(failure(400, 'plain text'))).toBe('plain text')
    expect(serverField(failure(400, { field: 'title' }))).toBe('title')
  })

  it('maps statuses to localised text and never returns the service text', () => {
    const cases: [unknown, string][] = [
      [new Error('Network Error'), 'errors.network'],
      [failure(401, { message: 'Unauthorized' }), 'errors.unauthorized'],
      [failure(403, { message: 'Access is denied' }), 'errors.forbidden'],
      [failure(404, { message: 'Not Found' }), 'errors.notFound'],
      [failure(413), 'errors.tooLarge'],
      [failure(429), 'errors.rateLimited'],
      [failure(503, { message: 'Service Unavailable' }), 'errors.server'],
      [failure(400, { message: 'title must not be blank' }), 'errors.generic']
    ]

    for (const locale of ['en', 'si'] as const) {
      setLocale(locale)
      for (const [error, key] of cases) {
        const message = translate(errorMessageFor(error))
        expect(message, key).not.toBe(key)
        expect(message).not.toMatch(/Unauthorized|Access is denied|Not Found|Unavailable|must not be blank/)
      }
    }

    setLocale('si')
    expect(translate(errorMessageFor(failure(500)))).not.toMatch(/[A-Za-z]/)
  })

  it('uses the caller fallback for errors without a specific meaning', () => {
    expect(translate(errorMessageFor(failure(400), 'account.errors.saveFailed'))).toBe('Could not save your profile. Please try again.')
  })
})
