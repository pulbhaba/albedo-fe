<template>
  <div class="space-y-6">
    <router-link :to="{ name: 'AdminUsers' }" class="inline-flex text-sm font-medium text-blue-3 hover:underline">
      ← All users
    </router-link>

    <LoadingState v-if="isLoading" label="Loading account…" />

    <EmptyState
      v-else-if="notFound"
      title="Account not found"
      :description="`No account is named ${username}.`"
    >
      <AppButton :to="{ name: 'AdminUsers' }" variant="secondary">Back to users</AppButton>
    </EmptyState>

    <AppAlert v-else-if="loadError" tone="error" title="Could not load this account">
      {{ loadError }}
      <template #actions>
        <AppButton variant="secondary" size="sm" @click="loadUser">Try again</AppButton>
      </template>
    </AppAlert>

    <template v-else-if="user">
      <PageHeader eyebrow="Admin · User" :title="user.username" :description="userDisplayName(user)" />

      <UserBadges :user="user" />

      <AppAlert v-if="isSelf" tone="warning" title="This is your account">
        Removing your administrator role or disabling your account locks you out of administration
        once your session refreshes. The last enabled administrator cannot do either.
      </AppAlert>

      <AppAlert tone="info">
        Changes apply when this person next signs in or their session refreshes. Until then, their
        current session keeps its old roles and access.
      </AppAlert>

      <div class="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <AppCard>
          <h2 class="text-lg font-semibold text-gray-1">Roles</h2>
          <p class="mt-1 text-sm text-gray-2">Each role is separate; none includes another.</p>

          <ul class="mt-4 divide-y divide-black-4">
            <li v-for="option in ROLE_OPTIONS" :key="option.role" class="py-4 first:pt-0 last:pb-0">
              <div class="flex items-start justify-between gap-4">
                <div class="min-w-0">
                  <p :id="`role-${option.role}-label`" class="font-medium text-gray-1">
                    {{ option.label }}
                    <span class="ml-1 text-xs font-normal text-gray-2">{{ option.role }}</span>
                  </p>
                  <p :id="`role-${option.role}-description`" class="mt-1 text-sm text-gray-2">{{ option.grants }}</p>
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

              <AppAlert v-if="confirming === option.role" tone="warning" class="mt-3" title="Remove administrator access?">
                {{ user.username }} will no longer be able to manage accounts or writer requests after their session refreshes.
                <template #actions>
                  <AppButton id="confirm-change" variant="danger" size="sm" @click="confirmPending">Remove administrator</AppButton>
                  <AppButton variant="ghost" size="sm" @click="cancelConfirmation">Cancel</AppButton>
                </template>
              </AppAlert>

              <AppAlert v-if="errors[option.role]" tone="error" class="mt-3">{{ errors[option.role] }}</AppAlert>
            </li>
          </ul>
        </AppCard>

        <div class="space-y-6">
          <AppCard>
            <div class="flex items-start justify-between gap-4">
              <div>
                <h2 id="account-enabled-label" class="text-lg font-semibold text-gray-1">Account enabled</h2>
                <p id="account-enabled-description" class="mt-1 text-sm text-gray-2">
                  A disabled account cannot sign in or refresh its session.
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

            <AppAlert v-if="confirming === 'enabled'" tone="warning" class="mt-4" title="Disable this account?">
              {{ user.username }} will not be able to sign in. Their current session ends when it next refreshes.
              <template #actions>
                <AppButton id="confirm-change" variant="danger" size="sm" @click="confirmPending">Disable account</AppButton>
                <AppButton variant="ghost" size="sm" @click="cancelConfirmation">Cancel</AppButton>
              </template>
            </AppAlert>

            <AppAlert v-if="errors.enabled" tone="error" class="mt-4">{{ errors.enabled }}</AppAlert>

            <p v-if="user.locked" class="mt-4 text-sm text-amber-1">
              Sign-in is temporarily locked after repeated failed attempts.
            </p>
          </AppCard>

          <AppCard>
            <h2 class="text-lg font-semibold text-gray-1">Details</h2>
            <dl class="mt-3 space-y-3 text-sm">
              <div>
                <dt class="text-gray-2">Email</dt>
                <dd class="break-all text-gray-1">{{ user.emailAddress || '—' }}</dd>
              </div>
              <div v-if="user.firstName || user.lastName">
                <dt class="text-gray-2">Name</dt>
                <dd class="text-gray-1">{{ [user.firstName, user.lastName].filter(Boolean).join(' ') }}</dd>
              </div>
              <div>
                <dt class="text-gray-2">Created</dt>
                <dd class="text-gray-1">{{ formatTime(user.createdTime) }}</dd>
              </div>
              <div>
                <dt class="text-gray-2">Last updated</dt>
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
import { msg, translate } from '@/i18n/message'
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
  revokeAdminUserRole,
  setAdminUserEnabled
} from '@/api/adminUsers'
import { getApiErrorMessage } from '@/api/roleRequests'
import { ROLE_OPTIONS, userDisplayName } from '@/domain/adminUsers'
import { useAuthStore } from '@/store/auth'
import UserBadges from './UserBadges.vue'

type Control = AdminRole | 'enabled'

const route = useRoute()
const authStore = useAuthStore()

const username = computed(() => String(route.params.username || ''))
const user = ref<AdminUser | null>(null)
const isLoading = ref(false)
const loadError = ref('')
const notFound = ref(false)
const busy = ref<Control | null>(null)
const confirming = ref<Control | null>(null)
const errors = reactive<Partial<Record<Control, string>>>({})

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
  clearErrors()

  try {
    user.value = await getAdminUser(username.value)
  } catch (error) {
    user.value = null

    if (errorStatus(error) === 404) {
      notFound.value = true
    } else {
      loadError.value = translate(getApiErrorMessage(error, 'The account is unavailable right now.'))
    }
  } finally {
    isLoading.value = false
  }
}

/** A 409 is the last-administrator guard. */
function changeErrorMessage (error: unknown): string {
  if (errorStatus(error) === 409) {
    return translate(msg('adminErrors.lastAdmin'))
  }

  return errorStatus(error) === 404
    ? 'This account no longer exists.'
    : translate(getApiErrorMessage(error, 'The change could not be saved.'))
}

function switchId (control: Control): string {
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

/** Sends one change and shows the server's version of the account. */
async function apply (control: Control, change: () => Promise<AdminUser>): Promise<void> {
  busy.value = control
  confirming.value = null
  delete errors[control]
  // After a confirmation closes, focus returns to the switch it came from.
  focusElement(switchId(control))

  try {
    user.value = await change()
  } catch (error) {
    errors[control] = changeErrorMessage(error)
  } finally {
    busy.value = null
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
  if (confirming.value === 'enabled') {
    changeEnabled(false)
  } else if (confirming.value) {
    changeRole(confirming.value, false)
  }
}

function formatTime (value?: string | null): string {
  if (!value) {
    return '—'
  }

  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}

watch(username, () => {
  if (route.name === 'AdminUser') {
    loadUser()
  }
}, { immediate: true })
</script>
