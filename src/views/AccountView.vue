<template>
  <div class="space-y-6">
    <PageHeader
      eyebrow="Account"
      title="Your account"
      description="Your profile and password. Every signed-in account has this page, whatever its roles."
    />

    <LoadingState v-if="isLoading" label="Loading your account…" />

    <AppAlert v-else-if="loadError" tone="error" title="Could not load your account">
      {{ loadError }}
      <template #actions>
        <AppButton variant="secondary" size="sm" @click="loadAccount">Try again</AppButton>
      </template>
    </AppAlert>

    <div v-else-if="account" class="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <AppCard>
        <h2 class="text-lg font-semibold text-gray-1">Profile</h2>

        <dl class="mt-4 grid gap-4 text-sm sm:grid-cols-3">
          <div class="min-w-0">
            <dt class="text-gray-2">Username</dt>
            <dd class="mt-1 break-all font-medium text-gray-1">{{ account.username }}</dd>
            <dd class="mt-0.5 text-xs text-gray-2">Used to sign in; cannot be changed.</dd>
          </div>
          <div>
            <dt class="text-gray-2">Roles</dt>
            <dd class="mt-1">
              <ul class="flex flex-wrap gap-1.5" aria-label="Your roles">
                <li
                  v-for="role in account.roles"
                  :key="role"
                  class="rounded-full bg-blue-2/10 px-2.5 py-0.5 text-xs font-medium text-blue-3"
                >
                  {{ roleLabel(role) }}
                </li>
                <li v-if="!account.roles.length" class="rounded-full bg-black-3 px-2.5 py-0.5 text-xs font-medium text-gray-2">
                  No roles
                </li>
              </ul>
            </dd>
          </div>
          <div v-if="memberSince">
            <dt class="text-gray-2">Member since</dt>
            <dd class="mt-1 text-gray-1">{{ memberSince }}</dd>
          </div>
        </dl>

        <form ref="profileFormElement" class="mt-6 border-t border-black-4 pt-6" novalidate @submit.prevent="saveProfile">
          <!-- Locked while saving: the saved account replaces the form values. -->
          <fieldset class="min-w-0 space-y-5" :disabled="savingProfile" :aria-busy="savingProfile ? 'true' : undefined">
            <AppAlert v-if="profileNotice" tone="success">{{ profileNotice }}</AppAlert>
            <AppAlert v-if="profileErrors.form" tone="error">{{ profileErrors.form }}</AppAlert>

            <FormField
              id="account-display-name"
              v-model="profile.displayName"
              label="Pen name"
              autocomplete="nickname"
              :hint="`Shown as the author name on your novels. Up to ${DISPLAY_NAME_MAX_LENGTH} characters; leave empty to use your username.`"
              :error="profileErrors.displayName"
              optional
            />
            <div class="grid gap-5 sm:grid-cols-2">
              <FormField
                id="account-first-name"
                v-model="profile.firstName"
                label="First name"
                autocomplete="given-name"
                :error="profileErrors.firstName"
                optional
              />
              <FormField
                id="account-last-name"
                v-model="profile.lastName"
                label="Last name"
                autocomplete="family-name"
                :error="profileErrors.lastName"
                optional
              />
            </div>
            <FormField
              id="account-email"
              v-model="profile.emailAddress"
              type="email"
              label="Email address"
              autocomplete="email"
              :maxlength="EMAIL_MAX_LENGTH"
              :error="profileErrors.emailAddress"
              required
            />

            <div class="flex flex-wrap items-center gap-3">
              <AppButton type="submit" :loading="savingProfile" :disabled="!hasProfileChanges">
                {{ savingProfile ? 'Saving…' : 'Save profile' }}
              </AppButton>
              <AppButton v-if="hasProfileChanges && !savingProfile" variant="ghost" @click="resetProfile">Discard changes</AppButton>
            </div>
          </fieldset>
        </form>
      </AppCard>

      <AppCard>
        <h2 class="text-lg font-semibold text-gray-1">Password</h2>
        <p class="mt-1 text-sm text-gray-2">
          Changing your password signs you out on every device, including this one. You then sign in again
          with the new password.
        </p>

        <form ref="passwordFormElement" class="mt-5" novalidate @submit.prevent="savePassword">
          <fieldset class="min-w-0 space-y-5" :disabled="savingPassword" :aria-busy="savingPassword ? 'true' : undefined">
            <AppAlert v-if="passwordErrors.form" tone="error">{{ passwordErrors.form }}</AppAlert>

            <FormField
              id="account-current-password"
              v-model="password.currentPassword"
              type="password"
              label="Current password"
              autocomplete="current-password"
              :error="passwordErrors.currentPassword"
              required
            />
            <FormField
              id="account-new-password"
              v-model="password.newPassword"
              type="password"
              label="New password"
              autocomplete="new-password"
              :hint="PASSWORD_RULE"
              :error="passwordErrors.newPassword"
              required
            />
            <FormField
              id="account-confirm-password"
              v-model="password.confirmPassword"
              type="password"
              label="Confirm new password"
              autocomplete="new-password"
              :error="passwordErrors.confirmPassword"
              required
            />

            <AppButton type="submit" :loading="savingPassword">
              {{ savingPassword ? 'Changing password…' : 'Change password' }}
            </AppButton>
          </fieldset>
        </form>
      </AppCard>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'

import { changeMyPassword, getMyAccount, MyAccount, updateMyAccount } from '@/api/account'
import AppAlert from '@/components/AppAlert.vue'
import AppButton from '@/components/AppButton.vue'
import AppCard from '@/components/AppCard.vue'
import FormField from '@/components/FormField.vue'
import LoadingState from '@/components/LoadingState.vue'
import PageHeader from '@/components/PageHeader.vue'
import {
  buildProfileUpdate,
  DISPLAY_NAME_MAX_LENGTH,
  EMAIL_MAX_LENGTH,
  formatMemberSince,
  PASSWORD_RULE,
  PasswordErrors,
  passwordErrorFromApi,
  PasswordForm,
  ProfileErrors,
  profileErrorFromApi,
  ProfileForm,
  profileFormFrom,
  validatePasswordChange,
  validateProfile
} from '@/domain/account'
import { roleLabel } from '@/domain/adminUsers'
import { useAuthStore } from '@/store/auth'

const authStore = useAuthStore()
const router = useRouter()

const account = ref<MyAccount | null>(null)
const isLoading = ref(true)
const loadError = ref('')

const profile = reactive<ProfileForm>({ displayName: '', firstName: '', lastName: '', emailAddress: '' })
const profileErrors = ref<ProfileErrors>({})
const profileNotice = ref('')
const savingProfile = ref(false)
const profileFormElement = ref<HTMLFormElement | null>(null)

const password = reactive<PasswordForm>({ currentPassword: '', newPassword: '', confirmPassword: '' })
const passwordErrors = ref<PasswordErrors>({})
const savingPassword = ref(false)
const passwordFormElement = ref<HTMLFormElement | null>(null)

const memberSince = computed(() => formatMemberSince(account.value?.createdTime))
const hasProfileChanges = computed(() => {
  return Boolean(account.value) && Object.keys(buildProfileUpdate(account.value as MyAccount, profile)).length > 0
})

function showAccount (value: MyAccount): void {
  account.value = value
  Object.assign(profile, profileFormFrom(value))
}

async function loadAccount (): Promise<void> {
  isLoading.value = true
  loadError.value = ''

  try {
    showAccount(await getMyAccount())
  } catch {
    loadError.value = 'The account service did not answer. Check your connection and try again.'
  } finally {
    isLoading.value = false
  }
}

function resetProfile (): void {
  if (account.value) {
    Object.assign(profile, profileFormFrom(account.value))
  }
  profileErrors.value = {}
}

async function focusFirstError (form: HTMLFormElement | null): Promise<void> {
  await nextTick()
  form?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
}

async function saveProfile (): Promise<void> {
  if (savingProfile.value || !account.value) {
    return
  }

  profileNotice.value = ''
  profileErrors.value = validateProfile(profile)
  if (Object.keys(profileErrors.value).length) {
    await focusFirstError(profileFormElement.value)
    return
  }

  const update = buildProfileUpdate(account.value, profile)
  if (!Object.keys(update).length) {
    return
  }

  savingProfile.value = true

  try {
    showAccount(await updateMyAccount(update))
  } catch (error) {
    profileErrors.value = profileErrorFromApi(error)
    savingProfile.value = false
    await focusFirstError(profileFormElement.value)
    return
  }

  let notice = 'Your profile is saved.'

  if ('displayName' in update) {
    // The header reads the pen name from the access token's `name` claim,
    // which the service sets when it issues a token.
    try {
      await authStore.refreshToken()
    } catch {
      notice = 'Your profile is saved. The header shows the new pen name after you next sign in.'
    }
  }

  profileNotice.value = notice
  savingProfile.value = false
}

async function savePassword (): Promise<void> {
  if (savingPassword.value) {
    return
  }

  passwordErrors.value = validatePasswordChange(password)
  if (Object.keys(passwordErrors.value).length) {
    await focusFirstError(passwordFormElement.value)
    return
  }

  savingPassword.value = true

  try {
    await changeMyPassword({ currentPassword: password.currentPassword, newPassword: password.newPassword })
  } catch (error) {
    passwordErrors.value = passwordErrorFromApi(error)
    savingPassword.value = false
    await focusFirstError(passwordFormElement.value)
    return
  }

  // The service revoked every refresh token of the account, so this session
  // could not be renewed. End it now rather than at the next refresh.
  const username = authStore.username || ''
  await authStore.logout()
  await router.replace({ name: 'Login', query: { reason: 'password-changed', username } })
}

onMounted(loadAccount)
</script>
