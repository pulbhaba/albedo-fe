import { createApp } from 'vue'
import App from './App.vue'
import router from './router'
import pinia from './store'
import { setupAuthInterceptors } from './store/auth'
import './assets/styles/fonts.css'
import './assets/styles/tailwind.css'
import i18n from './i18n'

const app = createApp(App)
app.use(pinia)
setupAuthInterceptors(pinia, {
  // The session could not be renewed: ask the user to sign in again and
  // return them to the page they were on.
  onSessionExpired: () => {
    const current = router.currentRoute.value
    if (current.meta.guestOnly) {
      return
    }

    router.replace({ name: 'Login', query: { redirect: current.fullPath, reason: 'expired' } })
  }
})
app.use(router)
app.use(i18n)
app.mount('#app')
