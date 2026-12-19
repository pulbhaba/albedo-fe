import { describe, expect, it } from 'vitest'

import {
  ADMIN_HOME,
  ADMIN_ROLES,
  homeRouteFor,
  navItemsFor,
  READER_HOME,
  READER_ROLES,
  resolveAccess,
  safeRedirectTarget,
  WRITER_HOME,
  WRITER_ROLES
} from './access'

const PEOPLE = {
  reader: ['ROLE_USER'],
  writer: ['ROLE_EDITOR'],
  admin: ['ROLE_ADMIN'],
  everything: ['ROLE_USER', 'ROLE_EDITOR', 'ROLE_ADMIN']
} as const

type Person = keyof typeof PEOPLE

const ROUTES = {
  '/novels': READER_ROLES,
  '/novels/1': READER_ROLES,
  '/library': READER_ROLES,
  '/dashboard': READER_ROLES,
  '/write': WRITER_ROLES,
  '/write/1': WRITER_ROLES,
  '/admin/requests': ADMIN_ROLES
} as const

type GuardedPath = keyof typeof ROUTES

const ALLOWED: Record<Person, GuardedPath[]> = {
  reader: ['/novels', '/novels/1', '/library', '/dashboard'],
  writer: ['/write', '/write/1'],
  admin: ['/admin/requests'],
  everything: Object.keys(ROUTES) as GuardedPath[]
}

function access (path: GuardedPath, roles: readonly string[]) {
  return resolveAccess(
    { fullPath: path, meta: { requiresAuth: true, requiresRoles: ROUTES[path] } },
    { isAuthenticated: true, roles }
  )
}

describe('route guard role matrix', () => {
  (Object.keys(PEOPLE) as Person[]).forEach((person) => {
    (Object.keys(ROUTES) as GuardedPath[]).forEach((path) => {
      const allowed = ALLOWED[person].includes(path)

      it(`${allowed ? 'allows' : 'forbids'} ${path} for ${person}`, () => {
        expect(access(path, PEOPLE[person])).toEqual(allowed ? true : { name: 'Forbidden' })
      })
    })
  })

  it('sends signed-out visitors to sign in with the requested path', () => {
    expect(resolveAccess(
      { fullPath: '/write/7?tab=chapters', meta: { requiresRoles: WRITER_ROLES } },
      { isAuthenticated: false, roles: [] }
    )).toEqual({ name: 'Login', query: { redirect: '/write/7?tab=chapters' } })
  })

  it('lets anyone reach public pages such as the 404 page', () => {
    expect(resolveAccess({ fullPath: '/missing', meta: {} }, { isAuthenticated: false, roles: [] })).toBe(true)
  })

  it('sends signed-in users away from sign-in and sign-up to their home', () => {
    const meta = { guestOnly: true }

    expect(resolveAccess({ fullPath: '/login', meta }, { isAuthenticated: true, roles: PEOPLE.writer })).toBe(WRITER_HOME)
    expect(resolveAccess({ fullPath: '/signup', meta }, { isAuthenticated: false, roles: [] })).toBe(true)
  })
})

describe('role-appropriate home', () => {
  it.each([
    [PEOPLE.reader, READER_HOME],
    [PEOPLE.writer, WRITER_HOME],
    [PEOPLE.admin, ADMIN_HOME],
    [PEOPLE.everything, READER_HOME],
    [['ROLE_EDITOR', 'ROLE_ADMIN'], WRITER_HOME],
    [[], '/forbidden']
  ])('sends %j to %s', (roles, home) => {
    expect(homeRouteFor(roles)).toBe(home)
  })
})

describe('navigation by role', () => {
  const labels = (roles: readonly string[]) => navItemsFor(roles).map((item) => item.label)

  it('shows only reader items and the writer request to a reader', () => {
    expect(labels(PEOPLE.reader)).toEqual(['Novels', 'Library', 'Become a writer'])
  })

  it('shows only writing to a writer without other roles', () => {
    expect(labels(PEOPLE.writer)).toEqual(['My novels'])
  })

  it('shows only administration to an administrator without other roles', () => {
    expect(labels(PEOPLE.admin)).toEqual(['Admin'])
  })

  it('shows every area, without the writer request, to someone with all roles', () => {
    expect(labels(PEOPLE.everything)).toEqual(['Novels', 'Library', 'My novels', 'Admin'])
  })
})

describe('post-login redirect targets', () => {
  it.each([
    ['/novels/1', '/novels/1'],
    ['/write?draft=1', '/write?draft=1'],
    [['/library'], '/library'],
    ['https://example.com', null],
    ['//example.com/path', null],
    ['/\\example.com', null],
    ['/login?redirect=/novels', null],
    ['/signup', null],
    [undefined, null]
  ])('treats %j as %j', (value, expected) => {
    expect(safeRedirectTarget(value)).toBe(expected)
  })
})
