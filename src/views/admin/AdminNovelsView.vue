<template>
  <div class="space-y-6">
    <PageHeader
      :eyebrow="$t('nav.admin')"
      :title="$t('routes.adminNovels')"
      :description="$t('adminNovels.description')"
    />

    <form class="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto]" role="search" @submit.prevent="applySearchNow">
      <div>
        <label for="novel-search" class="sr-only">{{ $t('adminNovels.search') }}</label>
        <input
          id="novel-search"
          v-model="searchText"
          type="search"
          autocomplete="off"
          :placeholder="$t('adminNovels.searchPlaceholder')"
          class="w-full rounded-md border border-black-4 bg-black-3 px-3 py-2 text-gray-1 placeholder:text-gray-2/70"
        >
      </div>
      <div>
        <label for="novel-state" class="sr-only">{{ $t('adminNovels.state') }}</label>
        <select
          id="novel-state"
          :value="filters.state"
          class="w-full rounded-md border border-black-4 bg-black-3 px-3 py-2 text-gray-1 sm:w-auto"
          @change="updateFilters({ state: ($event.target as HTMLSelectElement).value as StateFilter })"
        >
          <option v-for="option in STATE_OPTIONS" :key="option.value" :value="option.value">
            {{ $t(option.labelKey) }}
          </option>
        </select>
      </div>
    </form>

    <div ref="region" tabindex="-1" class="space-y-6 focus:outline-none">
      <LoadingState v-if="status === 'loading'" :label="$t('catalog.loading')" />

      <AppAlert v-else-if="status === 'error'" tone="error" :title="$t('catalog.loadFailedTitle')">
        {{ translate(errorMessage) }}
        <template #actions>
          <AppButton variant="secondary" size="sm" @click="retry">{{ $t('common.tryAgain') }}</AppButton>
        </template>
      </AppAlert>

      <template v-else-if="result">
        <EmptyState v-if="status === 'empty'" role="status" :icon="hasFilters ? 'search' : 'book'" :title="emptyTitle" :description="emptyDescription">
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
                  <th scope="col" class="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-2">{{ $t('routes.novel') }}</th>
                  <th scope="col" class="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-2">{{ $t('adminNovels.columns.state') }}</th>
                  <th scope="col" class="px-5 py-3 text-right text-xs font-semibold uppercase tracking-wide text-gray-2">{{ $t('novelPage.chapters') }}</th>
                  <th scope="col" class="px-5 py-3 text-right text-xs font-semibold uppercase tracking-wide text-gray-2">{{ $t('novelPage.inLibraries') }}</th>
                  <th scope="col" class="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-2">{{ $t('novelPage.updated') }}</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-black-4">
                <tr v-for="novel in result.items" :key="novel.id" class="hover:bg-black-3/60">
                  <td class="px-5 py-3">
                    <div class="flex items-center gap-3">
                      <div class="w-10 shrink-0"><NovelCover :novel="novel" /></div>
                      <div class="min-w-0">
                        <router-link :to="detailLink(novel)" class="font-medium text-gray-1 hover:text-blue-3">
                          {{ novel.title }}
                        </router-link>
                        <p class="text-sm text-gray-2">{{ authorLabel(novel) }}</p>
                      </div>
                    </div>
                  </td>
                  <td class="px-5 py-3"><ModerationBadge :state="novel.moderation.state" /></td>
                  <td class="px-5 py-3 text-right text-sm tabular-nums text-gray-2">{{ formatNumber(novel.publishedChapterCount ?? 0) }}</td>
                  <td class="px-5 py-3 text-right text-sm tabular-nums text-gray-2">{{ formatNumber(novel.favoriteCount ?? 0) }}</td>
                  <td class="whitespace-nowrap px-5 py-3 text-sm text-gray-2">
                    <time v-if="novel.updatedAt" :datetime="novel.updatedAt" :title="formatDate(novel.updatedAt)">{{ relativeTime(novel.updatedAt) }}</time>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <!-- Narrow screens: cards -->
          <ul class="space-y-3 md:hidden">
            <li v-for="novel in result.items" :key="novel.id">
              <AppCard :to="detailLink(novel)" :padded="false" class="flex gap-3 p-3">
                <div class="w-14 shrink-0"><NovelCover :novel="novel" /></div>
                <div class="min-w-0 flex-1">
                  <p class="break-words font-medium text-gray-1">{{ novel.title }}</p>
                  <p class="text-sm text-gray-2">{{ authorLabel(novel) }}</p>
                  <ModerationBadge :state="novel.moderation.state" class="mt-2" />
                  <p class="mt-2 text-xs text-gray-2">
                    {{ countLabel('chapters', novel.publishedChapterCount ?? 0) }} · {{ countLabel('inLibraries', novel.favoriteCount ?? 0) }}
                    <template v-if="novel.updatedAt"> · {{ $t('novel.updatedAgo', { time: relativeTime(novel.updatedAt) }) }}</template>
                  </p>
                </div>
              </AppCard>
            </li>
          </ul>

          <nav v-if="totalPages > 1" :aria-label="$t('admin.pagination')" class="flex items-center justify-between gap-3">
            <AppButton variant="secondary" size="sm" :disabled="filters.page <= 1" @click="goToPage(filters.page - 1)">
              {{ $t('common.previous') }}
            </AppButton>
            <span class="text-sm text-gray-2">{{ $t('common.pageOf', { page: formatNumber(filters.page), total: formatNumber(totalPages) }) }}</span>
            <AppButton variant="secondary" size="sm" :disabled="filters.page >= lastPage" @click="goToPage(filters.page + 1)">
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
import NovelCover from '@/components/NovelCover.vue'
import PageHeader from '@/components/PageHeader.vue'
import { listStatus } from '@/domain/listState'
import { errorStatus } from '@/api/adminUsers'
import { listModeratedNovels, ModeratedNovel, ModeratedNovelPage } from '@/api/moderation'
import { getApiErrorMessage } from '@/api/roleRequests'
import { pageCount, pageRange } from '@/domain/adminUsers'
import {
  ADMIN_NOVELS_PAGE_SIZE,
  AdminNovelFilters,
  DEFAULT_NOVEL_FILTERS,
  maxNovelPage,
  novelFiltersFromQuery,
  novelFiltersToParams,
  novelFiltersToQuery,
  STATE_OPTIONS,
  StateFilter
} from '@/domain/moderation'
import { authorLabel, countLabel, formatDate, relativeTime } from '@/domain/novelFormat'
import ModerationBadge from './ModerationBadge.vue'

const SEARCH_DELAY_MS = 300

const route = useRoute()
const router = useRouter()

const filters = computed(() => novelFiltersFromQuery(route.query))
const searchText = ref(filters.value.query)
const result = ref<ModeratedNovelPage | null>(null)
const isLoading = ref(false)
const errorMessage = ref<Text>('')
const region = ref<HTMLElement | null>(null)
const status = computed(() => listStatus({ loading: isLoading.value, error: errorMessage.value, items: result.value?.items }))

let searchTimer: ReturnType<typeof setTimeout> | undefined
let latestRequest = 0
// Search text this page last wrote to the URL, so the URL watcher does not
// overwrite what the user typed since.
let writtenSearch: string | null = null

const hasFilters = computed(() => Boolean(filters.value.query || filters.value.state))
const pastEnd = computed(() => Boolean(result.value && result.value.items.length === 0 && result.value.total > 0))
const totalPages = computed(() => pageCount(result.value?.total || 0, ADMIN_NOVELS_PAGE_SIZE))
const lastPage = computed(() => Math.min(totalPages.value, maxNovelPage()))
const range = computed(() => pageRange(filters.value.page, ADMIN_NOVELS_PAGE_SIZE, result.value?.total || 0))

const emptyTitle = computed(() => {
  if (result.value && result.value.total > 0) {
    return t('lists.novels.pastEndTitle')
  }

  return hasFilters.value ? t('lists.novels.noMatchTitle') : t('adminNovels.emptyTitle')
})

const emptyDescription = computed(() => {
  if (result.value && result.value.total > 0) {
    return t('lists.novels.pastEndFiltered', { count: formatNumber(result.value.total) }, result.value.total)
  }

  return hasFilters.value
    ? t('lists.noMatchHint')
    : t('adminNovels.empty')
})

function detailLink (novel: ModeratedNovel) {
  return { name: 'AdminNovel', params: { novelId: String(novel.id) } }
}

function updateFilters (changes: Partial<AdminNovelFilters>, replace = false): void {
  // Any filter change starts again from the first page.
  const next = { ...filters.value, page: 1, ...changes }
  writtenSearch = next.query.trim()
  const location = { query: novelFiltersToQuery(next) }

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
  updateFilters({ page: Math.min(Math.max(page, 1), maxNovelPage()) })
}

function clearFilters (): void {
  clearTimeout(searchTimer)
  searchText.value = ''
  router.push({ query: novelFiltersToQuery(DEFAULT_NOVEL_FILTERS) })
}

/** Keeps focus on the results while they load again. */
function retry (): void {
  region.value?.focus()
  loadNovels()
}

async function loadNovels (): Promise<void> {
  const request = ++latestRequest
  isLoading.value = true
  errorMessage.value = ''

  try {
    const page = await listModeratedNovels(novelFiltersToParams(filters.value))

    if (request === latestRequest) {
      result.value = page
    }
  } catch (error) {
    if (request === latestRequest && errorStatus(error) === 400 && filters.value.page > 1) {
      // A page the service rejects starts again from the first page.
      router.replace({ query: novelFiltersToQuery({ ...filters.value, page: 1 }) })
      return
    }

    if (request === latestRequest) {
      result.value = null
      errorMessage.value = getApiErrorMessage(error, 'adminNovels.errors.load')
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
  if (route.name !== 'AdminNovels') {
    return
  }

  if (filters.value.query !== writtenSearch && searchText.value.trim() !== filters.value.query) {
    // The URL changed from outside the search box (back, forward, a link).
    clearTimeout(searchTimer)
    searchText.value = filters.value.query
  }

  writtenSearch = null
  loadNovels()
}, { immediate: true })

onBeforeUnmount(() => clearTimeout(searchTimer))
</script>
