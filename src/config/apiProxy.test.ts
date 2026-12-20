import { describe, expect, it } from 'vitest'

import { createApiProxy, resolveApiRequest, stripApiPrefix } from '../../api-proxy.config'

const targets = { authTarget: 'http://auth:8080', novelsTarget: 'http://novels:8000' }

describe('development API proxy', () => {
  it.each([
    ['/api/oauth2/token', 'http://auth:8080', '/oauth2/token'],
    ['/api/public/user/register', 'http://auth:8080', '/public/user/register'],
    ['/api/user/role-requests/me', 'http://auth:8080', '/user/role-requests/me'],
    ['/api/admin/promotions?status=PENDING', 'http://auth:8080', '/admin/promotions?status=PENDING'],
    ['/api/novels', 'http://novels:8000', '/novels'],
    ['/api/novels/1/chapters/2', 'http://novels:8000', '/novels/1/chapters/2'],
    ['/api/library', 'http://novels:8000', '/library'],
    ['/api/manuscripts/1/chapters', 'http://novels:8000', '/manuscripts/1/chapters'],
    ['/api/genres', 'http://novels:8000', '/genres'],
    ['/api/moderation/reports', 'http://novels:8000', '/moderation/reports'],
    ['/api/covers/7/abc.webp', 'http://novels:8000', '/covers/7/abc.webp']
  ])('forwards %s to the owning service without the prefix', (path, target, upstreamPath) => {
    expect(resolveApiRequest(path, targets)).toEqual({ target, path: upstreamPath })
  })

  it.each([
    '/library',
    '/novels',
    '/novels/1',
    '/admin/requests',
    '/login',
    '/api',
    '/api/novelsx',
    '/api/coversx/1',
    '/covers/1/abc.png',
    '/api/unknown/path'
  ])('leaves %s to the app', (path) => {
    expect(resolveApiRequest(path, targets)).toBeNull()
  })

  it('has no unprefixed proxy entries', () => {
    Object.keys(createApiProxy(targets)).forEach((context) => {
      expect(context.startsWith('^/api/')).toBe(true)
    })
  })

  it('strips only a leading /api segment', () => {
    expect(stripApiPrefix('/api/novels')).toBe('/novels')
    expect(stripApiPrefix('/apinovels')).toBe('/apinovels')
  })
})
