import { describe, expect, it } from 'vitest'
import {
  createMemoryHistory,
  createRouter,
  RouteLocationNormalizedLoaded,
  RouteLocationRaw
} from 'vue-router'

import {
  AccessSession,
  ADMIN_HOME,
  homeRouteFor,
  navItemsFor,
  READER_HOME,
  resolveAccess,
  safeRedirectTarget,
  WRITER_HOME
} from './access'
import { routes } from './routes'

const PEOPLE = {
  reader: ['ROLE_USER'],
  writer: ['ROLE_EDITOR'],
  admin: ['ROLE_ADMIN'],
  everything: ['ROLE_USER', 'ROLE_EDITOR', 'ROLE_ADMIN'],
  noRoles: []
} as const

type Person = keyof typeof PEOPLE

// Real paths resolved through the app's route table, so a route with missing
// or wrong `meta.requiresRoles` fails here.
const GUARDED_PATHS = [
  '/novels',
  '/novels/1',
  '/novels/1/chapters/c1',
  '/library',
  '/dashboard',
  '/write',
  '/write/new',
  '/write/1',
  '/write/1/chapters/c1',
  '/admin/users',
  '/admin/users/ana',
  '/admin/requests',
  '/admin/novels',
  '/admin/novels/1',
  '/admin/novels/1/chapters/c1',
  '/admin/genres',
  '/account'
] as const

type GuardedPath = typeof GUARDED_PATHS[number]

const ALLOWED: Record<Person, readonly GuardedPath[]> = {
  reader: ['/novels', '/novels/1', '/novels/1/chapters/c1', '/library', '/dashboard', '/account'],
  writer: ['/write', '/write/new', '/write/1', '/write/1/chapters/c1', '/account'],
  admin: [
    '/admin/users',
    '/admin/users/ana',
    '/admin/requests',
    '/admin/novels',
    '/admin/novels/1',
    '/admin/novels/1/chapters/c1',
    '/admin/genres',
    '/account'
  ],
  everything: GUARDED_PATHS,
  noRoles: ['/account']
}

const router = createRouter({ history: createMemoryHistory(), routes })

function access (path: string, session: AccessSession) {
  const to = router.resolve(path)
  return resolveAccess({ fullPath: to.fullPath, meta: to.meta }, session)
}

describe('route guard role matrix', () => {
  (Object.keys(PEOPLE) as Person[]).forEach((person) => {
    GUARDED_PATHS.forEach((path) => {
      const allowed = ALLOWED[person].includes(path)

      it(`${allowed ? 'allows' : 'forbids'} ${path} for ${person}`, () => {
        expect(access(path, { isAuthenticated: true, roles: PEOPLE[person] }))
          .toEqual(allowed ? true : { name: 'Forbidden' })
      })
    })
  })

  it.each(GUARDED_PATHS)('sends a signed-out visitor from %s to sign in', (path) => {
    expect(access(path, { isAuthenticated: false, roles: [] }))
      .toEqual({ name: 'Login', query: { redirect: path } })
  })

  it('keeps the query string in the sign-in redirect', () => {
    expect(access('/write/7?tab=chapters', { isAuthenticated: false, roles: [] }))
      .toEqual({ name: 'Login', query: { redirect: '/write/7?tab=chapters' } })
  })

  it('resolves the writer routes, with the chapter editor outside the app shell', () => {
    expect(router.resolve('/write/new').name).toBe('WritingNewNovel')
    expect(router.resolve('/write/n1').name).toBe('WritingNovel')
    const editor = router.resolve('/write/n1/chapters/c1')
    expect(editor.name).toBe('WritingChapter')
    expect(editor.params).toEqual({ novelId: 'n1', chapterId: 'c1' })
    expect(editor.meta.bare).toBe(true)
    expect(editor.meta.requiresRoles).toEqual(['ROLE_EDITOR'])
  })

  it('lets anyone reach the 404 page', () => {
    expect(router.resolve('/no/such/page').name).toBe('NotFound')
    expect(access('/no/such/page', { isAuthenticated: false, roles: [] })).toBe(true)
  })

  it('sends signed-in users away from sign-in and sign-up to their home', () => {
    expect(access('/login', { isAuthenticated: true, roles: PEOPLE.writer })).toBe(WRITER_HOME)
    expect(access('/signup', { isAuthenticated: true, roles: PEOPLE.admin })).toBe(ADMIN_HOME)
    expect(access('/signup', { isAuthenticated: false, roles: [] })).toBe(true)
  })

  it('shows a signed-in user without roles the forbidden page', () => {
    expect(access('/forbidden', { isAuthenticated: true, roles: [] })).toBe(true)
    expect(homeRouteFor([])).toBe('/forbidden')
  })

  it.each([
    ['/books', '/novels'],
    ['/books/1', '/novels/1'],
    ['/writing/manuscripts', '/write'],
    ['/writing/manuscripts/1', '/write/1'],
    ['/promotions', '/admin/requests'],
    ['/admin', '/admin/users']
  ])('redirects %s to %s', (from, to) => {
    // Follow the redirect without navigating, which would load the view.
    const resolved = router.resolve(from)
    const redirect = resolved.matched.find((record) => record.redirect)?.redirect
    const location = resolved as unknown as RouteLocationNormalizedLoaded
    const target = typeof redirect === 'function' ? redirect(location, location) : redirect

    expect(target).toBeDefined()
    expect(router.resolve(target as RouteLocationRaw).path).toBe(to)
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
  const labels = (roles: readonly string[]) => navItemsFor(roles).map((item) => item.labelKey)

  it('shows only reader items and the writer request to a reader', () => {
    expect(labels(PEOPLE.reader)).toEqual(['nav.novels', 'nav.library', 'nav.becomeWriter'])
  })

  it('shows only writing to a writer without other roles', () => {
    expect(labels(PEOPLE.writer)).toEqual(['nav.myNovels'])
  })

  it('shows only administration to an administrator without other roles', () => {
    expect(labels(PEOPLE.admin)).toEqual(['nav.admin'])
  })

  it('shows nothing to a signed-in user without roles', () => {
    expect(labels(PEOPLE.noRoles)).toEqual([])
  })

  it('shows every area, without the writer request, to someone with all roles', () => {
    expect(labels(PEOPLE.everything)).toEqual(['nav.novels', 'nav.library', 'nav.myNovels', 'nav.admin'])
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

describe('reader routes', () => {
  it('keeps novel deep links on the novel page and gives each chapter its own route', () => {
    expect(router.resolve('/novels/n1').name).toBe('Novel')

    const chapter = router.resolve('/novels/n1/chapters/c%2F1')
    expect(chapter.name).toBe('NovelChapter')
    expect(chapter.params).toEqual({ novelId: 'n1', chapterId: 'c/1' })
    expect(router.resolve({ name: 'NovelChapter', params: { novelId: 'n1', chapterId: 'c/1' } }).fullPath)
      .toBe('/novels/n1/chapters/c%2F1')
  })
})

describe('admin moderation routes', () => {
  it('resolves the novel, chapter, and genre pages inside the admin area', () => {
    expect(router.resolve('/admin/novels').name).toBe('AdminNovels')
    expect(router.resolve('/admin/novels/n1').name).toBe('AdminNovel')
    expect(router.resolve('/admin/genres').name).toBe('AdminGenres')

    const chapter = router.resolve('/admin/novels/n1/chapters/c%2F1')
    expect(chapter.name).toBe('AdminNovelChapter')
    expect(chapter.params).toEqual({ novelId: 'n1', chapterId: 'c/1' })
    expect(chapter.matched[0].path).toBe('/admin')
  })

  it('keeps the moderation pages from readers and writers who also hold other roles', () => {
    const readerWriter = { isAuthenticated: true, roles: ['ROLE_USER', 'ROLE_EDITOR'] }

    expect(access('/admin/novels/1', readerWriter)).toEqual({ name: 'Forbidden' })
    expect(access('/admin/genres', readerWriter)).toEqual({ name: 'Forbidden' })
  })
})
