import { createRouter, createWebHistory } from 'vue-router'

import pinia from '@/store'
import { useAuthStore } from '@/store/auth'
import { resolveAccess } from './access'
import { routes } from './routes'

export { routes }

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
