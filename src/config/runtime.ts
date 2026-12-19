export interface AlbedoRuntimeConfig {
  authApiUrl?: string
  novelsApiUrl?: string
  clientId?: string
  clientSecret?: string
}

interface RuntimeWindow extends Window {
  __ALBEDO_CONFIG__?: AlbedoRuntimeConfig
}

function runtimeConfig (): AlbedoRuntimeConfig {
  if (typeof window === 'undefined') {
    return {}
  }

  return (window as RuntimeWindow).__ALBEDO_CONFIG__ || {}
}

function normalizeUrl (value?: string): string {
  return (value || '').replace(/\/$/, '')
}

export function getAuthApiUrl (): string {
  return normalizeUrl(runtimeConfig().authApiUrl || process.env.VUE_AUTH_API_URL)
}

export function getNovelsApiUrl (): string {
  return normalizeUrl(runtimeConfig().novelsApiUrl || process.env.VUE_NOVELS_API_URL)
}

export function getAuthClientId (): string {
  return runtimeConfig().clientId || process.env.VUE_APP_CLIENT_ID || 'albedo-client'
}

export function getAuthClientSecret (): string {
  return runtimeConfig().clientSecret || process.env.VUE_APP_CLIENT_SECRET || 'albedo-secret'
}
