<template>
  <AppDialog id="recovery-codes" :open="store.pending" :title="$t('account.mfa.codesTitle')" @close="keepOpen">
    <AppAlert v-if="store.afterEnable" tone="success">{{ $t('account.mfa.codesEnabledNotice') }}</AppAlert>
    <AppAlert tone="warning">{{ $t('account.mfa.codesWarning') }}</AppAlert>

    <ol
      class="grid grid-cols-2 gap-2 rounded-md bg-black-3 p-4 font-mono text-sm text-gray-1"
      :aria-label="$t('account.mfa.codesListLabel')"
    >
      <li v-for="recoveryCode in store.codes" :key="recoveryCode" class="select-all">{{ recoveryCode }}</li>
    </ol>

    <div class="flex flex-wrap items-center gap-3">
      <AppButton variant="secondary" size="sm" @click="copyCodes">{{ $t('account.mfa.copyCodes') }}</AppButton>
      <AppButton variant="secondary" size="sm" @click="downloadCodes">{{ $t('account.mfa.downloadCodes') }}</AppButton>
    </div>

    <p class="text-sm text-gray-2" role="status">{{ translate(copyNotice) }}</p>

    <template #actions>
      <AppButton :loading="busy" @click="finish">{{ $t('account.mfa.codesSaved') }}</AppButton>
    </template>
  </AppDialog>
</template>

<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue'
import { useRouter } from 'vue-router'

import AppAlert from '@/components/AppAlert.vue'
import AppButton from '@/components/AppButton.vue'
import AppDialog from '@/components/AppDialog.vue'
import { recoveryCodesText } from '@/domain/mfa'
import { Message, msg, translate } from '@/i18n/message'
import { useAuthStore } from '@/store/auth'
import { useRecoveryCodesStore } from '@/store/recoveryCodes'

/**
 * Shows recovery codes from the codes store over any page, so they survive a
 * route change or an ended session until the user says they saved them.
 */
const store = useRecoveryCodesStore()
const authStore = useAuthStore()
const router = useRouter()

const busy = ref(false)
const copyNotice = ref<Message | null>(null)

// The codes are shown once: Escape and the backdrop do not close the dialog.
function keepOpen (): void {}

function codesText (): string {
  return recoveryCodesText(store.codes, translate(msg('account.mfa.codesFileHeading', { username: store.username })))
}

async function copyCodes (): Promise<void> {
  try {
    await navigator.clipboard.writeText(codesText())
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
  link.hidden = true
  // Some browsers only start a download from a link in the document.
  document.body.appendChild(link)
  link.click()
  link.remove()
  // Revoking at once can cancel the download before it starts.
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

async function finish (): Promise<void> {
  const { afterEnable, username } = store
  copyNotice.value = null

  if (!afterEnable) {
    store.clear()
    return
  }

  // Turning two-step sign-in on revoked every refresh token, so this session
  // cannot be renewed. End it now; the next sign-in asks for a code.
  busy.value = true
  try {
    store.clear()
    if (authStore.isAuthenticated) {
      await authStore.logout()
    }
    await router.replace({ name: 'Login', query: { reason: 'mfa-enabled', username } })
  } finally {
    busy.value = false
  }
}

// Warn before closing or reloading the tab while unsaved codes are shown.
function warnBeforeUnload (event: BeforeUnloadEvent): void {
  event.preventDefault()
  event.returnValue = ''
}

watch(() => store.pending, (pending) => {
  if (pending) {
    window.addEventListener('beforeunload', warnBeforeUnload)
  } else {
    window.removeEventListener('beforeunload', warnBeforeUnload)
    copyNotice.value = null
  }
}, { immediate: true })

onBeforeUnmount(() => window.removeEventListener('beforeunload', warnBeforeUnload))
</script>
