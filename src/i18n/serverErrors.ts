import { Message, msg } from './message'

/**
 * Reading errors from the services without showing their text. Service
 * messages are English and written for developers, so the UI maps what it
 * recognises (status codes, field names) to its own localised text and falls
 * back to a generic message otherwise.
 */

interface ResponseLike {
  status?: number
  data?: unknown
}

function responseOf (error: unknown): ResponseLike | undefined {
  return (error as { response?: ResponseLike } | null | undefined)?.response
}

/** The HTTP status of a failed request, or `undefined` when there was no answer. */
export function httpStatus (error: unknown): number | undefined {
  return responseOf(error)?.status
}

/** True when the request got no answer (offline, DNS, CORS, timeout). */
export function isNetworkError (error: unknown): boolean {
  return !responseOf(error)
}

/**
 * The service's message, trimmed, for matching only. Never show it: map it to
 * a localised message instead.
 */
export function serverMessage (error: unknown): string {
  const data = responseOf(error)?.data as { message?: unknown } | string | undefined
  if (typeof data === 'string') {
    return data.trim()
  }

  return typeof data?.message === 'string' ? data.message.trim() : ''
}

/** The `field` a service names in a validation error, if any. */
export function serverField (error: unknown): string | undefined {
  const data = responseOf(error)?.data as { field?: unknown } | undefined
  return typeof data?.field === 'string' ? data.field : undefined
}

/**
 * A message for a failed request based on its status, translated when shown. `fallbackKey`
 * names the message for errors without a more specific meaning (such as
 * "Could not save the chapter").
 */
export function errorMessageFor (error: unknown, fallbackKey = 'errors.generic'): Message {
  const response = responseOf(error)

  // A response the client could not read (see `MalformedResponseError`).
  if ((error as { name?: unknown } | null | undefined)?.name === 'MalformedResponseError') {
    return msg('errors.unexpectedResponse')
  }

  if (!response) {
    return msg('errors.network')
  }

  switch (response.status) {
  case 401:
    return msg('errors.unauthorized')
  case 403:
    return msg('errors.forbidden')
  case 404:
    return msg('errors.notFound')
  case 413:
    return msg('errors.tooLarge')
  case 429:
    return msg('errors.rateLimited')
  }

  // A server failure gets the caller's own message when it has one ("Could
  // not remove the cover."), which says more than a generic server error.
  if (response.status !== undefined && response.status >= 500 && fallbackKey === 'errors.generic') {
    return msg('errors.server')
  }

  return msg(fallbackKey)
}
