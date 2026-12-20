<template>
  <div class="space-y-6">
    <PageHeader
      eyebrow="Admin"
      title="Writer requests"
      description="Approve a request to give the reader writer access. Their other roles are kept, and the new role applies at their next sign-in or session refresh."
    >
      <template v-if="pendingLabel" #actions>
        <span class="rounded-md border border-blue-2/30 bg-blue-2/10 px-4 py-2 text-sm font-medium text-blue-3" aria-live="polite">
          {{ pendingLabel }}
        </span>
      </template>
    </PageHeader>

    <AppAlert v-if="actionError" tone="error">{{ actionError }}</AppAlert>

    <div ref="region" tabindex="-1" class="space-y-6 focus:outline-none">
      <LoadingState v-if="status === 'loading'" label="Loading writer requests…" />

      <AppAlert v-else-if="status === 'error'" tone="error" title="Could not load writer requests">
        {{ loadError }}
        <template #actions>
          <AppButton variant="secondary" size="sm" @click="retry">Try again</AppButton>
        </template>
      </AppAlert>

      <EmptyState
        v-else-if="status === 'empty'"
        icon="inbox"
        title="No writer requests yet"
        description="When a reader asks to become a writer, the request appears here for review."
      />

      <template v-else>
        <EmptyState
          v-if="!pendingRequests.length"
          compact
          icon="inbox"
          title="Nothing waiting for review"
          description="Every writer request has been answered. Earlier decisions are listed below."
        />
        <ul class="space-y-3" aria-label="Writer requests">
          <li v-for="request in orderedRequests" :key="request.id">
            <AppCard class="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
              <div class="min-w-0 space-y-2">
                <div class="flex flex-wrap items-center gap-2">
                  <p class="font-medium text-gray-1">{{ displayName(request) }}</p>
                  <span v-if="displayName(request) !== request.username" class="text-sm text-gray-2">{{ request.username }}</span>
                  <span class="rounded-full bg-blue-2/10 px-2.5 py-0.5 text-xs font-medium text-blue-3">
                    {{ request.requestedRole === 'ROLE_EDITOR' ? 'Writer' : request.requestedRole }}
                  </span>
                  <span class="rounded-full px-2.5 py-0.5 text-xs font-medium" :class="statusClass(request.status)">
                    {{ statusLabel(request.status) }}
                  </span>
                </div>
                <p class="max-w-2xl whitespace-pre-line break-words text-sm leading-6 text-gray-2">{{ request.evidence }}</p>
              </div>
              <div class="shrink-0">
                <div v-if="request.status === 'PENDING'" class="flex gap-2">
                  <AppButton
                    variant="secondary"
                    size="sm"
                    :disabled="resolvingRequestId === request.id"
                    @click="rejectRequest(request)"
                  >
                    Reject
                  </AppButton>
                  <AppButton
                    size="sm"
                    :loading="resolvingRequestId === request.id"
                    @click="approveRequest(request)"
                  >
                    Approve
                  </AppButton>
                </div>
                <p v-else class="text-sm text-gray-2">{{ resolvedLabel(request) }}</p>
              </div>
            </AppCard>
          </li>
        </ul>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { translate } from '@/i18n/message'
import { computed, onMounted, ref } from 'vue'
import AppAlert from '@/components/AppAlert.vue'
import AppButton from '@/components/AppButton.vue'
import AppCard from '@/components/AppCard.vue'
import EmptyState from '@/components/EmptyState.vue'
import LoadingState from '@/components/LoadingState.vue'
import PageHeader from '@/components/PageHeader.vue'
import {
  approvePromotionRequest,
  getApiErrorMessage,
  listPromotionRequests,
  rejectPromotionRequest,
  ROLE_REQUEST_STATUS,
  RoleRequest
} from '@/api/roleRequests'
import { listStatus, pendingFirst, pendingSummary } from '@/domain/listState'

const requests = ref<RoleRequest[] | null>(null)
const isLoading = ref(false)
const loadError = ref('')
const actionError = ref('')
const region = ref<HTMLElement | null>(null)
const resolvingRequestId = ref<string | number | null>(null)

const status = computed(() => listStatus({ loading: isLoading.value, error: loadError.value, items: requests.value }))
const pendingRequests = computed(() => {
  return (requests.value || []).filter((request) => request.status === ROLE_REQUEST_STATUS.PENDING)
})
const orderedRequests = computed(() => pendingFirst(requests.value || []))
const pendingLabel = computed(() => pendingSummary(status.value, pendingRequests.value.length))

async function loadRequests () {
  isLoading.value = true
  loadError.value = ''
  actionError.value = ''

  try {
    requests.value = await listPromotionRequests()
  } catch (error) {
    requests.value = null
    loadError.value = translate(getApiErrorMessage(error, 'Could not load writer requests.'))
  } finally {
    isLoading.value = false
  }
}

/** Keeps focus on the request list while it loads again. */
function retry (): void {
  region.value?.focus()
  loadRequests()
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
  actionError.value = ''

  try {
    const updatedRequest = await action(request.id, reason)
    replaceRequest(updatedRequest)
  } catch (error) {
    actionError.value = translate(getApiErrorMessage(error, 'Could not resolve this request.'))
  } finally {
    resolvingRequestId.value = null
  }
}

function replaceRequest (updatedRequest: RoleRequest): void {
  requests.value = (requests.value || []).map((request) =>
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
