<template>
  <div class="space-y-6">
    <PageHeader
      :eyebrow="$t('account.eyebrow')"
      :title="$t('account.title')"
      :description="$t('account.description')"
    />

    <LoadingState v-if="isLoading" :label="$t('account.loading')" />

    <AppAlert v-else-if="loadError" tone="error" :title="$t('account.loadFailedTitle')">
      {{ loadError }}
      <template #actions>
        <AppButton variant="secondary" size="sm" @click="loadAccount">{{ $t('common.tryAgain') }}</AppButton>
      </template>
    </AppAlert>

    <div v-else-if="account" class="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <AppCard>
        <h2 class="text-lg font-semibold text-gray-1">{{ $t('account.profile') }}</h2>

        <dl class="mt-4 grid gap-4 text-sm sm:grid-cols-3">
          <div class="min-w-0">
            <dt class="text-gray-2">{{ $t('account.username') }}</dt>
            <dd class="mt-1 break-all font-medium text-gray-1">{{ account.username }}</dd>
            <dd class="mt-0.5 text-xs text-gray-2">{{ $t('account.usernameHint') }}</dd>
          </div>
          <div>
            <dt class="text-gray-2">{{ $t('account.roles') }}</dt>
            <dd class="mt-1">
              <ul class="flex flex-wrap gap-1.5" :aria-label="$t('account.yourRoles')">
                <li
                  v-for="role in account.roles"
                  :key="role"
                  class="rounded-full bg-blue-2/10 px-2.5 py-0.5 text-xs font-medium text-blue-3"
                >
                  {{ roleLabel(role) }}
                </li>
                <li v-if="!account.roles.length" class="rounded-full bg-black-3 px-2.5 py-0.5 text-xs font-medium text-gray-2">
                  {{ $t('account.noRoles') }}
                </li>
              </ul>
            </dd>
          </div>
          <div v-if="memberSince">
            <dt class="text-gray-2">{{ $t('account.memberSince') }}</dt>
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
              :label="$t('account.penName')"
              autocomplete="nickname"
              :hint="$t('account.penNameHint', { max: DISPLAY_NAME_MAX_LENGTH })"
              :error="profileErrors.displayName"
              optional
            />
            <div class="grid gap-5 sm:grid-cols-2">
              <FormField
                id="account-first-name"
                v-model="profile.firstName"
                :label="$t('account.firstName')"
                autocomplete="given-name"
                :error="profileErrors.firstName"
                optional
              />
              <FormField
                id="account-last-name"
                v-model="profile.lastName"
                :label="$t('account.lastName')"
                autocomplete="family-name"
                :error="profileErrors.lastName"
                optional
              />
            </div>
            <FormField
              id="account-email"
              v-model="profile.emailAddress"
              type="email"
              :label="$t('account.emailAddress')"
              autocomplete="email"
              :maxlength="EMAIL_MAX_LENGTH"
              :error="profileErrors.emailAddress"
              required
            />

            <div class="flex flex-wrap items-center gap-3">
              <AppButton type="submit" :loading="savingProfile" :disabled="!hasProfileChanges">
                {{ savingProfile ? $t('common.saving') : $t('account.saveProfile') }}
              </AppButton>
              <AppButton v-if="hasProfileChanges && !savingProfile" variant="ghost" @click="resetProfile">{{ $t('common.discardChanges') }}</AppButton>
            </div>
          </fieldset>
        </form>
      </AppCard>

      <AppCard>
        <h2 class="text-lg font-semibold text-gray-1">{{ $t('account.password') }}</h2>
        <p class="mt-1 text-sm text-gray-2">
          {{ $t('account.passwordDescription') }}
        </p>

        <form ref="passwordFormElement" class="mt-5" novalidate @submit.prevent="savePassword">
          <fieldset class="min-w-0 space-y-5" :disabled="savingPassword" :aria-busy="savingPassword ? 'true' : undefined">
            <AppAlert v-if="passwordErrors.form" tone="error">{{ passwordErrors.form }}</AppAlert>

            <FormField
              id="account-current-password"
              v-model="password.currentPassword"
              type="password"
              :label="$t('account.currentPassword')"
              autocomplete="current-password"
              :error="passwordErrors.currentPassword"
              required
            />
            <FormField
              id="account-new-password"
              v-model="password.newPassword"
              type="password"
              :label="$t('account.newPassword')"
              autocomplete="new-password"
              :hint="passwordRule()"
              :error="passwordErrors.newPassword"
              required
            />
            <FormField
              id="account-confirm-password"
              v-model="password.confirmPassword"
              type="password"
              :label="$t('account.confirmNewPassword')"
              autocomplete="new-password"
              :error="passwordErrors.confirmPassword"
              required
            />

            <AppButton type="submit" :loading="savingPassword">
              {{ savingPassword ? $t('account.changingPassword') : $t('account.changePassword') }}
            </AppButton>
          </fieldset>
        </form>
      </AppCard>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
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
  passwordRule,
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
const { t } = useI18n()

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

// Formatted in the current language; recomputed when it changes.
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
    loadError.value = t('account.errors.loadFailed')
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

  let notice = t('account.profileSaved')

  if ('displayName' in update) {
    // The header reads the pen name from the access token's `name` claim,
    // which the service sets when it issues a token.
    try {
      await authStore.refreshToken()
    } catch {
      notice = t('account.profileSavedRefreshLater')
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
