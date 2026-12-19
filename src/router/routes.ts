import type { RouteRecordRaw } from 'vue-router'

import pinia from '@/store'
import { useAuthStore } from '@/store/auth'
import {
  ADMIN_AREA,
  ADMIN_HOME,
  ADMIN_ROLES,
  homeRouteFor,
  READER_ROLES,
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

// Views load on demand, which also lets tests resolve routes without
// compiling single-file components.
const LoginView = () => import('@/views/LoginView.vue')
const SignUpView = () => import('@/views/SignUpView.vue')
const DashboardView = () => import('@/views/DashboardView.vue')
const BooksView = () => import('@/views/BooksView.vue')
const LibraryView = () => import('@/views/LibraryView.vue')
const NovelView = () => import('@/views/NovelView.vue')
const ChapterReaderView = () => import('@/views/ChapterReaderView.vue')
const WriterHomeView = () => import('@/views/WriterHomeView.vue')
const NovelCreateView = () => import('@/views/NovelCreateView.vue')
const NovelDashboardView = () => import('@/views/NovelDashboardView.vue')
const ChapterEditorView = () => import('@/views/ChapterEditorView.vue')
const AdminLayout = () => import('@/views/admin/AdminLayout.vue')
const AdminUsersView = () => import('@/views/admin/AdminUsersView.vue')
const AdminUserDetailView = () => import('@/views/admin/AdminUserDetailView.vue')
const AdminNovelsView = () => import('@/views/admin/AdminNovelsView.vue')
const AdminNovelDetailView = () => import('@/views/admin/AdminNovelDetailView.vue')
const AdminChapterView = () => import('@/views/admin/AdminChapterView.vue')
const AdminGenresView = () => import('@/views/admin/AdminGenresView.vue')
const AccountView = () => import('@/views/AccountView.vue')
const PromotionApprovalsView = () => import('@/views/PromotionApprovalsView.vue')
const ForbiddenView = () => import('@/views/ForbiddenView.vue')
const NotFoundView = () => import('@/views/NotFoundView.vue')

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
  { path: '/novels/:novelId', name: 'Novel', component: NovelView, meta: { requiresRoles: READER_ROLES, title: 'Novel' } },
  { path: '/novels/:novelId/chapters/:chapterId', name: 'NovelChapter', component: ChapterReaderView, meta: { requiresRoles: READER_ROLES, title: 'Chapter' } },
  { path: '/library', name: 'Library', component: LibraryView, meta: { requiresRoles: READER_ROLES, title: 'Library' } },
  { path: '/dashboard', name: 'BecomeWriter', component: DashboardView, meta: { requiresRoles: READER_ROLES, title: 'Become a writer' } },

  // Writer (ROLE_EDITOR)
  { path: '/write', name: 'Writing', component: WriterHomeView, meta: { requiresRoles: WRITER_ROLES, title: 'My novels' } },
  { path: '/write/new', name: 'WritingNewNovel', component: NovelCreateView, meta: { requiresRoles: WRITER_ROLES, title: 'New novel' } },
  { path: '/write/:novelId', name: 'WritingNovel', component: NovelDashboardView, meta: { requiresRoles: WRITER_ROLES, title: 'Novel dashboard' } },
  // The editor is a full-page writing surface without the app header.
  { path: '/write/:novelId/chapters/:chapterId', name: 'WritingChapter', component: ChapterEditorView, meta: { requiresRoles: WRITER_ROLES, bare: true, title: 'Edit chapter' } },

  // Administration (ROLE_ADMIN). Children share the admin sub-navigation.
  {
    path: ADMIN_AREA,
    component: AdminLayout,
    meta: { requiresRoles: ADMIN_ROLES },
    children: [
      { path: '', redirect: ADMIN_HOME },
      { path: 'users', name: 'AdminUsers', component: AdminUsersView, meta: { requiresRoles: ADMIN_ROLES, title: 'Users' } },
      { path: 'users/:username', name: 'AdminUser', component: AdminUserDetailView, meta: { requiresRoles: ADMIN_ROLES, title: 'User' } },
      { path: 'requests', name: 'AdminRequests', component: PromotionApprovalsView, meta: { requiresRoles: ADMIN_ROLES, title: 'Writer requests' } },
      { path: 'novels', name: 'AdminNovels', component: AdminNovelsView, meta: { requiresRoles: ADMIN_ROLES, title: 'Novels' } },
      { path: 'novels/:novelId', name: 'AdminNovel', component: AdminNovelDetailView, meta: { requiresRoles: ADMIN_ROLES, title: 'Novel' } },
      { path: 'novels/:novelId/chapters/:chapterId', name: 'AdminNovelChapter', component: AdminChapterView, meta: { requiresRoles: ADMIN_ROLES, title: 'Chapter' } },
      { path: 'genres', name: 'AdminGenres', component: AdminGenresView, meta: { requiresRoles: ADMIN_ROLES, title: 'Genres' } }
    ]
  },

  // Every signed-in user, whatever their roles.
  { path: '/account', name: 'Account', component: AccountView, meta: { requiresAuth: true, title: 'Your account' } },

  { path: '/forbidden', name: 'Forbidden', component: ForbiddenView, meta: { requiresAuth: true, title: 'Access denied' } },

  // Paths used before the route rename.
  { path: '/books', redirect: '/novels' },
  { path: '/books/:novelId', redirect: (to) => ({ name: 'Novel', params: { novelId: to.params.novelId } }) },
  { path: '/writing/manuscripts', redirect: '/write' },
  { path: '/writing/manuscripts/:novelId', redirect: (to) => ({ name: 'WritingNovel', params: { novelId: to.params.novelId } }) },
  { path: '/promotions', redirect: { name: 'AdminRequests' } },

  { path: '/:pathMatch(.*)*', name: 'NotFound', component: NotFoundView, meta: { title: 'Page not found' } }
]
