import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  API_PREFIX,
  getAuthApiUrl,
  getAuthClientId,
  getAuthClientSecret,
  getNovelsApiUrl
} from './runtime'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('runtime configuration', () => {
  it('prefers deployment runtime values and normalizes API URLs', () => {
    vi.stubGlobal('window', {
      __ALBEDO_CONFIG__: {
        authApiUrl: 'https://auth.example.test/',
        novelsApiUrl: 'https://novels.example.test/',
        clientId: 'runtime-client',
        clientSecret: 'runtime-secret'
      }
    })

    expect(getAuthApiUrl()).toBe('https://auth.example.test')
    expect(getNovelsApiUrl()).toBe('https://novels.example.test')
    expect(getAuthClientId()).toBe('runtime-client')
    expect(getAuthClientSecret()).toBe('runtime-secret')
  })

  it('falls back to build-time environment values and defaults', () => {
    vi.stubGlobal('window', {})
    vi.stubEnv('VUE_AUTH_API_URL', 'https://build-auth.example.test/')
    vi.stubEnv('VUE_NOVELS_API_URL', 'https://build-novels.example.test/')
    vi.stubEnv('VUE_APP_CLIENT_ID', 'build-client')

    expect(getAuthApiUrl()).toBe('https://build-auth.example.test')
    expect(getNovelsApiUrl()).toBe('https://build-novels.example.test')
    expect(getAuthClientId()).toBe('build-client')
    expect(getAuthClientSecret()).toBe('albedo-secret')
  })

  it('uses the same-origin /api prefix when no service URL is configured', () => {
    vi.stubGlobal('window', { __ALBEDO_CONFIG__: { authApiUrl: '', novelsApiUrl: '' } })
    vi.stubEnv('VUE_AUTH_API_URL', '')
    vi.stubEnv('VUE_NOVELS_API_URL', '')

    expect(getAuthApiUrl()).toBe(API_PREFIX)
    expect(getNovelsApiUrl()).toBe(API_PREFIX)
    expect(API_PREFIX).toBe('/api')
  })
})
