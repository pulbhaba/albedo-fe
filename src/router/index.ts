import { createRouter, createWebHistory, RouteRecordRaw } from 'vue-router'
import LoginView from '@/views/LoginView.vue'
import SignUpView from '@/views/SignUpView.vue'
import DashboardView from '@/views/DashboardView.vue'
import BooksView from '@/views/BooksView.vue'
import LibraryView from '@/views/LibraryView.vue'
import NovelReaderView from '@/views/NovelReaderView.vue'
import ManuscriptsView from '@/views/ManuscriptsView.vue'
import ManuscriptEditorView from '@/views/ManuscriptEditorView.vue'
import PromotionApprovalsView from '@/views/PromotionApprovalsView.vue'
import ForbiddenView from '@/views/ForbiddenView.vue'
import NotFoundView from '@/views/NotFoundView.vue'
import pinia from '@/store'
import { useAuthStore } from '@/store/auth'
import {
  ADMIN_HOME,
  ADMIN_ROLES,
  homeRouteFor,
  READER_ROLES,
  resolveAccess,
  WRITER_ROLES
} from './access'

/* eslint-disable no-unused-vars */
declare module 'vue-router' {
  interface RouteMeta {
    /** Signed-in users only. Implied by `requiresRoles`. */
    requiresAuth?: boolean
    /** Every listed role is required; roles do not imply one another. */
    requiresRoles?: readonly string[]
    /** Sign-in and sign-up: signed-in users are sent to their home page. */
    guestOnly?: boolean
    /** Render without the app shell. */
    bare?: boolean
    title?: string
  }
}
/* eslint-enable no-unused-vars */

export const routes: RouteRecordRaw[] = [
  {
    path: '/',
    name: 'Home',
    redirect: () => {
      const authStore = useAuthStore(pinia)
      return authStore.isAuthenticated ? homeRouteFor(authStore.roles) : '/login'
    }
  },
  { path: '/login', name: 'Login', component: LoginView, meta: { guestOnly: true, bare: true, title: 'Sign in' } },
  { path: '/signup', name: 'SignUp', component: SignUpView, meta: { guestOnly: true, bare: true, title: 'Create an account' } },

  // Reader (ROLE_USER)
  { path: '/novels', name: 'Novels', component: BooksView, meta: { requiresRoles: READER_ROLES, title: 'Novels' } },
  { path: '/novels/:novelId', name: 'Novel', component: NovelReaderView, meta: { requiresRoles: READER_ROLES, title: 'Novel' } },
  { path: '/library', name: 'Library', component: LibraryView, meta: { requiresRoles: READER_ROLES, title: 'Library' } },
  { path: '/dashboard', name: 'BecomeWriter', component: DashboardView, meta: { requiresRoles: READER_ROLES, title: 'Become a writer' } },

  // Writer (ROLE_EDITOR)
  { path: '/write', name: 'Writing', component: ManuscriptsView, meta: { requiresRoles: WRITER_ROLES, title: 'My novels' } },
  { path: '/write/:novelId', name: 'WritingNovel', component: ManuscriptEditorView, meta: { requiresRoles: WRITER_ROLES, title: 'Edit novel' } },

  // Administration (ROLE_ADMIN)
  { path: '/admin', redirect: ADMIN_HOME },
  { path: ADMIN_HOME, name: 'AdminRequests', component: PromotionApprovalsView, meta: { requiresRoles: ADMIN_ROLES, title: 'Writer requests' } },

  { path: '/forbidden', name: 'Forbidden', component: ForbiddenView, meta: { requiresAuth: true, title: 'Access denied' } },

  // Paths used before the route rename.
  { path: '/books', redirect: '/novels' },
  { path: '/books/:novelId', redirect: (to) => ({ name: 'Novel', params: { novelId: to.params.novelId } }) },
  { path: '/writing/manuscripts', redirect: '/write' },
  { path: '/writing/manuscripts/:novelId', redirect: (to) => ({ name: 'WritingNovel', params: { novelId: to.params.novelId } }) },
  { path: '/promotions', redirect: ADMIN_HOME },

  { path: '/:pathMatch(.*)*', name: 'NotFound', component: NotFoundView, meta: { title: 'Page not found' } }
]

const router = createRouter({
  history: createWebHistory(),
  routes
})

router.beforeEach((to) => {
  const authStore = useAuthStore(pinia)

  return resolveAccess(to, { isAuthenticated: authStore.isAuthenticated, roles: authStore.roles })
})

router.afterEach((to) => {
  if (typeof document !== 'undefined') {
    document.title = to.meta.title ? `${to.meta.title} · Siththara` : 'Siththara'
  }
})

export default router
