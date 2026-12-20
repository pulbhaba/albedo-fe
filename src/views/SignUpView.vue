<template>
  <AuthLayout :title="$t('signUp.title')" :description="$t('signUp.description')">
    <AppAlert v-if="errors.form" tone="error" class="mb-5">{{ translate(errors.form) }}</AppAlert>

    <form class="space-y-5" novalidate @submit.prevent="handleSubmit">
      <FormField
        id="signup-username"
        v-model="form.username"
        :label="$t('signUp.username')"
        autocomplete="username"
        :hint="$t('signUp.usernameHint', { min: USERNAME_MIN_LENGTH, max: USERNAME_MAX_LENGTH })"
        :maxlength="USERNAME_MAX_LENGTH"
        :error="translate(errors.username)"
        required
      />
      <FormField
        id="signup-display-name"
        v-model="form.displayName"
        :label="$t('signUp.displayName')"
        autocomplete="nickname"
        :hint="$t('signUp.displayNameHint', { max: DISPLAY_NAME_MAX_LENGTH })"
        :maxlength="DISPLAY_NAME_MAX_LENGTH"
        :error="translate(errors.displayName)"
        optional
      />
      <FormField
        id="signup-email"
        v-model="form.emailAddress"
        type="email"
        :label="$t('signUp.emailAddress')"
        autocomplete="email"
        :maxlength="EMAIL_MAX_LENGTH"
        :error="translate(errors.emailAddress)"
        required
      />
      <FormField
        id="signup-password"
        v-model="form.password"
        type="password"
        :label="$t('signUp.password')"
        autocomplete="new-password"
        :hint="translate(passwordRule())"
        :error="translate(errors.password)"
        required
      />
      <FormField
        id="signup-confirm-password"
        v-model="form.confirmPassword"
        type="password"
        :label="$t('signUp.confirmPassword')"
        autocomplete="new-password"
        :error="translate(errors.confirmPassword)"
        required
      />

      <AppButton type="submit" size="lg" block :loading="submitting">
        {{ submitting ? $t('signUp.submitting') : $t('signUp.submit') }}
      </AppButton>
    </form>

    <template #footer>
      {{ $t('signUp.haveAccount') }}
      <router-link :to="{ name: 'Login', query: redirectQuery }" class="rounded font-medium text-blue-3 hover:text-blue-2">
        {{ $t('signUp.signInLink') }}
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
  passwordRule,
  RegistrationErrors,
  registrationErrorFromApi,
  RegistrationForm,
  USERNAME_MAX_LENGTH,
  USERNAME_MIN_LENGTH,
  validateRegistration
} from '@/domain/registration'
import { translate } from '@/i18n/message'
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
