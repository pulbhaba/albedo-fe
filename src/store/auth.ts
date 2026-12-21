import axios, { AxiosError, AxiosRequestConfig, AxiosResponse } from 'axios'
import { defineStore } from 'pinia'

import { getAuthApiUrl, getAuthClientId, getAuthClientSecret } from '../config/runtime'
import { ROLE_ADMIN, ROLE_EDITOR, ROLE_USER } from '../router/access'

interface StoredTokens {
  accessToken: string
  refreshToken?: string | null
}

interface TokenResponse {
  'access_token': string
  'refresh_token'?: string
}

interface TokenPayload {
  sub?: string
  /** Pen name, or the username when the account has none. */
  name?: unknown
  exp?: number
  roles?: unknown
  authorities?: unknown
}

interface SessionUser {
  username: string
  /** The `name` claim: the pen name, or the username when there is none. */
  name: string
}

interface Session {
  user: SessionUser | null
  roles: string[]
}

interface Credentials {
  username: string
  password: string
  /** Authenticator code or recovery code, sent only when given. */
  mfaCode?: string
}

/** Why a sign-in needs the second step: no code was sent, or it was wrong. */
export type MfaChallengeReason = 'mfa_required' | 'invalid_mfa_code'

const MFA_CHALLENGE_REASONS: readonly string[] = ['mfa_required', 'invalid_mfa_code']

/**
 * Thrown by `login()` when the password was right but the account needs a
 * multi-factor code. Other failures are rethrown unchanged.
 */
export class MfaChallengeError extends Error {
  readonly reason: MfaChallengeReason
  /** The failed token request. */
  readonly original: unknown

  constructor (reason: MfaChallengeReason, original: unknown) {
    super(reason)
    // Keeps `instanceof` working when compiled for older targets.
    Object.setPrototypeOf(this, MfaChallengeError.prototype)
    this.name = 'MfaChallengeError'
    this.reason = reason
    this.original = original
  }
}

export function isMfaChallengeError (error: unknown): error is MfaChallengeError {
  return (error as { name?: unknown } | null | undefined)?.name === 'MfaChallengeError' &&
    MFA_CHALLENGE_REASONS.includes((error as { reason?: unknown }).reason as string)
}

/** The MFA reason in a failed token request, if it is one. */
function mfaChallengeReasonOf (error: unknown): MfaChallengeReason | null {
  const response = (error as { response?: { status?: number, data?: unknown } } | null | undefined)?.response
  const code = (response?.data as { error?: unknown } | undefined)?.error

  return response?.status === 400 && typeof code === 'string' && MFA_CHALLENGE_REASONS.includes(code)
    ? code as MfaChallengeReason
    : null
}

export const TOKEN_STORAGE_KEY = 'albedo.auth.tokens'

/**
 * Scopes requested at sign-in. Without a `scope` parameter auth grants every
 * scope of the client, including `openid`, and the refresh-token grant then
 * fails for that session. The app needs only the API scopes; refreshed tokens
 * keep the scopes granted at sign-in.
 */
export const TOKEN_SCOPE = 'read write'

/** Requests that must never trigger a token refresh or retry. */
const SESSION_ENDPOINTS = ['/oauth2/token', '/oauth2/revoke', '/user/logout']

function authEndpoint (path: string): string {
  return `${getAuthApiUrl()}${path}`
}

function decodeBase64Url (value: string): string {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/')
  const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=')
  const decoded = atob(padded)

  return decodeURIComponent(
    decoded
      .split('')
      .map((character) => `%${`00${character.charCodeAt(0).toString(16)}`.slice(-2)}`)
      .join('')
  )
}

export function decodeAccessToken (accessToken?: string | null): TokenPayload {
  if (!accessToken) {
    return {}
  }

  try {
    return JSON.parse(decodeBase64Url(accessToken.split('.')[1]))
  } catch {
    return {}
  }
}

/**
 * True when the token carries an expiry that has passed. Tokens without an
 * `exp` claim are treated as unexpired; the API remains the authority.
 */
export function isAccessTokenExpired (accessToken: string | null | undefined, now = Date.now()): boolean {
  const exp = decodeAccessToken(accessToken).exp
  return typeof exp === 'number' && exp * 1000 <= now
}

function normalizeRoles (rawRoles: unknown): string[] {
  if (Array.isArray(rawRoles)) {
    return rawRoles.filter((role): role is string => typeof role === 'string' && Boolean(role))
  }

  if (typeof rawRoles === 'string') {
    return rawRoles
      .split(/[,\s]+/)
      .map((role) => role.trim())
      .filter((role) => role.startsWith('ROLE_'))
  }

  return []
}

function buildSession (accessToken?: string | null): Session {
  const payload = decodeAccessToken(accessToken)
  const username = payload.sub || null
  const name = typeof payload.name === 'string' ? payload.name.trim() : ''

  return {
    user: username ? { username, name: name || username } : null,
    roles: normalizeRoles(payload.roles || payload.authorities)
  }
}

function storage (): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

function getStoredTokens (): StoredTokens | null {
  try {
    const storedTokens = storage()?.getItem(TOKEN_STORAGE_KEY)
    return storedTokens ? JSON.parse(storedTokens) as StoredTokens : null
  } catch {
    return null
  }
}

function storeTokens (tokens: StoredTokens): void {
  storage()?.setItem(TOKEN_STORAGE_KEY, JSON.stringify(tokens))
}

function removeStoredTokens (): void {
  storage()?.removeItem(TOKEN_STORAGE_KEY)
}

/**
 * Stored tokens that still describe a usable session. An expired access token
 * without a refresh token cannot be renewed, so it is discarded at startup.
 */
function loadUsableTokens (): StoredTokens | null {
  const tokens = getStoredTokens()

  if (!tokens?.accessToken) {
    return null
  }

  if (isAccessTokenExpired(tokens.accessToken) && !tokens.refreshToken) {
    removeStoredTokens()
    return null
  }

  return tokens
}

function buildTokenRequestBody (params: Record<string, string>): URLSearchParams {
  const body = new URLSearchParams()

  Object.entries({
    client_id: getAuthClientId(),
    client_secret: getAuthClientSecret(),
    ...params
  }).forEach(([key, value]) => {
    if (value) {
      body.append(key, value)
    }
  })

  return body
}

function applyAuthHeader (accessToken: string | null): void {
  if (accessToken) {
    axios.defaults.headers.common.Authorization = `Bearer ${accessToken}`
  } else {
    delete axios.defaults.headers.common.Authorization
  }
}

function requestToken (params: Record<string, string>): Promise<AxiosResponse<TokenResponse>> {
  return axios.post<TokenResponse>(authEndpoint('/oauth2/token'), buildTokenRequestBody(params), {
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded'
    }
  })
}

function requestLogout (refreshToken: string | null): Promise<AxiosResponse> {
  return axios.post(authEndpoint('/user/logout'), {
    refreshToken
  })
}

function requestTokenRevocation (token: string, tokenTypeHint: string): Promise<AxiosResponse> {
  return axios.post(
    authEndpoint('/oauth2/revoke'),
    buildTokenRequestBody({
      token,
      token_type_hint: tokenTypeHint
    }),
    {
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded'
      }
    }
  )
}

/** The refresh request in flight, shared by every caller until it settles. */
let refreshInFlight: Promise<void> | null = null

export const useAuthStore = defineStore('auth', {
  state: () => {
    const storedTokens = loadUsableTokens()
    const session = buildSession(storedTokens?.accessToken)

    applyAuthHeader(storedTokens?.accessToken || null)

    return {
      accessToken: storedTokens?.accessToken || null,
      refreshTokenValue: storedTokens?.refreshToken || null,
      isAuthenticated: Boolean(storedTokens?.accessToken),
      user: session.user,
      roles: session.roles
    }
  },
  getters: {
    username: (state) => state.user?.username || null,
    /** The name to show for the signed-in user: pen name, else username. */
    displayName: (state) => state.user?.name || state.user?.username || null,
    hasRole: (state) => (role: string) => state.roles.includes(role),
    isReader: (state) => state.roles.includes(ROLE_USER),
    canApprovePromotions: (state) => state.roles.includes(ROLE_ADMIN),
    canManageManuscripts: (state) => state.roles.includes(ROLE_EDITOR)
  },
  actions: {
    setTokens (tokens: TokenResponse): void {
      const accessToken = tokens.access_token
      const session = buildSession(accessToken)

      this.accessToken = accessToken
      this.refreshTokenValue = tokens.refresh_token || this.refreshTokenValue
      this.isAuthenticated = true
      this.user = session.user
      this.roles = session.roles
      applyAuthHeader(accessToken)
      storeTokens({
        accessToken,
        refreshToken: this.refreshTokenValue
      })
    },
    clearSession () {
      this.accessToken = null
      this.refreshTokenValue = null
      this.isAuthenticated = false
      this.user = null
      this.roles = []
      applyAuthHeader(null)
      removeStoredTokens()
    },
    /**
     * Signs in with the password grant. Throws `MfaChallengeError` when the
     * account needs a code (`mfa_required`) or the code was wrong
     * (`invalid_mfa_code`); the caller then resends the same credentials with
     * `mfaCode`.
     */
    async login (credentials: Credentials): Promise<void> {
      const params: Record<string, string> = {
        grant_type: 'password',
        username: credentials.username,
        password: credentials.password,
        scope: TOKEN_SCOPE
      }

      // Apps often show `123 456`; hyphens in recovery codes are kept.
      const mfaCode = credentials.mfaCode?.replace(/\s+/g, '')
      if (mfaCode) {
        params.mfa_code = mfaCode
      }

      let response: AxiosResponse<TokenResponse>
      try {
        response = await requestToken(params)
      } catch (error) {
        const reason = mfaChallengeReasonOf(error)
        throw reason ? new MfaChallengeError(reason, error) : error
      }

      this.setTokens(response.data)
    },
    /**
     * Exchanges the refresh token for new tokens. Concurrent callers share one
     * request, so a burst of 401 responses causes a single refresh.
     */
    refreshToken (): Promise<void> {
      if (refreshInFlight) {
        return refreshInFlight
      }

      const refreshTokenValue = this.refreshTokenValue
      if (!refreshTokenValue) {
        return Promise.reject(new Error('No refresh token available'))
      }

      refreshInFlight = requestToken({
        grant_type: 'refresh_token',
        refresh_token: refreshTokenValue
      })
        .then((response) => {
          this.setTokens(response.data)
        })
        .finally(() => {
          refreshInFlight = null
        })

      return refreshInFlight
    },
    async logout (): Promise<void> {
      const accessToken = this.accessToken
      const refreshToken = this.refreshTokenValue
      const logoutRequests = []

      if (accessToken) {
        logoutRequests.push(requestLogout(refreshToken))
      }

      if (refreshToken) {
        logoutRequests.push(requestTokenRevocation(refreshToken, 'refresh_token'))
      }

      try {
        await Promise.allSettled(logoutRequests)
      } finally {
        this.clearSession()
      }
    }
  }
})

export interface AuthInterceptorOptions {
  /** Called once when the session ends because it could not be renewed. */
  onSessionExpired?: () => void
}

type RetriableRequest = AxiosRequestConfig & { _retry?: boolean }

function isSessionEndpoint (url: string): boolean {
  return SESSION_ENDPOINTS.some((path) => url.includes(path))
}

function authorizationOf (request: RetriableRequest): string | undefined {
  const headers = request.headers as Record<string, unknown> | undefined
  const value = headers?.Authorization ?? headers?.authorization
  return typeof value === 'string' ? value : undefined
}

let interceptorId: number | null = null

/**
 * Retries a request that failed with 401 once, after renewing the session.
 * When renewal is impossible the session is cleared and `onSessionExpired`
 * runs, so the app can send the user to sign in again.
 */
export function setupAuthInterceptors (
  pinia: Parameters<typeof useAuthStore>[0],
  options: AuthInterceptorOptions = {}
): void {
  if (interceptorId !== null) {
    axios.interceptors.response.eject(interceptorId)
  }

  interceptorId = axios.interceptors.response.use(
    (response) => response,
    async (error: AxiosError) => {
      const originalRequest = error.config as RetriableRequest | undefined

      if (
        error?.response?.status !== 401 ||
        !originalRequest ||
        originalRequest._retry ||
        isSessionEndpoint(originalRequest.url ?? '')
      ) {
        return Promise.reject(error)
      }

      originalRequest._retry = true
      const authStore = useAuthStore(pinia)

      if (!authStore.isAuthenticated) {
        return Promise.reject(error)
      }

      const sentWith = authorizationOf(originalRequest)
      const current = authStore.accessToken ? `Bearer ${authStore.accessToken}` : undefined

      try {
        // Another request may already have renewed the session; reuse that token.
        if (!current || sentWith === current) {
          await authStore.refreshToken()
        }
      } catch (refreshError) {
        if (authStore.isAuthenticated) {
          authStore.clearSession()
          options.onSessionExpired?.()
        }

        return Promise.reject(refreshError)
      }

      originalRequest.headers = {
        ...(originalRequest.headers as Record<string, unknown> | undefined),
        Authorization: `Bearer ${authStore.accessToken}`
      } as AxiosRequestConfig['headers']

      return axios(originalRequest)
    }
  )
}
