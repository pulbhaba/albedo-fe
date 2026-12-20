/**
 * Route access rules. Roles are independent: no role implies another, so a
 * route lists every role it needs and the user must hold all of them.
 *
 * - `ROLE_USER`: reader (catalog, novels, chapters, library).
 * - `ROLE_EDITOR`: writer (their own novels and chapters).
 * - `ROLE_ADMIN`: administration only (users, writer requests, novel
 *   moderation, genres).
 */

export const ROLE_USER = 'ROLE_USER'
export const ROLE_EDITOR = 'ROLE_EDITOR'
export const ROLE_ADMIN = 'ROLE_ADMIN'

export const READER_ROLES = [ROLE_USER] as const
export const WRITER_ROLES = [ROLE_EDITOR] as const
export const ADMIN_ROLES = [ROLE_ADMIN] as const

export const READER_HOME = '/novels'
export const WRITER_HOME = '/write'
export const ADMIN_AREA = '/admin'
export const ADMIN_HOME = '/admin/users'

export interface AccessMeta {
  requiresAuth?: boolean
  requiresRoles?: readonly string[]
  guestOnly?: boolean
}

export interface AccessTarget {
  fullPath: string
  meta: AccessMeta
}

export interface AccessSession {
  isAuthenticated: boolean
  roles: readonly string[]
}

export type AccessDecision =
  | true
  | string
  | { name: string, query?: Record<string, string> }

export function hasAllRoles (roles: readonly string[], requiredRoles?: readonly string[]): boolean {
  return !requiredRoles?.length || requiredRoles.every((role) => roles.includes(role))
}

/**
 * The page a user lands on after signing in without a redirect target: the
 * catalog for readers, then the writing area, then administration.
 */
export function homeRouteFor (roles: readonly string[]): string {
  if (roles.includes(ROLE_USER)) {
    return READER_HOME
  }

  if (roles.includes(ROLE_EDITOR)) {
    return WRITER_HOME
  }

  if (roles.includes(ROLE_ADMIN)) {
    return ADMIN_HOME
  }

  return '/forbidden'
}

/**
 * Accepts only same-origin app paths as a post-login redirect target, so a
 * crafted `?redirect=` cannot send the user to another site or back to a
 * sign-in page.
 */
export function safeRedirectTarget (value: unknown): string | null {
  const target = Array.isArray(value) ? value[0] : value

  if (typeof target !== 'string' || !target.startsWith('/') || target.startsWith('//') || target.includes('\\')) {
    return null
  }

  if (/^\/(login|signup)(\/|\?|#|$)/.test(target)) {
    return null
  }

  return target
}

/** Navigation guard decision for a route, given the current session. */
export function resolveAccess (to: AccessTarget, session: AccessSession): AccessDecision {
  const { meta } = to

  if (meta.guestOnly) {
    return session.isAuthenticated ? homeRouteFor(session.roles) : true
  }

  const needsSession = Boolean(meta.requiresAuth || meta.requiresRoles?.length)

  if (needsSession && !session.isAuthenticated) {
    return { name: 'Login', query: { redirect: to.fullPath } }
  }

  if (!hasAllRoles(session.roles, meta.requiresRoles)) {
    return { name: 'Forbidden' }
  }

  return true
}

export interface NavItem {
  /** Locale key of the label. */
  labelKey: string
  to: string
  requiresRoles: readonly string[]
  /** Hide the item when the user already holds any of these roles. */
  hiddenForRoles?: readonly string[]
}

export const NAV_ITEMS: readonly NavItem[] = [
  { labelKey: 'nav.novels', to: READER_HOME, requiresRoles: READER_ROLES },
  { labelKey: 'nav.library', to: '/library', requiresRoles: READER_ROLES },
  { labelKey: 'nav.myNovels', to: WRITER_HOME, requiresRoles: WRITER_ROLES },
  { labelKey: 'nav.becomeWriter', to: '/dashboard', requiresRoles: READER_ROLES, hiddenForRoles: WRITER_ROLES },
  { labelKey: 'nav.admin', to: ADMIN_AREA, requiresRoles: ADMIN_ROLES }
]

/** Navigation entries the user's roles allow. */
export function navItemsFor (roles: readonly string[]): NavItem[] {
  return NAV_ITEMS.filter((item) => {
    return hasAllRoles(roles, item.requiresRoles) &&
      !item.hiddenForRoles?.some((role) => roles.includes(role))
  })
}
