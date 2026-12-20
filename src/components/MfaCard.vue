<template>
  <AppCard>
    <h2 class="text-lg font-semibold text-gray-1">{{ $t('account.mfa.title') }}</h2>
    <p class="mt-1 text-sm text-gray-2">{{ $t('account.mfa.description') }}</p>

    <div v-if="isLoading" class="mt-5 flex justify-center py-4">
      <AppSpinner :label="$t('account.mfa.loading')" show-label />
    </div>

    <AppAlert v-else-if="loadError" class="mt-5" tone="error">
      {{ translate(loadError) }}
      <template #actions>
        <AppButton variant="secondary" size="sm" @click="loadStatus">{{ $t('common.tryAgain') }}</AppButton>
      </template>
    </AppAlert>

    <div v-else-if="status" class="mt-5 space-y-5">
      <!-- Status, with the actions MFA allows in its current state. -->
      <template v-if="step === 'status'">
        <AppAlert v-if="notice" tone="success">{{ translate(notice) }}</AppAlert>
        <AppAlert v-if="statusError" tone="error">{{ translate(statusError) }}</AppAlert>

        <dl class="grid gap-4 text-sm sm:grid-cols-3">
          <div>
            <dt class="text-gray-2">{{ $t('account.mfa.status') }}</dt>
            <dd class="mt-1">
              <span
                class="rounded-full px-2.5 py-0.5 text-xs font-medium"
                :class="status.enabled ? 'bg-green-1/10 text-green-1' : 'bg-black-3 text-gray-2'"
              >
                {{ status.enabled ? $t('account.mfa.on') : $t('account.mfa.off') }}
              </span>
            </dd>
          </div>
          <div v-if="status.enabled && enabledSince">
            <dt class="text-gray-2">{{ $t('account.mfa.enabledSince') }}</dt>
            <dd class="mt-1 text-gray-1">{{ enabledSince }}</dd>
          </div>
          <div v-if="status.enabled">
            <dt class="text-gray-2">{{ $t('account.mfa.recoveryCodesRemaining') }}</dt>
            <dd class="mt-1 text-gray-1">{{ formatNumber(status.recoveryCodesRemaining) }}</dd>
          </div>
        </dl>

        <AppAlert v-if="status.enabled && isLowOnRecoveryCodes(status.recoveryCodesRemaining)" tone="warning">
          {{ $t('account.mfa.recoveryCodesLow', { count: formatNumber(status.recoveryCodesRemaining) }) }}
        </AppAlert>

        <div class="flex flex-wrap gap-3">
          <AppButton v-if="!status.enabled" @click="openStep('setupPassword')">{{ $t('account.mfa.turnOn') }}</AppButton>
          <template v-else>
            <AppButton variant="secondary" @click="openStep('regenerate')">{{ $t('account.mfa.newRecoveryCodes') }}</AppButton>
            <AppButton variant="danger" @click="openStep('disable')">{{ $t('account.mfa.turnOff') }}</AppButton>
          </template>
        </div>
      </template>

      <!-- Turning on, 1 of 2: the current password. -->
      <form v-else-if="step === 'setupPassword'" ref="formElement" novalidate @submit.prevent="startSetup">
        <fieldset class="min-w-0 space-y-5" :disabled="busy" :aria-busy="busy ? 'true' : undefined">
          <p class="text-sm text-gray-2">{{ $t('account.mfa.setupPasswordIntro') }}</p>
          <AppAlert v-if="errors.form" tone="error">{{ translate(errors.form) }}</AppAlert>

          <FormField
            id="mfa-setup-password"
            v-model="currentPassword"
            type="password"
            :label="$t('account.currentPassword')"
            autocomplete="current-password"
            :error="translate(errors.currentPassword)"
            required
          />

          <div class="flex flex-wrap gap-3">
            <AppButton type="submit" :loading="busy">{{ busy ? $t('account.mfa.checking') : $t('account.mfa.continue') }}</AppButton>
            <AppButton variant="ghost" :disabled="busy" @click="backToStatus()">{{ $t('common.cancel') }}</AppButton>
          </div>
        </fieldset>
      </form>

      <!-- Turning on, 2 of 2: add the secret to an app and confirm a code. -->
      <form v-else-if="step === 'setupScan' && setup" ref="formElement" novalidate @submit.prevent="confirmSetup">
        <fieldset class="min-w-0 space-y-5" :disabled="busy" :aria-busy="busy ? 'true' : undefined">
          <p class="text-sm text-gray-2">{{ $t('account.mfa.scanIntro') }}</p>
          <AppAlert v-if="errors.form" tone="error">{{ translate(errors.form) }}</AppAlert>

          <div class="flex justify-center">
            <img
              v-if="qrDataUrl"
              :src="qrDataUrl"
              :alt="$t('account.mfa.qrAlt')"
              class="h-48 w-48 rounded-md bg-white p-2"
              width="192"
              height="192"
            >
            <AppAlert v-else-if="qrFailed" tone="warning">{{ $t('account.mfa.qrFailed') }}</AppAlert>
          </div>

          <div>
            <p id="mfa-secret-label" class="text-sm font-medium text-gray-2">{{ $t('account.mfa.secretLabel') }}</p>
            <div class="mt-2 flex flex-wrap items-center gap-3">
              <code
                class="select-all break-all rounded-md bg-black-3 px-3 py-2 font-mono text-base tracking-wider text-gray-1"
                aria-labelledby="mfa-secret-label"
              >{{ formatSecret(setup.secret) }}</code>
              <AppButton variant="secondary" size="sm" @click="copy(setup.secret)">{{ $t('account.mfa.copy') }}</AppButton>
            </div>
          </div>

          <FormField
            id="mfa-setup-code"
            v-model="code"
            :label="$t('account.mfa.code')"
            :hint="$t('account.mfa.codeHint')"
            autocomplete="one-time-code"
            :maxlength="7"
            :error="translate(errors.code)"
            required
          />

          <div class="flex flex-wrap gap-3">
            <AppButton type="submit" :loading="busy">{{ busy ? $t('account.mfa.enabling') : $t('account.mfa.enable') }}</AppButton>
            <AppButton variant="ghost" :disabled="busy" @click="backToStatus()">{{ $t('common.cancel') }}</AppButton>
          </div>
        </fieldset>
      </form>

      <!-- New recovery codes or turning off: password and a code. -->
      <form v-else-if="step === 'regenerate' || step === 'disable'" ref="formElement" novalidate @submit.prevent="submitConfirmation">
        <fieldset class="min-w-0 space-y-5" :disabled="busy" :aria-busy="busy ? 'true' : undefined">
          <p class="text-sm text-gray-2">
            {{ step === 'regenerate' ? $t('account.mfa.regenerateIntro') : $t('account.mfa.disableIntro') }}
          </p>
          <AppAlert v-if="errors.form" tone="error">{{ translate(errors.form) }}</AppAlert>

          <FormField
            id="mfa-confirm-password"
            v-model="currentPassword"
            type="password"
            :label="$t('account.currentPassword')"
            autocomplete="current-password"
            :error="translate(errors.currentPassword)"
            required
          />
          <FormField
            id="mfa-confirm-code"
            v-model="code"
            :label="step === 'regenerate' ? $t('account.mfa.code') : $t('account.mfa.codeOrRecovery')"
            :hint="step === 'regenerate' ? $t('account.mfa.codeHint') : $t('account.mfa.codeOrRecoveryHint')"
            autocomplete="one-time-code"
            :maxlength="step === 'regenerate' ? 7 : 13"
            :error="translate(errors.code)"
            required
          />

          <div class="flex flex-wrap gap-3">
            <AppButton v-if="step === 'regenerate'" type="submit" :loading="busy">
              {{ busy ? $t('account.mfa.regenerating') : $t('account.mfa.regenerate') }}
            </AppButton>
            <AppButton v-else type="submit" variant="danger" :loading="busy">
              {{ busy ? $t('account.mfa.disabling') : $t('account.mfa.disable') }}
            </AppButton>
            <AppButton variant="ghost" :disabled="busy" @click="backToStatus()">{{ $t('common.cancel') }}</AppButton>
          </div>
        </fieldset>
      </form>

      <!-- Recovery codes, shown once. -->
      <div v-else-if="step === 'codes'" class="space-y-5">
        <h3 class="text-base font-semibold text-gray-1">{{ $t('account.mfa.codesTitle') }}</h3>
        <AppAlert v-if="codesAfterEnable" tone="success">{{ $t('account.mfa.codesEnabledNotice') }}</AppAlert>
        <AppAlert tone="warning">{{ $t('account.mfa.codesWarning') }}</AppAlert>

        <ol
          class="grid grid-cols-2 gap-2 rounded-md bg-black-3 p-4 font-mono text-sm text-gray-1"
          :aria-label="$t('account.mfa.codesListLabel')"
        >
          <li v-for="recoveryCode in recoveryCodes" :key="recoveryCode" class="select-all">{{ recoveryCode }}</li>
        </ol>

        <div class="flex flex-wrap items-center gap-3">
          <AppButton variant="secondary" size="sm" @click="copy(codesText())">{{ $t('account.mfa.copyCodes') }}</AppButton>
          <AppButton variant="secondary" size="sm" @click="downloadCodes">{{ $t('account.mfa.downloadCodes') }}</AppButton>
        </div>

        <AppButton :loading="busy" @click="finishCodes">{{ $t('account.mfa.codesSaved') }}</AppButton>
      </div>

      <p class="text-sm text-gray-2" role="status">{{ translate(copyNotice) }}</p>
    </div>
  </AppCard>
</template>

<script setup lang="ts">
import QRCode from 'qrcode'
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'

import { disableMfa, enableMfa, getMyMfaStatus, MfaSetup, MfaStatus, regenerateRecoveryCodes, startMfaSetup } from '@/api/account'
import AppAlert from '@/components/AppAlert.vue'
import AppButton from '@/components/AppButton.vue'
import AppCard from '@/components/AppCard.vue'
import AppSpinner from '@/components/AppSpinner.vue'
import FormField from '@/components/FormField.vue'
import { formatMemberSince } from '@/domain/account'
import {
  formatSecret,
  isLowOnRecoveryCodes,
  isMfaConflict,
  MfaCodeKind,
  MfaErrors,
  mfaErrorFromApi,
  normalizeCode,
  recoveryCodesText,
  validateMfaCode,
  validateMfaConfirmation,
  validateMfaPassword
} from '@/domain/mfa'
import { formatNumber } from '@/i18n/format'
import { Message, msg, translate } from '@/i18n/message'
import { useAuthStore } from '@/store/auth'

type Step = 'status' | 'setupPassword' | 'setupScan' | 'regenerate' | 'disable' | 'codes'

const authStore = useAuthStore()
const router = useRouter()

const status = ref<MfaStatus | null>(null)
const isLoading = ref(true)
const loadError = ref<Message | null>(null)
const statusError = ref<Message | null>(null)
const notice = ref<Message | null>(null)
const copyNotice = ref<Message | null>(null)

const step = ref<Step>('status')
const busy = ref(false)
const errors = ref<MfaErrors>({})
const formElement = ref<HTMLFormElement | null>(null)

// Secrets live only in component state and are cleared when their step ends.
const currentPassword = ref('')
const code = ref('')
const setup = ref<MfaSetup | null>(null)
const qrDataUrl = ref('')
const qrFailed = ref(false)
const recoveryCodes = ref<string[]>([])
/** True when the codes follow turning MFA on, which ends with signing out. */
const codesAfterEnable = ref(false)

// The date part only, like "Member since", so it does not shift with time zones.
const enabledSince = computed(() => formatMemberSince(status.value?.enabledAt))

function clearSecrets (): void {
  currentPassword.value = ''
  code.value = ''
  setup.value = null
  qrDataUrl.value = ''
  qrFailed.value = false
  recoveryCodes.value = []
  copyNotice.value = null
}

async function loadStatus (): Promise<void> {
  isLoading.value = true
  loadError.value = null

  try {
    status.value = await getMyMfaStatus()
  } catch {
    loadError.value = msg('account.mfa.loadFailed')
  } finally {
    isLoading.value = false
  }
}

/** Reloads the status quietly after a change; a failure keeps the last known one. */
async function refreshStatus (): Promise<void> {
  try {
    status.value = await getMyMfaStatus()
  } catch {
    // The status shown may be stale; the next action reports any conflict.
  }
}

function backToStatus (message: Message | null = null): void {
  clearSecrets()
  codesAfterEnable.value = false
  errors.value = {}
  statusError.value = null
  notice.value = message
  step.value = 'status'
}

async function focusFirstField (): Promise<void> {
  await nextTick()
  const form = formElement.value
  ;(form?.querySelector<HTMLElement>('[aria-invalid="true"]') ?? form?.querySelector<HTMLElement>('input'))?.focus()
}

function openStep (next: Step): void {
  backToStatus()
  step.value = next
  focusFirstField().catch(() => undefined)
}

/** Shows a request error; a state conflict returns to the reloaded status instead. */
async function showError (error: unknown, codeKind?: MfaCodeKind): Promise<void> {
  const mapped = mfaErrorFromApi(error, codeKind)
  busy.value = false

  if (isMfaConflict(error)) {
    backToStatus()
    statusError.value = mapped.form ?? null
    await refreshStatus()
    return
  }

  errors.value = mapped
  await focusFirstField()
}

async function startSetup (): Promise<void> {
  if (busy.value) {
    return
  }

  errors.value = validateMfaPassword(currentPassword.value)
  if (Object.keys(errors.value).length) {
    await focusFirstField()
    return
  }

  busy.value = true

  try {
    setup.value = await startMfaSetup(currentPassword.value)
  } catch (error) {
    await showError(error)
    return
  }

  currentPassword.value = ''
  busy.value = false
  step.value = 'setupScan'

  try {
    qrDataUrl.value = await QRCode.toDataURL(setup.value.otpauthUri, { errorCorrectionLevel: 'M', margin: 1, width: 192 })
  } catch {
    qrFailed.value = true
  }

  await focusFirstField()
}

async function confirmSetup (): Promise<void> {
  if (busy.value) {
    return
  }

  const codeError = validateMfaCode(code.value, 'totp')
  errors.value = codeError ? { code: codeError } : {}
  if (codeError) {
    await focusFirstField()
    return
  }

  busy.value = true

  try {
    const result = await enableMfa(normalizeCode(code.value))
    clearSecrets()
    recoveryCodes.value = result.recoveryCodes
    codesAfterEnable.value = true
    step.value = 'codes'
  } catch (error) {
    await showError(error, 'totp')
    return
  }

  busy.value = false
}

async function submitConfirmation (): Promise<void> {
  if (busy.value) {
    return
  }

  const disabling = step.value === 'disable'
  const kind: MfaCodeKind = disabling ? 'totpOrRecovery' : 'totp'

  errors.value = validateMfaConfirmation(currentPassword.value, code.value, kind)
  if (Object.keys(errors.value).length) {
    await focusFirstField()
    return
  }

  const confirmation = { currentPassword: currentPassword.value, code: normalizeCode(code.value) }
  busy.value = true

  try {
    if (disabling) {
      await disableMfa(confirmation)
      backToStatus(msg('account.mfa.disabledNotice'))
    } else {
      const result = await regenerateRecoveryCodes(confirmation)
      clearSecrets()
      errors.value = {}
      recoveryCodes.value = result.recoveryCodes
      codesAfterEnable.value = false
      step.value = 'codes'
    }
  } catch (error) {
    await showError(error, kind)
    return
  }

  busy.value = false
  await refreshStatus()
}

function codesText (): string {
  return recoveryCodesText(recoveryCodes.value, translate(msg('account.mfa.codesFileHeading', { username: authStore.username || '' })))
}

async function copy (text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text)
    copyNotice.value = msg('account.mfa.copied')
  } catch {
    copyNotice.value = msg('account.mfa.copyFailed')
  }
}

function downloadCodes (): void {
  const url = URL.createObjectURL(new Blob([codesText()], { type: 'text/plain;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = 'recovery-codes.txt'
  link.click()
  URL.revokeObjectURL(url)
}

async function finishCodes (): Promise<void> {
  if (!codesAfterEnable.value) {
    backToStatus(msg('account.mfa.regeneratedNotice'))
    return
  }

  // Turning MFA on revoked every refresh token and login session, so this
  // session could not be renewed. End it now; the next sign-in asks for a code.
  busy.value = true
  const username = authStore.username || ''
  clearSecrets()
  await authStore.logout()
  await router.replace({ name: 'Login', query: { reason: 'mfa-enabled', username } })
}

onMounted(loadStatus)
onBeforeUnmount(clearSecrets)
</script>
