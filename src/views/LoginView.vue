<template>
  <AuthLayout :title="$t('login.title')">
    <div class="space-y-4">
      <AppAlert v-if="notice === 'expired'" tone="info">{{ $t('login.sessionExpired') }}</AppAlert>
      <AppAlert v-else-if="notice === 'password-changed'" tone="success">{{ $t('login.passwordChanged') }}</AppAlert>
      <AppAlert v-else-if="notice === 'registered'" tone="success">{{ $t('login.registered') }}</AppAlert>
      <AppAlert v-if="errorMessage" tone="error">{{ errorMessage }}</AppAlert>
    </div>

    <form class="space-y-5" :class="notice || errorMessage ? 'mt-5' : ''" @submit.prevent="handleLogin">
      <FormField
        id="username"
        v-model="username"
        :label="$t('login.username')"
        :placeholder="$t('login.usernamePrompt')"
        autocomplete="username"
        required
      />
      <FormField
        id="password"
        v-model="password"
        type="password"
        :label="$t('login.password')"
        :placeholder="$t('login.passwordPrompt')"
        autocomplete="current-password"
        required
      />

      <AppButton type="submit" size="lg" block :loading="submitting">
        {{ $t('login.loginBtn') }}
      </AppButton>

      <p class="text-sm text-gray-2">{{ $t('login.accessHelp') }}</p>
    </form>

    <template #footer>
      {{ $t('login.noAccount') }}
      <router-link :to="{ name: 'SignUp', query: redirectQuery }" class="rounded font-medium text-blue-3 hover:text-blue-2">
        {{ $t('login.signUpLink') }}
      </router-link>
    </template>
  </AuthLayout>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import AppAlert from '@/components/AppAlert.vue'
import AppButton from '@/components/AppButton.vue'
import AuthLayout from '@/components/AuthLayout.vue'
import FormField from '@/components/FormField.vue'
import { homeRouteFor, resolveAccess, safeRedirectTarget } from '@/router/access'
import { useAuthStore } from '@/store/auth'

const authStore = useAuthStore()
const route = useRoute()
const router = useRouter()
const { t } = useI18n()

const username = ref(typeof route.query.username === 'string' ? route.query.username : '')
const password = ref('')
const errorMessage = ref('')
const submitting = ref(false)

const redirectTarget = computed(() => safeRedirectTarget(route.query.redirect))
/** The redirect target when the user's roles allow it, otherwise their home page. */
function landingPath (): string {
  const target = redirectTarget.value
  if (target) {
    const resolved = router.resolve(target)
    const session = { isAuthenticated: true, roles: authStore.roles }
    if (resolveAccess({ fullPath: resolved.fullPath, meta: resolved.meta }, session) === true) {
      return target
    }
  }

  return homeRouteFor(authStore.roles)
}

const redirectQuery = computed(() => redirectTarget.value ? { redirect: redirectTarget.value } : {})
const notice = computed(() => {
  if (route.query.reason === 'expired') {
    return 'expired'
  }

  if (route.query.reason === 'password-changed') {
    return 'password-changed'
  }

  return route.query.registered ? 'registered' : ''
})

async function handleLogin (): Promise<void> {
  if (submitting.value || !username.value.trim() || !password.value) {
    return
  }

  submitting.value = true
  errorMessage.value = ''

  try {
    await authStore.login({ username: username.value.trim(), password: password.value })
    await router.replace(landingPath())
  } catch {
    errorMessage.value = t('login.errorMessage')
  } finally {
    submitting.value = false
  }
}
</script>
