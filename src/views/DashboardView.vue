<template>
  <div class="space-y-6">
    <PageHeader
      eyebrow="Writing"
      title="Become a writer"
      description="Writers create novels and publish them chapter by chapter. An administrator reviews each request."
    />

    <div ref="region" tabindex="-1" class="space-y-6 focus:outline-none">
      <AppCard v-if="canManageManuscripts" class="space-y-4">
        <AppAlert tone="success" title="You are already a writer">
          Your novels and chapters are in the writing area.
        </AppAlert>
        <AppButton :to="{ name: 'Writing' }">Go to my novels</AppButton>
      </AppCard>

      <LoadingState v-else-if="loading" label="Checking your request…" />

      <AppAlert v-else-if="statusError" tone="error" title="Could not check your writer request">
        The status of your request could not be loaded, so a new request cannot be sent yet. Try again in a moment.
        <template #actions>
          <AppButton variant="secondary" size="sm" @click="retryStatus">Try again</AppButton>
        </template>
      </AppAlert>

      <AppCard v-else class="max-w-2xl space-y-4">
        <h2 class="text-xl font-semibold text-gray-1">Request writer access</h2>
        <p class="text-sm leading-6 text-gray-2">
          Once approved, sign in again and <strong class="text-gray-1">My novels</strong> appears in the menu.
        </p>

        <AppAlert v-if="latestStatus === 'PENDING'" tone="info" title="Request pending">
          An administrator will review your request.
        </AppAlert>
        <AppAlert v-else-if="latestStatus === 'APPROVED'" tone="success" title="Your request was approved">
          Refresh your access, or sign out and sign in again, to start writing.
        </AppAlert>
        <AppAlert v-else-if="latestStatus === 'REJECTED'" tone="warning" title="Your last request was declined">
          You can send a new request.
        </AppAlert>

        <AppAlert v-if="roleRequestMessage" :tone="roleRequestError ? 'error' : 'success'">
          {{ roleRequestMessage }}
        </AppAlert>

        <AppButton v-if="latestStatus === 'APPROVED'" :loading="refreshingAccess" @click="refreshAccess">
          {{ refreshingAccess ? 'Refreshing access…' : 'Refresh access' }}
        </AppButton>
        <AppButton
          v-else-if="latestStatus !== 'PENDING'"
          :loading="roleRequestSubmitting"
          @click="requestEditorRole"
        >
          {{ roleRequestSubmitting ? 'Sending request…' : 'Request writer access' }}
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
  getApiErrorMessage,
  listMyRoleRequests,
  ROLE_REQUEST_STATUS,
  RoleRequest
} from '@/api/roleRequests'
import AppAlert from '@/components/AppAlert.vue'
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
const roleRequestMessage = ref('')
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
  roleRequestMessage.value = ''
  roleRequestError.value = false

  try {
    const request = await createEditorRoleRequest('Requested writer access from the Become a writer page.')
    roleRequests.value = [request, ...roleRequests.value]
    roleRequestMessage.value = 'Request sent. An administrator will review it.'
  } catch (error) {
    roleRequestError.value = true
    roleRequestMessage.value = getApiErrorMessage(error, 'Could not request writer access.')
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
  roleRequestMessage.value = ''
  roleRequestError.value = false

  try {
    await authStore.refreshToken()
    if (canManageManuscripts.value) {
      await router.push({ name: 'Writing' })
      return
    }

    roleRequestError.value = true
    roleRequestMessage.value = 'Writer access is not active yet. Sign out and sign in again.'
  } catch {
    roleRequestError.value = true
    roleRequestMessage.value = 'Could not refresh your access. Sign out and sign in again.'
  } finally {
    refreshingAccess.value = false
  }
}

onMounted(loadRoleRequestStatus)
</script>
