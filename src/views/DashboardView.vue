<template>
  <div class="space-y-6">
    <PageHeader
      :eyebrow="$t('becomeWriter.eyebrow')"
      :title="$t('becomeWriter.title')"
      :description="$t('becomeWriter.description')"
    />

    <div ref="region" tabindex="-1" class="space-y-6 focus:outline-none">
      <AppCard v-if="canManageManuscripts" class="space-y-4">
        <AppAlert tone="success" :title="$t('becomeWriter.alreadyWriterTitle')">
          {{ $t('becomeWriter.alreadyWriter') }}
        </AppAlert>
        <AppButton :to="{ name: 'Writing' }">{{ $t('becomeWriter.goToMyNovels') }}</AppButton>
      </AppCard>

      <LoadingState v-else-if="loading" :label="$t('becomeWriter.checking')" />

      <AppAlert v-else-if="statusError" tone="error" :title="$t('becomeWriter.statusFailedTitle')">
        {{ $t('becomeWriter.statusFailed') }}
        <template #actions>
          <AppButton variant="secondary" size="sm" @click="retryStatus">{{ $t('common.tryAgain') }}</AppButton>
        </template>
      </AppAlert>

      <AppCard v-else class="max-w-2xl space-y-4">
        <h2 class="text-xl font-semibold text-gray-1">{{ $t('becomeWriter.requestTitle') }}</h2>
        <i18n-t keypath="becomeWriter.onceApproved" tag="p" class="text-sm leading-6 text-gray-2">
          <template #myNovels>
            <strong class="text-gray-1">{{ $t('nav.myNovels') }}</strong>
          </template>
        </i18n-t>

        <AppAlert v-if="latestStatus === 'PENDING'" tone="info" :title="$t('becomeWriter.pendingTitle')">
          {{ $t('becomeWriter.pending') }}
        </AppAlert>
        <AppAlert v-else-if="latestStatus === 'APPROVED'" tone="success" :title="$t('becomeWriter.approvedTitle')">
          {{ $t('becomeWriter.approved') }}
        </AppAlert>
        <AppAlert v-else-if="latestStatus === 'REJECTED'" tone="warning" :title="$t('becomeWriter.declinedTitle')">
          {{ $t('becomeWriter.declined') }}
        </AppAlert>

        <AppAlert v-if="roleRequestMessage" :tone="roleRequestError ? 'error' : 'success'">
          {{ translate(roleRequestMessage) }}
        </AppAlert>

        <AppButton v-if="latestStatus === 'APPROVED'" :loading="refreshingAccess" @click="refreshAccess">
          {{ refreshingAccess ? $t('becomeWriter.refreshing') : $t('becomeWriter.refresh') }}
        </AppButton>
        <AppButton
          v-else-if="latestStatus !== 'PENDING'"
          :loading="roleRequestSubmitting"
          @click="requestEditorRole"
        >
          {{ roleRequestSubmitting ? $t('becomeWriter.sending') : $t('becomeWriter.request') }}
        </AppButton>
      </AppCard>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { storeToRefs } from 'pinia'
import { useRouter } from 'vue-router'

import {
  createEditorRoleRequest,
  duplicateRoleRequestMessage,
  getApiErrorMessage,
  listMyRoleRequests,
  ROLE_REQUEST_STATUS,
  RoleRequest
} from '@/api/roleRequests'
import AppAlert from '@/components/AppAlert.vue'
import { Message, msg, translate } from '@/i18n/message'
import AppButton from '@/components/AppButton.vue'
import AppCard from '@/components/AppCard.vue'
import LoadingState from '@/components/LoadingState.vue'
import PageHeader from '@/components/PageHeader.vue'
import { useAuthStore } from '@/store/auth'

const authStore = useAuthStore()
const router = useRouter()
const { canManageManuscripts } = storeToRefs(authStore)

const roleRequests = ref<RoleRequest[]>([])
const loading = ref(false)
const roleRequestSubmitting = ref(false)
const roleRequestMessage = ref<Message | null>(null)
const roleRequestError = ref(false)

const refreshingAccess = ref(false)
const statusError = ref(false)
const region = ref<HTMLElement | null>(null)

// The service lists requests newest first; only the latest one describes the
// user's current state.
const latestStatus = computed(() => roleRequests.value[0]?.status ?? null)

async function loadRoleRequestStatus (): Promise<void> {
  if (canManageManuscripts.value) {
    return
  }

  loading.value = true
  statusError.value = false

  try {
    roleRequests.value = await listMyRoleRequests()
  } catch {
    roleRequests.value = []
    statusError.value = true
  } finally {
    loading.value = false
  }
}

/** Keeps focus on the request area while the status loads again. */
function retryStatus (): void {
  region.value?.focus()
  loadRoleRequestStatus()
}

async function requestEditorRole (): Promise<void> {
  if (latestStatus.value === ROLE_REQUEST_STATUS.PENDING || roleRequestSubmitting.value) {
    return
  }

  roleRequestSubmitting.value = true
  roleRequestMessage.value = null
  roleRequestError.value = false

  try {
    const request = await createEditorRoleRequest('Requested writer access from the Become a writer page.')
    roleRequests.value = [request, ...roleRequests.value]
    roleRequestMessage.value = msg('becomeWriter.sent')
  } catch (error) {
    const duplicate = duplicateRoleRequestMessage(error)
    roleRequestError.value = true
    roleRequestMessage.value = duplicate || getApiErrorMessage(error, 'becomeWriter.requestFailed')

    // The page was out of date: show the request or role the service has.
    if (duplicate) {
      roleRequestSubmitting.value = false
      await loadRoleRequestStatus()
    }
  } finally {
    roleRequestSubmitting.value = false
  }
}

/** A token refresh loads the account's current roles, including an approved writer role. */
async function refreshAccess (): Promise<void> {
  if (refreshingAccess.value) {
    return
  }

  refreshingAccess.value = true
  roleRequestMessage.value = null
  roleRequestError.value = false

  try {
    await authStore.refreshToken()
    if (canManageManuscripts.value) {
      await router.push({ name: 'Writing' })
      return
    }

    roleRequestError.value = true
    roleRequestMessage.value = msg('becomeWriter.notActive')
  } catch {
    roleRequestError.value = true
    roleRequestMessage.value = msg('becomeWriter.refreshFailed')
  } finally {
    refreshingAccess.value = false
  }
}

onMounted(loadRoleRequestStatus)
</script>
