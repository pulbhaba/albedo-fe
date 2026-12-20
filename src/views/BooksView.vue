<template>
  <div class="space-y-6">
    <PageHeader
      eyebrow="Catalog"
      title="Novels"
      description="Serial fiction from Siththara writers. New chapters appear as soon as they are published."
    />

    <form class="grid gap-3 rounded-lg border border-black-4 bg-black-2 p-4 sm:grid-cols-2 lg:grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))]" role="search" @submit.prevent="applySearchNow">
      <div class="sm:col-span-2 lg:col-span-1">
        <label for="catalog-search" class="block text-sm font-medium text-gray-2">Search</label>
        <input
          id="catalog-search"
          v-model="searchText"
          type="search"
          :maxlength="MAX_SEARCH_LENGTH"
          placeholder="Title, author, or tag"
          class="mt-1 w-full rounded-md border border-black-4 bg-black-3 px-3 py-2 text-gray-1 placeholder:text-gray-2/70"
          @keydown.enter.prevent="applySearchNow"
        >
      </div>

      <div v-if="showGenreFilter">
        <label for="catalog-genre" class="block text-sm font-medium text-gray-2">Genre</label>
        <select
          id="catalog-genre"
          :value="filters.genre"
          class="mt-1 w-full rounded-md border border-black-4 bg-black-3 px-3 py-2 text-gray-1"
          @change="updateFilters({ genre: ($event.target as HTMLSelectElement).value })"
        >
          <option value="">All genres</option>
          <option v-if="filters.genre && !genreKnown" :value="filters.genre">{{ genres.nameFor(filters.genre) }}</option>
          <option v-for="genre in genres.items" :key="genre.slug" :value="genre.slug">{{ genre.name }}</option>
        </select>
      </div>

      <div>
        <label for="catalog-status" class="block text-sm font-medium text-gray-2">Status</label>
        <select
          id="catalog-status"
          :value="filters.status"
          class="mt-1 w-full rounded-md border border-black-4 bg-black-3 px-3 py-2 text-gray-1"
          @change="updateFilters({ status: ($event.target as HTMLSelectElement).value as CatalogFilters['status'] })"
        >
          <option value="">Any status</option>
          <option v-for="option in STATUS_OPTIONS" :key="option.value" :value="option.value">{{ option.label }}</option>
        </select>
      </div>

      <div>
        <label for="catalog-sort" class="block text-sm font-medium text-gray-2">Sort by</label>
        <select
          id="catalog-sort"
          :value="filters.sort"
          class="mt-1 w-full rounded-md border border-black-4 bg-black-3 px-3 py-2 text-gray-1"
          @change="updateFilters({ sort: ($event.target as HTMLSelectElement).value as CatalogSort })"
        >
          <option v-for="option in SORT_OPTIONS" :key="option.value" :value="option.value">{{ option.label }}</option>
        </select>
      </div>
    </form>

    <div v-if="hasActiveFilters(filters) || result" class="flex flex-wrap items-center justify-between gap-2 text-sm text-gray-2">
      <p aria-live="polite">
        <template v-if="result && !isLoading">{{ resultSummary }}</template>
      </p>
      <AppButton v-if="hasActiveFilters(filters) && !isEmptyResult" variant="ghost" size="sm" @click="clearFilters">Clear filters</AppButton>
    </div>

    <ul v-if="isLoading" class="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6" aria-label="Loading novels" aria-busy="true">
      <li v-for="index in 12" :key="index"><NovelCardSkeleton /></li>
    </ul>

    <AppAlert v-else-if="errorMessage" tone="error" title="Unable to load novels">
      {{ errorMessage }}
      <template #actions>
        <AppButton variant="danger" size="sm" @click="loadNovels">Try again</AppButton>
      </template>
    </AppAlert>

    <EmptyState
      v-else-if="isEmptyResult"
      :icon="hasActiveFilters(filters) ? 'search' : 'book'"
      :title="emptyCopy.title"
      :description="emptyCopy.description"
    >
      <AppButton v-if="total > 0 || (filters.page > 1 && !hasActiveFilters(filters))" variant="secondary" @click="goToPage(1)">Back to the first page</AppButton>
      <AppButton v-else-if="hasActiveFilters(filters)" variant="secondary" @click="clearFilters">Clear filters</AppButton>
    </EmptyState>

    <template v-else-if="result">
      <ul class="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6" aria-label="Novels">
        <li v-for="novel in result.items" :key="novel.id">
          <NovelCard :novel="novel" />
        </li>
      </ul>

      <nav v-if="totalPages > 1" class="flex items-center justify-center gap-3" aria-label="Catalog pages">
        <AppButton variant="secondary" size="sm" :disabled="filters.page <= 1" @click="goToPage(filters.page - 1)">
          Previous
        </AppButton>
        <span class="text-sm text-gray-2">Page {{ filters.page }} of {{ totalPages }}</span>
        <AppButton variant="secondary" size="sm" :disabled="filters.page >= totalPages" @click="goToPage(filters.page + 1)">
          Next
        </AppButton>
      </nav>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { CatalogSort, getNovelsApiError, listNovels, NovelsPage } from '@/api/novels'
import AppAlert from '@/components/AppAlert.vue'
import AppButton from '@/components/AppButton.vue'
import EmptyState from '@/components/EmptyState.vue'
import NovelCard from '@/components/NovelCard.vue'
import NovelCardSkeleton from '@/components/NovelCardSkeleton.vue'
import PageHeader from '@/components/PageHeader.vue'
import {
  CATALOG_PAGE_SIZE,
  CatalogFilters,
  catalogFiltersFromQuery,
  catalogFiltersToQuery,
  catalogPageCount,
  catalogParams,
  DEFAULT_CATALOG_FILTERS,
  hasActiveFilters,
  MAX_SEARCH_LENGTH,
  SORT_OPTIONS,
  STATUS_OPTIONS
} from '@/domain/catalog'
import { emptyListCopy } from '@/domain/listState'
import { pluralize } from '@/domain/novelFormat'
import { useGenresStore } from '@/store/genres'

const SEARCH_DELAY_MS = 300

const route = useRoute()
const router = useRouter()
const genres = useGenresStore()

const filters = computed(() => catalogFiltersFromQuery(route.query))
const searchText = ref(filters.value.query)
const result = ref<NovelsPage | null>(null)
const isLoading = ref(false)
const errorMessage = ref('')

let searchTimer: ReturnType<typeof setTimeout> | undefined
let latestRequest = 0
// Search text this page last wrote to the URL, so the URL watcher does not
// overwrite what the user typed since.
let writtenSearch: string | null = null

const genreKnown = computed(() => genres.items.some((genre) => genre.slug === filters.value.genre))
const total = computed(() => result.value?.total ?? result.value?.items.length ?? 0)
const totalPages = computed(() => catalogPageCount(total.value))
const resultSummary = computed(() => pluralize(total.value, 'novel'))

const isEmptyResult = computed(() => Boolean(result.value && !result.value.items.length))
// An empty genre list leaves nothing to choose; keep the filter while a genre
// from the URL is applied so it can still be cleared.
const showGenreFilter = computed(() => !genres.failed && (genres.items.length > 0 || !genres.loaded || Boolean(filters.value.genre)))

const emptyCopy = computed(() => emptyListCopy({
  total: total.value,
  filtered: hasActiveFilters(filters.value),
  noun: 'novels',
  filteredHint: 'Try other search text, another genre or status, or clear the filters.',
  none: {
    title: 'No novels yet',
    description: 'Published novels appear here as soon as writers release their first chapter.'
  }
}))

function updateFilters (changes: Partial<CatalogFilters>, replace = false): void {
  // Any filter change starts again from the first page.
  const next = { ...filters.value, page: 1, ...changes }
  writtenSearch = next.query.trim()
  const location = { query: catalogFiltersToQuery(next) }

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
  window.scrollTo({ top: 0 })
}

function clearFilters (): void {
  clearTimeout(searchTimer)
  searchText.value = ''
  router.push({ query: catalogFiltersToQuery({ ...DEFAULT_CATALOG_FILTERS, sort: filters.value.sort }) })
}

function responseStatus (error: unknown): number | undefined {
  return (error as { response?: { status?: number } } | undefined)?.response?.status
}

function responseField (error: unknown): string | undefined {
  const data = (error as { response?: { data?: { field?: unknown } } } | undefined)?.response?.data
  return typeof data?.field === 'string' ? data.field : undefined
}

async function loadNovels (): Promise<void> {
  const request = ++latestRequest
  isLoading.value = true
  errorMessage.value = ''

  try {
    const page = await listNovels(catalogParams(filters.value, CATALOG_PAGE_SIZE))

    if (request === latestRequest) {
      result.value = { ...page, items: page.items || [] }
    }
  } catch (error) {
    if (request !== latestRequest) {
      return
    }

    // A filter the service rejects (an unknown genre from an old link, a page
    // past its range) is dropped instead of retrying the same request.
    const field = responseField(error)
    if (responseStatus(error) === 400 && (field === 'genre' || field === 'offset')) {
      router.replace({ query: catalogFiltersToQuery({ ...filters.value, page: 1, ...(field === 'genre' ? { genre: '' } : {}) }) })
      return
    }

    result.value = null
    errorMessage.value = getNovelsApiError(error)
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
  if (route.name !== 'Novels') {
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

genres.load()

onBeforeUnmount(() => clearTimeout(searchTimer))
</script>
