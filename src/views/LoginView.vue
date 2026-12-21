<template>
  <AuthLayout :title="$t('login.title')">
    <div class="space-y-4">
      <AppAlert v-if="notice === 'expired'" tone="info">{{ $t('login.sessionExpired') }}</AppAlert>
      <AppAlert v-else-if="notice === 'password-changed'" tone="success">{{ $t('login.passwordChanged') }}</AppAlert>
      <AppAlert v-else-if="notice === 'mfa-enabled'" tone="success">{{ $t('login.mfaEnabled') }}</AppAlert>
      <AppAlert v-else-if="notice === 'registered'" tone="success">{{ $t('login.registered') }}</AppAlert>
      <AppAlert v-if="loginFailed" tone="error">{{ $t('login.errorMessage') }}</AppAlert>
    </div>

    <form
      v-if="step === 'credentials'"
      class="space-y-5"
      :class="notice || loginFailed ? 'mt-5' : ''"
      @submit.prevent="handleLogin"
    >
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

    <form
      v-else
      class="space-y-5"
      :class="notice || loginFailed ? 'mt-5' : ''"
      aria-labelledby="mfa-heading"
      @submit.prevent="handleMfa"
    >
      <div>
        <h2 id="mfa-heading" class="text-base font-semibold text-gray-1">{{ $t('login.mfa.heading') }}</h2>
        <p class="mt-1 text-sm text-gray-2">{{ $t('login.mfa.intro', { username: username.trim() }) }}</p>
      </div>

      <AppAlert v-if="mfaFormError" tone="error">{{ translate(mfaFormError) }}</AppAlert>

      <div>
        <label for="mfa-code" class="block text-sm font-medium text-gray-2">{{ $t('login.mfa.codeLabel') }}</label>
        <input
          id="mfa-code"
          ref="codeInput"
          v-model="mfaCode"
          type="text"
          name="mfa_code"
          inputmode="text"
          autocomplete="one-time-code"
          autocapitalize="off"
          spellcheck="false"
          maxlength="64"
          required
          :placeholder="$t('login.mfa.codePrompt')"
          :aria-invalid="mfaError ? 'true' : undefined"
          :aria-describedby="mfaError ? 'mfa-code-hint mfa-code-error' : 'mfa-code-hint'"
          class="mt-2 w-full rounded-md border bg-black-3 px-3 py-2 text-gray-1 placeholder:text-gray-2/70"
          :class="mfaError ? 'border-red-1' : 'border-black-4'"
        >
        <p id="mfa-code-hint" class="mt-1 text-xs text-gray-2">{{ $t('login.mfa.recoveryHint') }}</p>
        <p v-if="mfaError" id="mfa-code-error" class="mt-1 text-sm text-red-1">{{ translate(mfaError) }}</p>
      </div>

      <AppButton type="submit" size="lg" block :loading="submitting">
        {{ $t('login.mfa.verifyBtn') }}
      </AppButton>

      <AppButton variant="ghost" block :disabled="submitting" @click="backToCredentials">
        {{ $t('login.mfa.backBtn') }}
      </AppButton>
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
import { computed, nextTick, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import AppAlert from '@/components/AppAlert.vue'
import AppButton from '@/components/AppButton.vue'
import AuthLayout from '@/components/AuthLayout.vue'
import FormField from '@/components/FormField.vue'
import { mfaStepFailure } from '@/domain/signIn'
import { Message, msg, translate } from '@/i18n/message'
import { homeRouteFor, resolveAccess, safeRedirectTarget } from '@/router/access'
import { isMfaChallengeError, useAuthStore } from '@/store/auth'

const authStore = useAuthStore()
const route = useRoute()
const router = useRouter()

const username = ref(typeof route.query.username === 'string' ? route.query.username : '')
// Kept only in component memory, for resending with the code in step 2.
const password = ref('')
const mfaCode = ref('')
/** `credentials` asks for username and password; `mfa` for the second factor. */
const step = ref<'credentials' | 'mfa'>('credentials')
const codeInput = ref<HTMLInputElement | null>(null)
// Shown with $t at render, so it follows a language switch.
const loginFailed = ref(false)
const mfaError = ref<Message | null>(null)
/** A failure on the code step that is not about the code: rate limit, network, server. */
const mfaFormError = ref<Message | null>(null)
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

  if (route.query.reason === 'mfa-enabled') {
    return 'mfa-enabled'
  }

  return route.query.registered ? 'registered' : ''
})

async function showMfaStep (): Promise<void> {
  step.value = 'mfa'
  await nextTick()
  codeInput.value?.focus()
}

async function backToCredentials (): Promise<void> {
  password.value = ''
  mfaCode.value = ''
  mfaError.value = null
  mfaFormError.value = null
  loginFailed.value = false
  step.value = 'credentials'
  await nextTick()
  document.getElementById('password')?.focus()
}

/** Signs in, moving to the code step when the account asks for one. */
async function signIn (code?: string): Promise<void> {
  submitting.value = true
  loginFailed.value = false
  mfaError.value = null
  mfaFormError.value = null

  try {
    await authStore.login({ username: username.value.trim(), password: password.value, mfaCode: code })
    await router.replace(landingPath())
  } catch (error) {
    if (isMfaChallengeError(error)) {
      // A code was sent, so either reason means it was not accepted.
      if (code) {
        mfaError.value = msg('login.mfa.invalidCode')
        mfaCode.value = ''
      }

      await showMfaStep()
    } else if (step.value === 'mfa') {
      const failure = mfaStepFailure(error)
      if (failure.restart) {
        // Wrong password or a locked account: start again from the
        // credentials step, where the alert is shown.
        await backToCredentials()
        loginFailed.value = true
      } else {
        // A passing problem: keep the typed code so the user can retry.
        mfaFormError.value = failure.message
      }
    } else {
      loginFailed.value = true
    }
  } finally {
    submitting.value = false
  }
}

async function handleLogin (): Promise<void> {
  if (submitting.value || !username.value.trim() || !password.value) {
    return
  }

  await signIn()
}

async function handleMfa (): Promise<void> {
  // Apps often show `123 456`; the store drops the spaces as well.
  const code = mfaCode.value.replace(/\s+/g, '')
  if (submitting.value || !code) {
    return
  }

  await signIn(code)
}
</script>
