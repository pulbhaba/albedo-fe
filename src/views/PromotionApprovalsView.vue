<template>
  <div class="space-y-6">
    <PageHeader
      eyebrow="Admin"
      title="Writer requests"
      description="Approve a request to give the reader writer access. Their other roles are kept."
    >
      <template #actions>
        <span class="rounded-md border border-blue-2/30 bg-blue-2/10 px-4 py-2 text-sm font-medium text-blue-3">
          {{ pendingRequests.length }} pending
        </span>
      </template>
    </PageHeader>

    <AppAlert v-if="errorMessage" tone="error">{{ errorMessage }}</AppAlert>

    <section class="overflow-x-auto rounded-lg border border-black-4 bg-black-2 shadow-sm">
      <table class="min-w-full divide-y divide-black-4">
        <thead class="bg-black-3">
          <tr>
            <th class="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-2">User</th>
            <th class="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-2">Role</th>
            <th class="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-2">Evidence</th>
            <th class="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-2">Status</th>
            <th class="px-5 py-3 text-right text-xs font-semibold uppercase tracking-wide text-gray-2">Actions</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-black-4 bg-black-2">
          <tr v-if="isLoading">
            <td colspan="5" class="px-5 py-8 text-center text-sm font-medium text-gray-2">
              Loading writer requests…
            </td>
          </tr>
          <tr v-else-if="requests.length === 0">
            <td colspan="5" class="px-5 py-8 text-center text-sm font-medium text-gray-2">
              No role update requests yet.
            </td>
          </tr>
          <tr v-for="request in requests" :key="request.id">
            <td class="px-5 py-4 align-top">
              <p class="font-medium text-gray-1">{{ displayName(request) }}</p>
              <p class="mt-1 text-sm text-gray-2">{{ request.username }}</p>
            </td>
            <td class="px-5 py-4 align-top">
              <span class="rounded-full bg-blue-2/10 px-3 py-1 text-xs font-medium text-blue-2">
                {{ request.requestedRole === 'ROLE_EDITOR' ? 'Writer' : request.requestedRole }}
              </span>
            </td>
            <td class="max-w-md px-5 py-4 align-top text-sm leading-6 text-gray-2">
              {{ request.evidence }}
            </td>
            <td class="px-5 py-4 align-top">
              <span class="rounded-full px-3 py-1 text-xs font-medium" :class="statusClass(request.status)">
                {{ statusLabel(request.status) }}
              </span>
            </td>
            <td class="px-5 py-4 text-right align-top">
              <div v-if="request.status === 'PENDING'" class="flex justify-end gap-2">
                <button
                  type="button"
                  class="rounded-md border border-black-4 px-3 py-2 text-sm font-medium text-gray-1 hover:bg-black-3 disabled:cursor-not-allowed disabled:opacity-60"
                  :disabled="resolvingRequestId === request.id"
                  @click="rejectRequest(request)"
                >
                  Reject
                </button>
                <button
                  type="button"
                  class="rounded-md bg-blue-2 px-3 py-2 text-sm font-medium text-white hover:bg-blue-1 disabled:cursor-not-allowed disabled:bg-blue-2/50"
                  :disabled="resolvingRequestId === request.id"
                  @click="approveRequest(request)"
                >
                  Approve
                </button>
              </div>
              <p v-else class="text-sm text-gray-2">{{ resolvedLabel(request) }}</p>
            </td>
          </tr>
        </tbody>
      </table>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import AppAlert from '@/components/AppAlert.vue'
import PageHeader from '@/components/PageHeader.vue'
import {
  approvePromotionRequest,
  getApiErrorMessage,
  listPromotionRequests,
  rejectPromotionRequest,
  ROLE_REQUEST_STATUS,
  RoleRequest
} from '@/api/roleRequests'

const requests = ref<RoleRequest[]>([])
const isLoading = ref(false)
const errorMessage = ref('')
const resolvingRequestId = ref<string | number | null>(null)

const pendingRequests = computed(() => {
  return requests.value.filter((request) => request.status === ROLE_REQUEST_STATUS.PENDING)
})

async function loadRequests () {
  isLoading.value = true
  errorMessage.value = ''

  try {
    requests.value = await listPromotionRequests()
  } catch (error) {
    errorMessage.value = getApiErrorMessage(error, 'Could not load writer requests.')
  } finally {
    isLoading.value = false
  }
}

async function approveRequest (request: RoleRequest): Promise<void> {
  await resolveRequest(request, approvePromotionRequest, 'Approved from promotion queue.')
}

async function rejectRequest (request: RoleRequest): Promise<void> {
  await resolveRequest(request, rejectPromotionRequest, 'Rejected from promotion queue.')
}

async function resolveRequest (
  request: RoleRequest,
  action: (requestId: string | number, reason: string) => Promise<RoleRequest>,
  reason: string
): Promise<void> {
  if (resolvingRequestId.value) {
    return
  }

  resolvingRequestId.value = request.id
  errorMessage.value = ''

  try {
    const updatedRequest = await action(request.id, reason)
    replaceRequest(updatedRequest)
  } catch (error) {
    errorMessage.value = getApiErrorMessage(error, 'Could not resolve this request.')
  } finally {
    resolvingRequestId.value = null
  }
}

function replaceRequest (updatedRequest: RoleRequest): void {
  requests.value = requests.value.map((request) =>
    request.id === updatedRequest.id ? updatedRequest : request
  )
}

function displayName (request: RoleRequest): string {
  return [request.firstName, request.lastName].filter(Boolean).join(' ') || request.username
}

function statusLabel (status: string): string {
  if (!status) {
    return ''
  }

  return status.charAt(0) + status.slice(1).toLowerCase()
}

function resolvedLabel (request: RoleRequest): string {
  if (!request.resolvedAt) {
    return ''
  }

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short'
  }).format(new Date(request.resolvedAt))
}

function statusClass (status: string): string {
  if (status === ROLE_REQUEST_STATUS.APPROVED) {
    return 'bg-blue-2/10 text-blue-2'
  }

  if (status === ROLE_REQUEST_STATUS.REJECTED) {
    return 'bg-red-1/10 text-red-1'
  }

  return 'bg-black-3 text-gray-2'
}

onMounted(loadRequests)
</script>
