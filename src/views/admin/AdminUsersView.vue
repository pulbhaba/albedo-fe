<template>
  <div class="space-y-6">
    <PageHeader
      :eyebrow="$t('nav.admin')"
      :title="$t('routes.adminUsers')"
      :description="$t('adminUsers.description')"
    />

    <form class="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto_auto]" role="search" @submit.prevent="applySearchNow">
      <div>
        <label for="user-search" class="sr-only">{{ $t('adminUsers.search') }}</label>
        <input
          id="user-search"
          v-model="searchText"
          type="search"
          autocomplete="off"
          :placeholder="$t('adminUsers.searchPlaceholder')"
          class="w-full rounded-md border border-black-4 bg-black-3 px-3 py-2 text-gray-1 placeholder:text-gray-2/70"
        >
      </div>
      <div>
        <label for="user-role" class="sr-only">{{ $t('adminUsers.role') }}</label>
        <select
          id="user-role"
          :value="filters.role"
          class="w-full rounded-md border border-black-4 bg-black-3 px-3 py-2 text-gray-1 sm:w-auto"
          @change="updateFilters({ role: ($event.target as HTMLSelectElement).value as AdminUserFilters['role'] })"
        >
          <option value="">{{ $t('adminUsers.allRoles') }}</option>
          <option v-for="option in ROLE_OPTIONS" :key="option.role" :value="option.role">{{ $t(option.labelKey) }}</option>
        </select>
      </div>
      <div>
        <label for="user-enabled" class="sr-only">{{ $t('adminUsers.accountState') }}</label>
        <select
          id="user-enabled"
          :value="filters.enabled"
          class="w-full rounded-md border border-black-4 bg-black-3 px-3 py-2 text-gray-1 sm:w-auto"
          @change="updateFilters({ enabled: ($event.target as HTMLSelectElement).value as EnabledFilter })"
        >
          <option value="all">{{ $t('adminUsers.enabledAll') }}</option>
          <option value="enabled">{{ $t('adminUsers.enabledOnly') }}</option>
          <option value="disabled">{{ $t('adminUsers.disabledOnly') }}</option>
        </select>
      </div>
    </form>

    <div ref="region" tabindex="-1" class="space-y-6 focus:outline-none">
      <LoadingState v-if="status === 'loading'" :label="$t('adminUsers.loading')" />

      <AppAlert v-else-if="status === 'error'" tone="error" :title="$t('adminUsers.loadFailedTitle')">
        {{ translate(errorMessage) }}
        <template #actions>
          <AppButton variant="secondary" size="sm" @click="retry">{{ $t('common.tryAgain') }}</AppButton>
        </template>
      </AppAlert>

      <template v-else-if="result">
        <EmptyState
          v-if="status === 'empty'"
          role="status"
          :icon="hasFilters ? 'search' : 'users'"
          :title="emptyTitle"
          :description="emptyDescription"
        >
          <template v-if="pastEnd">
            <AppButton variant="secondary" @click="goToPage(1)">{{ $t('admin.firstPage') }}</AppButton>
            <AppButton variant="secondary" @click="goToPage(totalPages)">{{ $t('admin.lastPage') }}</AppButton>
          </template>
          <AppButton v-else-if="hasFilters" variant="secondary" @click="clearFilters">{{ $t('catalog.clearFilters') }}</AppButton>
        </EmptyState>

        <template v-else>
          <p class="text-sm text-gray-2" aria-live="polite">
            {{ $t('admin.showingRange', { from: formatNumber(range.from), to: formatNumber(range.to), total: formatNumber(result.total) }) }}
            <AppSpinner v-if="isLoading" size="sm" :label="$t('admin.updating')" class="ml-2 align-middle" />
          </p>

          <!-- Wide screens: table -->
          <div class="hidden overflow-x-auto rounded-lg border border-black-4 bg-black-2 shadow-sm md:block">
            <table class="min-w-full divide-y divide-black-4">
              <thead class="bg-black-3">
                <tr>
                  <th scope="col" class="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-2">{{ $t('adminUsers.columns.user') }}</th>
                  <th scope="col" class="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-2">{{ $t('adminUsers.columns.email') }}</th>
                  <th scope="col" class="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-2">{{ $t('adminUsers.columns.rolesAndState') }}</th>
                  <th scope="col" class="px-5 py-3 text-right text-xs font-semibold uppercase tracking-wide text-gray-2"><span class="sr-only">{{ $t('admin.actions') }}</span></th>
                </tr>
              </thead>
              <tbody class="divide-y divide-black-4">
                <tr v-for="user in result.items" :key="user.id" class="hover:bg-black-3/60">
                  <td class="px-5 py-4 align-top">
                    <router-link :to="detailLink(user)" class="font-medium text-gray-1 hover:text-blue-3">
                      {{ user.username }}
                    </router-link>
                    <p v-if="userDisplayName(user)" class="mt-1 text-sm text-gray-2">{{ userDisplayName(user) }}</p>
                  </td>
                  <td class="px-5 py-4 align-top text-sm text-gray-2">{{ user.emailAddress || '—' }}</td>
                  <td class="px-5 py-4 align-top"><UserBadges :user="user" /></td>
                  <td class="px-5 py-4 text-right align-top">
                    <AppButton :to="detailLink(user)" variant="secondary" size="sm">
                      {{ $t('adminUsers.manage') }}<span class="sr-only"> {{ user.username }}</span>
                    </AppButton>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <!-- Narrow screens: cards -->
          <ul class="space-y-3 md:hidden">
            <li v-for="user in result.items" :key="user.id">
              <AppCard :to="detailLink(user)" :padded="false" class="p-4">
                <p class="font-medium text-gray-1">{{ user.username }}</p>
                <p v-if="userDisplayName(user)" class="text-sm text-gray-2">{{ userDisplayName(user) }}</p>
                <p v-if="user.emailAddress" class="mt-1 break-all text-sm text-gray-2">{{ user.emailAddress }}</p>
                <UserBadges :user="user" class="mt-3" />
              </AppCard>
            </li>
          </ul>

          <nav
            v-if="totalPages > 1"
            :aria-label="$t('admin.pagination')"
            class="flex items-center justify-between gap-3"
          >
            <AppButton variant="secondary" size="sm" :disabled="filters.page <= 1" @click="goToPage(filters.page - 1)">
              {{ $t('common.previous') }}
            </AppButton>
            <span class="text-sm text-gray-2">{{ $t('common.pageOf', { page: formatNumber(filters.page), total: formatNumber(totalPages) }) }}</span>
            <AppButton variant="secondary" size="sm" :disabled="filters.page >= totalPages" @click="goToPage(filters.page + 1)">
              {{ $t('common.next') }}
            </AppButton>
          </nav>
        </template>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { t } from '@/i18n'
import { formatNumber } from '@/i18n/format'
import { Text, translate } from '@/i18n/message'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import AppAlert from '@/components/AppAlert.vue'
import AppButton from '@/components/AppButton.vue'
import AppCard from '@/components/AppCard.vue'
import AppSpinner from '@/components/AppSpinner.vue'
import EmptyState from '@/components/EmptyState.vue'
import LoadingState from '@/components/LoadingState.vue'
import PageHeader from '@/components/PageHeader.vue'
import { listStatus } from '@/domain/listState'
import { AdminUser, AdminUserPage, errorStatus, listAdminUsers } from '@/api/adminUsers'
import { getApiErrorMessage } from '@/api/roleRequests'
import {
  ADMIN_USERS_PAGE_SIZE,
  AdminUserFilters,
  DEFAULT_FILTERS,
  EnabledFilter,
  filtersFromQuery,
  filtersToParams,
  filtersToQuery,
  pageCount,
  pageRange,
  ROLE_OPTIONS,
  userDisplayName
} from '@/domain/adminUsers'
import UserBadges from './UserBadges.vue'

const SEARCH_DELAY_MS = 300

const route = useRoute()
const router = useRouter()

const filters = computed(() => filtersFromQuery(route.query))
const searchText = ref(filters.value.query)
const result = ref<AdminUserPage | null>(null)
const isLoading = ref(false)
const errorMessage = ref<Text>('')
const region = ref<HTMLElement | null>(null)
const status = computed(() => listStatus({ loading: isLoading.value, error: errorMessage.value, items: result.value?.items }))

let searchTimer: ReturnType<typeof setTimeout> | undefined
let latestRequest = 0
// Search text this page last wrote to the URL, so the URL watcher does not
// overwrite what the user typed since.
let writtenSearch: string | null = null

const hasFilters = computed(() => Boolean(filters.value.query || filters.value.role || filters.value.enabled !== 'all'))
const pastEnd = computed(() => Boolean(result.value && result.value.items.length === 0 && result.value.total > 0))
const totalPages = computed(() => pageCount(result.value?.total || 0, ADMIN_USERS_PAGE_SIZE))
const range = computed(() => pageRange(filters.value.page, ADMIN_USERS_PAGE_SIZE, result.value?.total || 0))

const emptyTitle = computed(() => {
  if (result.value && result.value.total > 0) {
    return t('lists.users.pastEndTitle')
  }

  return hasFilters.value ? t('lists.users.noMatchTitle') : t('adminUsers.emptyTitle')
})

const emptyDescription = computed(() => {
  if (result.value && result.value.total > 0) {
    return t('lists.users.pastEndFiltered', { count: formatNumber(result.value.total) }, result.value.total)
  }

  return hasFilters.value ? t('lists.noMatchHint') : ''
})

function detailLink (user: AdminUser) {
  return { name: 'AdminUser', params: { username: user.username } }
}

function updateFilters (changes: Partial<AdminUserFilters>, replace = false): void {
  // Any filter change starts again from the first page.
  const next = { ...filters.value, page: 1, ...changes }
  writtenSearch = next.query.trim()
  const location = { query: filtersToQuery(next) }

  if (replace) {
    router.replace(location)
  } else {
    router.push(location)
  }
}

function applySearchNow (): void {
  clearTimeout(searchTimer)

  if (searchText.value.trim() !== filters.value.query) {
    updateFilters({ query: searchText.value })
  }
}

function goToPage (page: number): void {
  updateFilters({ page })
}

function clearFilters (): void {
  clearTimeout(searchTimer)
  searchText.value = ''
  router.push({ query: filtersToQuery(DEFAULT_FILTERS) })
}

/** Keeps focus on the results while they load again. */
function retry (): void {
  region.value?.focus()
  loadUsers()
}

async function loadUsers (): Promise<void> {
  const request = ++latestRequest
  isLoading.value = true
  errorMessage.value = ''

  try {
    const page = await listAdminUsers(filtersToParams(filters.value))

    if (request === latestRequest) {
      result.value = page
    }
  } catch (error) {
    if (request === latestRequest && errorStatus(error) === 400 && filters.value.page > 1) {
      // A page the service rejects (for example "page is out of range")
      // starts again from the first page instead of retrying the same request.
      router.replace({ query: filtersToQuery({ ...filters.value, page: 1 }) })
      return
    }

    if (request === latestRequest) {
      result.value = null
      errorMessage.value = getApiErrorMessage(error, 'adminUsers.errors.load')
    }
  } finally {
    if (request === latestRequest) {
      isLoading.value = false
    }
  }
}

// Typing updates the URL after a pause; replacing the history entry keeps the
// back button from stepping through every keystroke.
watch(searchText, (text) => {
  clearTimeout(searchTimer)

  if (text.trim() === filters.value.query) {
    return
  }

  searchTimer = setTimeout(() => updateFilters({ query: text }, true), SEARCH_DELAY_MS)
})

// The URL is the source of truth: reload, back, and forward all land here.
watch(() => route.query, () => {
  if (route.name !== 'AdminUsers') {
    return
  }

  if (filters.value.query !== writtenSearch && searchText.value.trim() !== filters.value.query) {
    // The URL changed from outside the search box (back, forward, a link).
    clearTimeout(searchTimer)
    searchText.value = filters.value.query
  }

  writtenSearch = null
  loadUsers()
}, { immediate: true })

onBeforeUnmount(() => clearTimeout(searchTimer))
</script>
