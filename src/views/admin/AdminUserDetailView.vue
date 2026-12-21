<template>
  <div class="space-y-6">
    <router-link :to="{ name: 'AdminUsers' }" class="inline-flex text-sm font-medium text-blue-3 hover:underline">
      ← {{ $t('adminUsers.allUsers') }}
    </router-link>

    <LoadingState v-if="isLoading" :label="$t('adminUser.loading')" />

    <EmptyState
      v-else-if="notFound"
      :title="$t('adminUser.notFoundTitle')"
      :description="$t('adminUser.notFound', { username })"
    >
      <AppButton :to="{ name: 'AdminUsers' }" variant="secondary">{{ $t('adminUser.backToUsers') }}</AppButton>
    </EmptyState>

    <AppAlert v-else-if="loadError" tone="error" :title="$t('adminUser.loadFailedTitle')">
      {{ translate(loadError) }}
      <template #actions>
        <AppButton variant="secondary" size="sm" @click="loadUser">{{ $t('common.tryAgain') }}</AppButton>
      </template>
    </AppAlert>

    <template v-else-if="user">
      <PageHeader :eyebrow="$t('adminUser.eyebrow')" :title="user.username" :description="userDisplayName(user)" />

      <UserBadges :user="user" />

      <AppAlert v-if="isSelf" tone="warning" :title="$t('adminUser.selfTitle')">
        {{ $t('adminUser.self') }}
      </AppAlert>

      <AppAlert tone="info">
        {{ $t('adminUser.changesApply') }}
      </AppAlert>

      <div class="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <AppCard>
          <h2 class="text-lg font-semibold text-gray-1">{{ $t('account.roles') }}</h2>
          <p class="mt-1 text-sm text-gray-2">{{ $t('adminUser.rolesHint') }}</p>

          <ul class="mt-4 divide-y divide-black-4">
            <li v-for="option in ROLE_OPTIONS" :key="option.role" class="py-4 first:pt-0 last:pb-0">
              <div class="flex items-start justify-between gap-4">
                <div class="min-w-0">
                  <p :id="`role-${option.role}-label`" class="font-medium text-gray-1">
                    {{ $t(option.labelKey) }}
                    <span class="ml-1 text-xs font-normal text-gray-2">{{ option.role }}</span>
                  </p>
                  <p :id="`role-${option.role}-description`" class="mt-1 text-sm text-gray-2">{{ $t(option.grantsKey) }}</p>
                </div>
                <AppSwitch
                  :id="`role-${option.role}`"
                  :model-value="hasRole(option.role)"
                  :labelledby="`role-${option.role}-label`"
                  :describedby="`role-${option.role}-description`"
                  :loading="busy === option.role"
                  :disabled="Boolean(busy) || Boolean(confirming)"
                  @toggle="(value) => requestRoleChange(option.role, value)"
                />
              </div>

              <AppAlert v-if="confirming === option.role" tone="warning" class="mt-3" :title="$t('adminUser.removeAdminTitle')">
                {{ $t('adminUser.removeAdmin', { username: user.username }) }}
                <template #actions>
                  <AppButton id="confirm-change" variant="danger" size="sm" @click="confirmPending">{{ $t('adminUser.removeAdminConfirm') }}</AppButton>
                  <AppButton variant="ghost" size="sm" @click="cancelConfirmation">{{ $t('common.cancel') }}</AppButton>
                </template>
              </AppAlert>

              <AppAlert v-if="errors[option.role]" tone="error" class="mt-3">{{ translate(errors[option.role]) }}</AppAlert>
            </li>
          </ul>
        </AppCard>

        <div class="space-y-6">
          <AppCard>
            <div class="flex items-start justify-between gap-4">
              <div>
                <h2 id="account-enabled-label" class="text-lg font-semibold text-gray-1">{{ $t('adminUser.enabled') }}</h2>
                <p id="account-enabled-description" class="mt-1 text-sm text-gray-2">
                  {{ $t('adminUser.enabledHint') }}
                </p>
              </div>
              <AppSwitch
                id="account-enabled"
                :model-value="user.enabled"
                labelledby="account-enabled-label"
                describedby="account-enabled-description"
                :loading="busy === 'enabled'"
                :disabled="Boolean(busy) || Boolean(confirming)"
                @toggle="requestEnabledChange"
              />
            </div>

            <AppAlert v-if="confirming === 'enabled'" tone="warning" class="mt-4" :title="$t('adminUser.disableTitle')">
              {{ $t('adminUser.disable', { username: user.username }) }}
              <template #actions>
                <AppButton id="confirm-change" variant="danger" size="sm" @click="confirmPending">{{ $t('adminUser.disableConfirm') }}</AppButton>
                <AppButton variant="ghost" size="sm" @click="cancelConfirmation">{{ $t('common.cancel') }}</AppButton>
              </template>
            </AppAlert>

            <AppAlert v-if="errors.enabled" tone="error" class="mt-4">{{ translate(errors.enabled) }}</AppAlert>

            <p v-if="user.locked" class="mt-4 text-sm text-amber-1">
              {{ $t('adminUser.locked') }}
            </p>
          </AppCard>

          <AppCard>
            <h2 class="text-lg font-semibold text-gray-1">{{ $t('adminUser.mfa.title') }}</h2>
            <p class="mt-1 text-sm text-gray-2">{{ $t('adminUser.mfa.hint') }}</p>

            <dl class="mt-3 flex gap-2 text-sm">
              <dt class="text-gray-2">{{ $t('adminUser.mfa.status') }}</dt>
              <dd id="mfa-status" class="font-medium text-gray-1">
                {{ user.mfaEnabled ? $t('adminUser.mfa.on') : $t('adminUser.mfa.off') }}
              </dd>
            </dl>

            <AppButton
              v-if="canResetMfa(user, isSelf)"
              id="mfa-reset"
              variant="secondary"
              size="sm"
              class="mt-4"
              :loading="busy === 'mfa'"
              :disabled="Boolean(busy) || Boolean(confirming)"
              @click="openConfirmation('mfa')"
            >
              {{ $t('adminUser.mfa.reset') }}
            </AppButton>

            <p v-else-if="user.mfaEnabled && isSelf" class="mt-4 text-sm text-gray-2">
              {{ $t('adminUser.mfa.self') }}
              <router-link :to="{ name: 'Account' }" class="font-medium text-blue-3 hover:underline">{{ $t('adminUser.mfa.openAccount') }}</router-link>
            </p>

            <AppAlert v-if="confirming === 'mfa'" tone="warning" class="mt-4" :title="$t('adminUser.mfa.resetTitle')">
              {{ $t('adminUser.mfa.resetBody', { username: user.username }) }}
              <template #actions>
                <AppButton id="confirm-change" variant="danger" size="sm" @click="confirmPending">{{ $t('adminUser.mfa.resetConfirm') }}</AppButton>
                <AppButton variant="ghost" size="sm" @click="cancelConfirmation">{{ $t('common.cancel') }}</AppButton>
              </template>
            </AppAlert>

            <AppAlert v-if="mfaNotice" id="mfa-notice" tone="success" class="mt-4" tabindex="-1">{{ translate(mfaNotice) }}</AppAlert>
            <AppAlert v-if="errors.mfa" tone="error" class="mt-4">{{ translate(errors.mfa) }}</AppAlert>
          </AppCard>

          <AppCard>
            <h2 class="text-lg font-semibold text-gray-1">{{ $t('adminUser.details') }}</h2>
            <dl class="mt-3 space-y-3 text-sm">
              <div>
                <dt class="text-gray-2">{{ $t('adminUsers.columns.email') }}</dt>
                <dd class="break-all text-gray-1">{{ user.emailAddress || '—' }}</dd>
              </div>
              <div v-if="user.firstName || user.lastName">
                <dt class="text-gray-2">{{ $t('adminUser.name') }}</dt>
                <dd class="text-gray-1">{{ [user.firstName, user.lastName].filter(Boolean).join(' ') }}</dd>
              </div>
              <div>
                <dt class="text-gray-2">{{ $t('adminUser.created') }}</dt>
                <dd class="text-gray-1">{{ formatTime(user.createdTime) }}</dd>
              </div>
              <div>
                <dt class="text-gray-2">{{ $t('adminUser.lastUpdated') }}</dt>
                <dd class="text-gray-1">{{ formatTime(user.lastUpdatedTime) }}</dd>
              </div>
            </dl>
          </AppCard>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { formatDate } from '@/i18n/format'
import { msg, Text, translate } from '@/i18n/message'
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { useRoute } from 'vue-router'

import AppAlert from '@/components/AppAlert.vue'
import AppButton from '@/components/AppButton.vue'
import AppCard from '@/components/AppCard.vue'
import AppSwitch from '@/components/AppSwitch.vue'
import EmptyState from '@/components/EmptyState.vue'
import LoadingState from '@/components/LoadingState.vue'
import PageHeader from '@/components/PageHeader.vue'
import {
  AdminRole,
  AdminUser,
  errorStatus,
  getAdminUser,
  grantAdminUserRole,
  resetAdminUserMfa,
  revokeAdminUserRole,
  setAdminUserEnabled
} from '@/api/adminUsers'
import { getApiErrorMessage } from '@/api/roleRequests'
import { canResetMfa, mfaResetErrorKey, ROLE_OPTIONS, userDisplayName } from '@/domain/adminUsers'
import { parseServiceTime } from '@/domain/serviceTime'
import { useAuthStore } from '@/store/auth'
import UserBadges from './UserBadges.vue'

type Control = AdminRole | 'enabled' | 'mfa'

const route = useRoute()
const authStore = useAuthStore()

const username = computed(() => String(route.params.username || ''))
const user = ref<AdminUser | null>(null)
const isLoading = ref(false)
const loadError = ref<Text>('')
const notFound = ref(false)
const busy = ref<Control | null>(null)
const confirming = ref<Control | null>(null)
const errors = reactive<Partial<Record<Control, Text>>>({})
const mfaNotice = ref<Text>('')

const isSelf = computed(() => Boolean(user.value && authStore.username === user.value.username))

function hasRole (role: AdminRole): boolean {
  return Boolean(user.value?.roles.includes(role))
}

function clearErrors (): void {
  (Object.keys(errors) as Control[]).forEach((key) => delete errors[key])
}

async function loadUser (): Promise<void> {
  isLoading.value = true
  loadError.value = ''
  notFound.value = false
  confirming.value = null
  mfaNotice.value = ''
  clearErrors()

  try {
    user.value = await getAdminUser(username.value)
  } catch (error) {
    user.value = null

    if (errorStatus(error) === 404) {
      notFound.value = true
    } else {
      loadError.value = getApiErrorMessage(error, 'adminUser.errors.load')
    }
  } finally {
    isLoading.value = false
  }
}

/** A 409 is the last-administrator guard. */
function changeErrorMessage (error: unknown): Text {
  if (errorStatus(error) === 409) {
    return msg('adminErrors.lastAdmin')
  }

  return errorStatus(error) === 404
    ? msg('adminUser.errors.gone')
    : getApiErrorMessage(error, 'admin.errors.save')
}

function switchId (control: Control): string {
  if (control === 'mfa') {
    return 'mfa-reset'
  }

  return control === 'enabled' ? 'account-enabled' : `role-${control}`
}

/** Moves keyboard focus once the DOM reflects the latest state. */
async function focusElement (id: string): Promise<void> {
  await nextTick()
  document.getElementById(id)?.focus()
}

function openConfirmation (control: Control): void {
  delete errors[control]
  confirming.value = control
  focusElement('confirm-change')
}

function cancelConfirmation (): void {
  const control = confirming.value
  confirming.value = null

  if (control) {
    focusElement(switchId(control))
  }
}

/**
 * Sends one change and shows the server's version of the account. Resolves
 * `true` when the change was saved.
 */
async function apply (
  control: Control,
  change: () => Promise<AdminUser>,
  errorMessage: (error: unknown) => Text | Promise<Text> = changeErrorMessage
): Promise<boolean> {
  busy.value = control
  confirming.value = null
  delete errors[control]
  // After a confirmation closes, focus returns to the control it came from.
  focusElement(switchId(control))

  try {
    user.value = await change()
    return true
  } catch (error) {
    // Awaited so the controls stay locked until any follow-up request ends.
    errors[control] = await errorMessage(error)
    return false
  } finally {
    busy.value = null
  }
}

/**
 * The message for a failed reset. When the service finds nothing to reset,
 * the page was out of date, so the account is loaded again before the
 * controls unlock.
 */
async function mfaResetErrorMessage (error: unknown): Promise<Text> {
  const key = mfaResetErrorKey(errorStatus(error), isSelf.value)

  if (key === 'adminUser.mfa.errors.nothingToReset') {
    await refreshUser()
  }

  return key ? msg(key) : getApiErrorMessage(error, 'admin.errors.save')
}

/** Shows the server's current state after a reset found nothing to reset. */
async function refreshUser (): Promise<void> {
  try {
    user.value = await getAdminUser(username.value)
  } catch {
    // The error shown for the reset is enough; a later reload fixes the state.
  }
}

async function resetMfa (): Promise<void> {
  const name = user.value?.username ?? username.value
  mfaNotice.value = ''

  const saved = await apply('mfa', () => resetAdminUserMfa(username.value), mfaResetErrorMessage)

  if (saved) {
    mfaNotice.value = msg('adminUser.mfa.resetDone', { username: name })
    // The reset button is gone now; move focus to the confirmation.
    focusElement('mfa-notice')
  }
}

function changeRole (role: AdminRole, grant: boolean): Promise<void> {
  return apply(role, () => grant ? grantAdminUserRole(username.value, role) : revokeAdminUserRole(username.value, role))
}

function changeEnabled (enabled: boolean): Promise<void> {
  return apply('enabled', () => setAdminUserEnabled(username.value, enabled))
}

function requestRoleChange (role: AdminRole, grant: boolean): void {
  if (role === 'ROLE_ADMIN' && !grant) {
    openConfirmation(role)
    return
  }

  changeRole(role, grant)
}

function requestEnabledChange (enabled: boolean): void {
  if (!enabled) {
    openConfirmation('enabled')
    return
  }

  changeEnabled(true)
}

function confirmPending (): void {
  if (confirming.value === 'mfa') {
    resetMfa()
  } else if (confirming.value === 'enabled') {
    changeEnabled(false)
  } else if (confirming.value) {
    changeRole(confirming.value, false)
  }
}

function formatTime (value?: string | null): string {
  if (!value) {
    return '—'
  }

  const date = parseServiceTime(value)
  return date
    ? formatDate(date, { dateStyle: 'medium', timeStyle: 'short' })
    : value
}

watch(username, () => {
  if (route.name === 'AdminUser') {
    loadUser()
  }
}, { immediate: true })
</script>
