import axios, { AxiosAdapter, AxiosRequestConfig, InternalAxiosRequestConfig } from 'axios'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  isAccessTokenExpired,
  isMfaChallengeError,
  MfaChallengeError,
  setupAuthInterceptors,
  TOKEN_SCOPE,
  TOKEN_STORAGE_KEY,
  useAuthStore
} from './auth'

function base64Url (value: string): string {
  return btoa(value).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function token (payload: Record<string, unknown>): string {
  return `${base64Url('{"alg":"none"}')}.${base64Url(JSON.stringify(payload))}.signature`
}

const nowSeconds = () => Math.floor(Date.now() / 1000)
const validToken = (sub = 'reader', roles = ['ROLE_USER']) => token({ sub, roles, exp: nowSeconds() + 3600 })
const expiredToken = (sub = 'reader') => token({ sub, roles: ['ROLE_USER'], exp: nowSeconds() - 60 })

function memoryStorage (): Storage {
  const values = new Map<string, string>()

  return {
    get length () {
      return values.size
    },
    clear: () => values.clear(),
    getItem: (key) => values.get(key) ?? null,
    key: (index) => Array.from(values.keys())[index] ?? null,
    removeItem: (key) => { values.delete(key) },
    setItem: (key, value) => { values.set(key, String(value)) }
  }
}

function storeTokens (accessToken: string, refreshToken: string | null): void {
  localStorage.setItem(TOKEN_STORAGE_KEY, JSON.stringify({ accessToken, refreshToken }))
}

interface Reply {
  status: number
  data?: unknown
}

function useAdapter (handler: (config: InternalAxiosRequestConfig) => Reply | Promise<Reply>): void {
  const adapter: AxiosAdapter = async (config) => {
    const reply = await handler(config)
    const response = {
      data: reply.data ?? {},
      status: reply.status,
      statusText: String(reply.status),
      headers: {},
      config
    }

    if (reply.status >= 400) {
      throw new axios.AxiosError('Request failed', String(reply.status), config, null, response)
    }

    return response
  }

  axios.defaults.adapter = adapter
}

function authorization (config: AxiosRequestConfig): string | undefined {
  return (config.headers as Record<string, string> | undefined)?.Authorization
}

const originalAdapter = axios.defaults.adapter

beforeEach(() => {
  vi.stubGlobal('localStorage', memoryStorage())
  setActivePinia(createPinia())
})

afterEach(() => {
  axios.defaults.adapter = originalAdapter
  delete axios.defaults.headers.common.Authorization
  vi.unstubAllGlobals()
})

describe('session state at startup', () => {
  it('detects expired access tokens from their exp claim', () => {
    expect(isAccessTokenExpired(expiredToken())).toBe(true)
    expect(isAccessTokenExpired(validToken())).toBe(false)
    expect(isAccessTokenExpired(token({ sub: 'no-expiry' }))).toBe(false)
  })

  it('treats an expired token without a refresh token as signed out', () => {
    storeTokens(expiredToken(), null)

    const store = useAuthStore()

    expect(store.isAuthenticated).toBe(false)
    expect(store.roles).toEqual([])
    expect(localStorage.getItem(TOKEN_STORAGE_KEY)).toBeNull()
  })

  it('keeps an expired token that can still be refreshed', () => {
    storeTokens(expiredToken('dora'), 'refresh-1')

    const store = useAuthStore()

    expect(store.isAuthenticated).toBe(true)
    expect(store.username).toBe('dora')
  })

  it('restores a valid session with its roles', () => {
    storeTokens(validToken('writer', ['ROLE_EDITOR']), 'refresh-1')

    const store = useAuthStore()

    expect(store.isAuthenticated).toBe(true)
    expect(store.roles).toEqual(['ROLE_EDITOR'])
    expect(store.canManageManuscripts).toBe(true)
    expect(store.isReader).toBe(false)
  })

  it('shows the pen name from the name claim, else the username', () => {
    storeTokens(token({ sub: 'dora', name: '  Dora Writes ', exp: nowSeconds() + 3600 }), 'refresh-1')
    expect(useAuthStore().displayName).toBe('Dora Writes')

    setActivePinia(createPinia())
    storeTokens(token({ sub: 'dora', name: '   ', exp: nowSeconds() + 3600 }), 'refresh-1')
    expect(useAuthStore().displayName).toBe('dora')

    setActivePinia(createPinia())
    storeTokens(validToken('ana'), 'refresh-1')
    expect(useAuthStore().displayName).toBe('ana')
  })
})

describe('pen name refresh', () => {
  it('updates the shown name when the refreshed token carries a new name claim', async () => {
    storeTokens(token({ sub: 'dora', name: 'dora', exp: nowSeconds() + 3600 }), 'refresh-1')
    const store = useAuthStore()
    useAdapter(() => ({
      status: 200,
      data: { access_token: token({ sub: 'dora', name: 'Dora Writes', exp: nowSeconds() + 3600 }), refresh_token: 'refresh-2' }
    }))

    await store.refreshToken()

    expect(store.displayName).toBe('Dora Writes')
    expect(store.username).toBe('dora')
  })
})

describe('token refresh', () => {
  it('runs a single refresh for concurrent 401 responses and retries each request', async () => {
    const oldToken = validToken('dora')
    const newToken = validToken('dora', ['ROLE_USER', 'ROLE_EDITOR'])
    storeTokens(oldToken, 'refresh-1')
    const pinia = createPinia()
    setActivePinia(pinia)
    const store = useAuthStore(pinia)
    const onSessionExpired = vi.fn()
    setupAuthInterceptors(pinia, { onSessionExpired })

    let refreshCalls = 0
    useAdapter(async (config) => {
      if (config.url?.endsWith('/oauth2/token')) {
        refreshCalls += 1
        await new Promise((resolve) => setTimeout(resolve, 10))
        return { status: 200, data: { access_token: newToken, refresh_token: 'refresh-2' } }
      }

      return authorization(config) === `Bearer ${newToken}`
        ? { status: 200, data: { url: config.url } }
        : { status: 401 }
    })

    const results = await Promise.all([
      axios.get('/api/novels'),
      axios.get('/api/library'),
      axios.get('/api/manuscripts')
    ])

    expect(refreshCalls).toBe(1)
    expect(results.map((result) => result.data.url)).toEqual(['/api/novels', '/api/library', '/api/manuscripts'])
    expect(store.accessToken).toBe(newToken)
    expect(store.roles).toEqual(['ROLE_USER', 'ROLE_EDITOR'])
    expect(JSON.parse(localStorage.getItem(TOKEN_STORAGE_KEY) || '{}').refreshToken).toBe('refresh-2')
    expect(onSessionExpired).not.toHaveBeenCalled()
  })

  it('clears the session and reports expiry once when the refresh fails', async () => {
    storeTokens(validToken('dora'), 'refresh-1')
    const pinia = createPinia()
    setActivePinia(pinia)
    const store = useAuthStore(pinia)
    const onSessionExpired = vi.fn()
    setupAuthInterceptors(pinia, { onSessionExpired })

    let refreshCalls = 0
    useAdapter((config) => {
      if (config.url?.endsWith('/oauth2/token')) {
        refreshCalls += 1
        return { status: 400, data: { error: 'invalid_grant' } }
      }

      return { status: 401 }
    })

    const results = await Promise.allSettled([axios.get('/api/novels'), axios.get('/api/library')])

    expect(results.every((result) => result.status === 'rejected')).toBe(true)
    expect(refreshCalls).toBe(1)
    expect(store.isAuthenticated).toBe(false)
    expect(localStorage.getItem(TOKEN_STORAGE_KEY)).toBeNull()
    expect(axios.defaults.headers.common.Authorization).toBeUndefined()
    expect(onSessionExpired).toHaveBeenCalledTimes(1)
  })

  it('reports expiry without a refresh request when no refresh token exists', async () => {
    storeTokens(validToken('dora'), null)
    const pinia = createPinia()
    setActivePinia(pinia)
    const store = useAuthStore(pinia)
    const onSessionExpired = vi.fn()
    setupAuthInterceptors(pinia, { onSessionExpired })

    const requested: string[] = []
    useAdapter((config) => {
      requested.push(config.url || '')
      return { status: 401 }
    })

    await expect(axios.get('/api/library')).rejects.toBeTruthy()

    expect(requested).toEqual(['/api/library'])
    expect(store.isAuthenticated).toBe(false)
    expect(onSessionExpired).toHaveBeenCalledTimes(1)
  })

  it('does not retry failed sign-in requests', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const store = useAuthStore(pinia)
    const onSessionExpired = vi.fn()
    setupAuthInterceptors(pinia, { onSessionExpired })

    let calls = 0
    useAdapter(() => {
      calls += 1
      return { status: 401 }
    })

    await expect(store.login({ username: 'dora', password: 'wrong' })).rejects.toBeTruthy()

    expect(calls).toBe(1)
    expect(onSessionExpired).not.toHaveBeenCalled()
  })

  it('sends tokens to the auth service under the /api prefix', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const store = useAuthStore(pinia)
    const urls: string[] = []
    useAdapter((config) => {
      urls.push(config.url || '')
      return { status: 200, data: { access_token: validToken('dora'), refresh_token: 'refresh-1' } }
    })

    await store.login({ username: 'dora', password: 'Correct-horse-1' })

    expect(urls).toEqual(['/api/oauth2/token'])
    expect(store.isAuthenticated).toBe(true)
    expect(axios.defaults.headers.common.Authorization).toBe(`Bearer ${store.accessToken}`)
  })

  it('asks only for the API scopes at sign-in and none on refresh', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const store = useAuthStore(pinia)
    const bodies: URLSearchParams[] = []
    useAdapter((config) => {
      bodies.push(new URLSearchParams(String(config.data)))
      return { status: 200, data: { access_token: validToken('dora'), refresh_token: 'refresh-1' } }
    })

    await store.login({ username: 'dora', password: 'Correct-horse-1' })
    await store.refreshToken()

    expect(bodies[0].get('grant_type')).toBe('password')
    expect(bodies[0].get('scope')).toBe(TOKEN_SCOPE)
    expect(bodies[0].get('scope')?.split(' ')).not.toContain('openid')
    expect(bodies[1].get('grant_type')).toBe('refresh_token')
    expect(bodies[1].has('scope')).toBe(false)
  })
})

describe('multi-factor sign-in', () => {
  function tokenBodies (reply: (body: URLSearchParams) => Reply): URLSearchParams[] {
    const bodies: URLSearchParams[] = []
    useAdapter((config) => {
      const body = new URLSearchParams(String(config.data))
      bodies.push(body)
      return reply(body)
    })
    return bodies
  }

  const signedIn = (): Reply => ({ status: 200, data: { access_token: validToken('dora'), refresh_token: 'refresh-1' } })

  it('sends no mfa_code when none is given and signs in as before', async () => {
    const store = useAuthStore()
    const bodies = tokenBodies(signedIn)

    await store.login({ username: 'dora', password: 'Correct-horse-1' })

    expect(bodies).toHaveLength(1)
    expect(bodies[0].has('mfa_code')).toBe(false)
    expect(bodies[0].get('username')).toBe('dora')
    expect(store.isAuthenticated).toBe(true)
    expect(JSON.parse(localStorage.getItem(TOKEN_STORAGE_KEY) || '{}').refreshToken).toBe('refresh-1')
  })

  it('treats a blank code as no code', async () => {
    const store = useAuthStore()
    const bodies = tokenBodies(signedIn)

    await store.login({ username: 'dora', password: 'Correct-horse-1', mfaCode: '   ' })

    expect(bodies[0].has('mfa_code')).toBe(false)
  })

  it('resends the credentials with the code when one is given', async () => {
    const store = useAuthStore()
    const bodies = tokenBodies(signedIn)

    await store.login({ username: 'dora', password: 'Correct-horse-1', mfaCode: ' abcde-fghij ' })

    expect(bodies[0].get('grant_type')).toBe('password')
    expect(bodies[0].get('username')).toBe('dora')
    expect(bodies[0].get('password')).toBe('Correct-horse-1')
    expect(bodies[0].get('scope')).toBe(TOKEN_SCOPE)
    expect(bodies[0].get('mfa_code')).toBe('abcde-fghij')
    expect(store.isAuthenticated).toBe(true)
  })

  it('drops every space from the code but keeps recovery code hyphens', async () => {
    const store = useAuthStore()
    const bodies = tokenBodies(signedIn)

    await store.login({ username: 'dora', password: 'Correct-horse-1', mfaCode: ' 123 456 ' })
    await store.login({ username: 'dora', password: 'Correct-horse-1', mfaCode: 'abcde - fghij' })

    expect(bodies[0].get('mfa_code')).toBe('123456')
    expect(bodies[1].get('mfa_code')).toBe('abcde-fghij')
  })

  it('reports mfa_required as an MFA challenge without signing in', async () => {
    const store = useAuthStore()
    tokenBodies(() => ({ status: 400, data: { error: 'mfa_required' } }))

    const error = await store.login({ username: 'dora', password: 'Correct-horse-1' }).catch((caught: unknown) => caught)

    expect(error).toBeInstanceOf(MfaChallengeError)
    expect(isMfaChallengeError(error)).toBe(true)
    expect((error as MfaChallengeError).reason).toBe('mfa_required')
    expect(store.isAuthenticated).toBe(false)
    expect(localStorage.getItem(TOKEN_STORAGE_KEY)).toBeNull()
  })

  it('reports invalid_mfa_code as an MFA challenge', async () => {
    const store = useAuthStore()
    tokenBodies(() => ({ status: 400, data: { error: 'invalid_mfa_code' } }))

    const error = await store.login({ username: 'dora', password: 'Correct-horse-1', mfaCode: '123456' })
      .catch((caught: unknown) => caught)

    expect(isMfaChallengeError(error)).toBe(true)
    expect((error as MfaChallengeError).reason).toBe('invalid_mfa_code')
    expect(store.isAuthenticated).toBe(false)
  })

  it('passes other failures through unchanged', async () => {
    const store = useAuthStore()
    tokenBodies(() => ({ status: 400, data: { error: 'invalid_grant' } }))

    const error = await store.login({ username: 'dora', password: 'wrong' }).catch((caught: unknown) => caught)

    expect(isMfaChallengeError(error)).toBe(false)
    expect(axios.isAxiosError(error)).toBe(true)
  })
  it('passes a refused account (401, empty body) through unchanged, with or without a code', async () => {
    const store = useAuthStore()
    tokenBodies(() => ({ status: 401, data: '' }))

    for (const mfaCode of [undefined, '123456']) {
      const error = await store.login({ username: 'dora', password: 'wrong', mfaCode }).catch((caught: unknown) => caught)

      expect(isMfaChallengeError(error)).toBe(false)
      expect((error as { response?: { status?: number } }).response?.status).toBe(401)
    }
    expect(store.isAuthenticated).toBe(false)
  })
})
