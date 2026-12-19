<template>
  <AuthLayout title="Create your account" description="Read novels on Siththara. You can ask to become a writer after signing up.">
    <AppAlert v-if="errors.form" tone="error" class="mb-5">{{ errors.form }}</AppAlert>

    <form class="space-y-5" novalidate @submit.prevent="handleSubmit">
      <FormField
        id="signup-username"
        v-model="form.username"
        label="Username"
        autocomplete="username"
        hint="Used to sign in. 3–32 letters (A–Z), digits, '_', '-' or '.', starting with a letter or digit."
        :maxlength="USERNAME_MAX_LENGTH"
        :error="errors.username"
        required
      />
      <FormField
        id="signup-display-name"
        v-model="form.displayName"
        label="Display name"
        autocomplete="nickname"
        hint="Shown to other readers instead of your username. Up to 50 characters."
        :maxlength="DISPLAY_NAME_MAX_LENGTH"
        :error="errors.displayName"
        optional
      />
      <FormField
        id="signup-email"
        v-model="form.emailAddress"
        type="email"
        label="Email address"
        autocomplete="email"
        :maxlength="EMAIL_MAX_LENGTH"
        :error="errors.emailAddress"
        required
      />
      <FormField
        id="signup-password"
        v-model="form.password"
        type="password"
        label="Password"
        autocomplete="new-password"
        :hint="PASSWORD_RULE"
        :error="errors.password"
        required
      />
      <FormField
        id="signup-confirm-password"
        v-model="form.confirmPassword"
        type="password"
        label="Confirm password"
        autocomplete="new-password"
        :error="errors.confirmPassword"
        required
      />

      <AppButton type="submit" size="lg" block :loading="submitting">
        {{ submitting ? 'Creating account…' : 'Create account' }}
      </AppButton>
    </form>

    <template #footer>
      Already have an account?
      <router-link :to="{ name: 'Login', query: redirectQuery }" class="rounded font-medium text-blue-3 hover:text-blue-2">
        Sign in
      </router-link>
    </template>
  </AuthLayout>
</template>

<script setup lang="ts">
import { computed, nextTick, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { registerAccount } from '@/api/account'
import AppAlert from '@/components/AppAlert.vue'
import AppButton from '@/components/AppButton.vue'
import AuthLayout from '@/components/AuthLayout.vue'
import FormField from '@/components/FormField.vue'
import {
  DISPLAY_NAME_MAX_LENGTH,
  EMAIL_MAX_LENGTH,
  PASSWORD_RULE,
  RegistrationErrors,
  registrationErrorFromApi,
  RegistrationForm,
  USERNAME_MAX_LENGTH,
  validateRegistration
} from '@/domain/registration'
import { homeRouteFor, resolveAccess, safeRedirectTarget } from '@/router/access'
import { useAuthStore } from '@/store/auth'

const authStore = useAuthStore()
const route = useRoute()
const router = useRouter()

const form = reactive<RegistrationForm>({
  username: '',
  displayName: '',
  emailAddress: '',
  password: '',
  confirmPassword: ''
})
const errors = ref<RegistrationErrors>({})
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

async function focusFirstError (): Promise<void> {
  await nextTick()
  const invalid = document.querySelector<HTMLElement>('[aria-invalid="true"]')
  invalid?.focus()
}

async function handleSubmit (): Promise<void> {
  if (submitting.value) {
    return
  }

  errors.value = validateRegistration(form)
  if (Object.keys(errors.value).length) {
    await focusFirstError()
    return
  }

  submitting.value = true
  const username = form.username.trim()
  const displayName = form.displayName.trim()

  try {
    await registerAccount({
      username,
      password: form.password,
      emailAddress: form.emailAddress.trim(),
      ...(displayName ? { displayName } : {})
    })
  } catch (error) {
    errors.value = registrationErrorFromApi(error)
    submitting.value = false
    await focusFirstError()
    return
  }

  try {
    await authStore.login({ username, password: form.password })
    await router.replace(landingPath())
  } catch {
    // The account exists; let the user sign in themselves.
    await router.replace({ name: 'Login', query: { registered: '1', username, ...redirectQuery.value } })
  } finally {
    submitting.value = false
  }
}
</script>
