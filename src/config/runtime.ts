export interface AlbedoRuntimeConfig {
  authApiUrl?: string
  novelsApiUrl?: string
  clientId?: string
  clientSecret?: string
}

interface RuntimeWindow extends Window {
  __ALBEDO_CONFIG__?: AlbedoRuntimeConfig
}

/**
 * Same-origin prefix for every browser API call. The development proxy and the
 * production web server strip it and forward the rest of the path to the auth
 * or novels service, so page routes such as `/library` never collide with API
 * paths. See `docs/api-proxy.md`.
 */
export const API_PREFIX = '/api'

function runtimeConfig (): AlbedoRuntimeConfig {
  if (typeof window === 'undefined') {
    return {}
  }

  return (window as RuntimeWindow).__ALBEDO_CONFIG__ || {}
}

function normalizeUrl (value?: string): string {
  return (value || '').replace(/\/$/, '')
}

/**
 * Base URL for auth service calls: an explicitly configured service URL, or the
 * same-origin `/api` prefix when none is set.
 */
export function getAuthApiUrl (): string {
  return normalizeUrl(runtimeConfig().authApiUrl || process.env.VUE_AUTH_API_URL) || API_PREFIX
}

/**
 * Base URL for novels service calls: an explicitly configured service URL, or
 * the same-origin `/api` prefix when none is set.
 */
export function getNovelsApiUrl (): string {
  return normalizeUrl(runtimeConfig().novelsApiUrl || process.env.VUE_NOVELS_API_URL) || API_PREFIX
}

export function getAuthClientId (): string {
  return runtimeConfig().clientId || process.env.VUE_APP_CLIENT_ID || 'albedo-client'
}

export function getAuthClientSecret (): string {
  return runtimeConfig().clientSecret || process.env.VUE_APP_CLIENT_SECRET || 'albedo-secret'
}
