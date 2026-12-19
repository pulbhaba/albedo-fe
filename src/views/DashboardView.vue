<template>
  <div class="space-y-6">
    <section>
      <p class="text-sm font-medium uppercase tracking-wide text-blue-2">Workspace</p>
      <h1 class="mt-2 text-3xl font-semibold tracking-normal text-gray-1">Dashboard</h1>
    </section>

    <section class="grid gap-4 md:grid-cols-3">
      <router-link
        to="/books"
        class="rounded-lg border border-black-4 bg-black-2 p-5 shadow-sm transition hover:border-blue-2 hover:shadow"
      >
        <p class="text-sm font-medium text-gray-2">Library</p>
        <h2 class="mt-2 text-xl font-semibold text-gray-1">Read books</h2>
        <p class="mt-3 text-sm leading-6 text-gray-2">3 active titles</p>
      </router-link>

      <router-link
        to="/books"
        class="rounded-lg border border-black-4 bg-black-2 p-5 shadow-sm transition hover:border-blue-2 hover:shadow"
      >
        <p class="text-sm font-medium text-gray-2">Writing</p>
        <h2 class="mt-2 text-xl font-semibold text-gray-1">Draft novels</h2>
        <p class="mt-3 text-sm leading-6 text-gray-2">Available to every account</p>
      </router-link>

      <router-link
        v-if="canManageManuscripts"
        to="/writing/manuscripts"
        class="rounded-lg border border-black-4 bg-black-2 p-5 shadow-sm transition hover:border-blue-2 hover:shadow"
      >
        <p class="text-sm font-medium text-gray-2">Writing</p>
        <h2 class="mt-2 text-xl font-semibold text-gray-1">Manuscripts</h2>
        <p class="mt-3 text-sm leading-6 text-gray-2">Manage chapters and publish them from chapter cards</p>
      </router-link>

      <article
        v-else
        class="rounded-lg border border-black-4 bg-black-2 p-5 shadow-sm"
      >
        <p class="text-sm font-medium text-gray-2">Writing</p>
        <h2 class="mt-2 text-xl font-semibold text-gray-1">Manuscripts</h2>
        <p class="mt-3 text-sm leading-6 text-gray-2">
          Manuscript publishing is available to editors and administrators.
        </p>
        <button
          type="button"
          class="mt-4 rounded-md border border-black-4 px-3 py-2 text-sm font-medium text-gray-1 hover:bg-black-3 disabled:cursor-not-allowed disabled:opacity-60"
          :disabled="roleRequestSubmitting || Boolean(pendingRoleRequest)"
          @click="requestEditorRole"
        >
          {{ editorRequestButtonLabel }}
        </button>
        <p v-if="roleRequestMessage" class="mt-3 text-sm text-gray-2">{{ roleRequestMessage }}</p>
      </article>

      <router-link
        v-if="canApprovePromotions"
        to="/promotions"
        class="rounded-lg border border-black-4 bg-black-2 p-5 shadow-sm transition hover:border-blue-2 hover:shadow"
      >
        <p class="text-sm font-medium text-gray-2">Admin</p>
        <h2 class="mt-2 text-xl font-semibold text-gray-1">Promotion approvals</h2>
        <p class="mt-3 text-sm leading-6 text-gray-2">{{ promotionSummary }}</p>
      </router-link>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { storeToRefs } from 'pinia'
import {
  createEditorRoleRequest,
  getApiErrorMessage,
  listMyRoleRequests,
  listPromotionRequests,
  ROLE_REQUEST_STATUS,
  RoleRequest
} from '@/api/roleRequests'
import { useAuthStore } from '@/store/auth'

const authStore = useAuthStore()
const { canApprovePromotions, canManageManuscripts } = storeToRefs(authStore)

const pendingPromotionCount = ref(null)
const promotionSummaryError = ref('')
const roleRequests = ref<RoleRequest[]>([])
const roleRequestSubmitting = ref(false)
const roleRequestMessage = ref('')

const pendingRoleRequest = computed(() => {
  return roleRequests.value.find((request) => request.status === ROLE_REQUEST_STATUS.PENDING)
})
const editorRequestButtonLabel = computed(() => {
  if (roleRequestSubmitting.value) {
    return 'Sending request…'
  }

  return pendingRoleRequest.value ? 'Request pending' : 'Request editor access'
})

const promotionSummary = computed(() => {
  if (promotionSummaryError.value) {
    return promotionSummaryError.value
  }

  if (pendingPromotionCount.value === null) {
    return 'Checking pending requests'
  }

  if (pendingPromotionCount.value === 1) {
    return '1 pending request'
  }

  return `${pendingPromotionCount.value} pending requests`
})

async function loadPendingPromotionCount () {
  if (!canApprovePromotions.value) {
    return
  }

  promotionSummaryError.value = ''

  try {
    const requests = await listPromotionRequests(ROLE_REQUEST_STATUS.PENDING)
    pendingPromotionCount.value = requests.length
  } catch (error) {
    promotionSummaryError.value = getApiErrorMessage(error, 'Could not load requests')
  }
}

async function loadRoleRequestStatus (): Promise<void> {
  if (canManageManuscripts.value) {
    return
  }

  try {
    roleRequests.value = await listMyRoleRequests()
  } catch {
    roleRequestMessage.value = 'Could not check your editor access request.'
  }
}

async function requestEditorRole (): Promise<void> {
  if (pendingRoleRequest.value || roleRequestSubmitting.value) {
    return
  }

  roleRequestSubmitting.value = true
  roleRequestMessage.value = ''

  try {
    const request = await createEditorRoleRequest(
      'Requested manuscript editing access from the dashboard.'
    )
    roleRequests.value = [request, ...roleRequests.value]
    roleRequestMessage.value = 'Editor access request sent for administrator approval.'
  } catch (error) {
    roleRequestMessage.value = getApiErrorMessage(error, 'Could not request editor access.')
  } finally {
    roleRequestSubmitting.value = false
  }
}

onMounted(() => {
  loadPendingPromotionCount()
  loadRoleRequestStatus()
})
</script>
