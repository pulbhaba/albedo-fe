<template>
  <div class="space-y-6">
    <PageHeader
      eyebrow="Catalog"
      title="Novels"
      description="Published novels from across Siththara, ordered by how many readers saved them."
    />

    <LoadingState v-if="loading" label="Loading novels…" />

    <AppAlert v-else-if="errorMessage" tone="error" title="Unable to load novels">
      {{ errorMessage }}
      <template #actions>
        <AppButton variant="danger" size="sm" @click="loadBooks">Try again</AppButton>
      </template>
    </AppAlert>

    <EmptyState
      v-else-if="!books.length"
      title="No novels yet"
      description="Published novels will appear here as soon as writers release their first chapter."
    />

    <section v-else class="grid gap-6 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.35fr)]">
      <ul class="space-y-3" aria-label="Popular novels">
        <li v-for="(book, index) in books" :key="book.id">
          <button
            type="button"
            class="grid w-full grid-cols-[72px_minmax(0,1fr)] gap-4 rounded-lg border bg-black-2 p-3 text-left shadow-sm transition hover:border-blue-2"
            :class="selectedBook?.id === book.id ? 'border-blue-2 ring-1 ring-blue-2/40' : 'border-black-4'"
            :aria-pressed="selectedBook?.id === book.id ? 'true' : 'false'"
            @click="selectedBookId = book.id"
          >
            <div
              class="flex aspect-[3/4] items-end rounded-md bg-black-3 bg-cover bg-center p-2 text-xs font-semibold text-white"
              :style="book.coverImageUrl ? { backgroundImage: `url(${book.coverImageUrl})` } : undefined"
              aria-hidden="true"
            >
              <span class="line-clamp-3 rounded bg-black-5/70 px-1">{{ book.title }}</span>
            </div>
            <div class="min-w-0">
              <div class="flex items-start justify-between gap-3">
                <div class="min-w-0">
                  <p class="text-xs font-medium uppercase tracking-wide text-blue-3">#{{ index + 1 }} popular</p>
                  <h2 class="mt-1 truncate text-base font-semibold text-gray-1">{{ book.title }}</h2>
                  <p class="mt-1 text-sm text-gray-2">{{ bookAuthor(book) }}</p>
                </div>
                <span
                  v-if="typeof book.favoriteCount === 'number'"
                  class="hidden shrink-0 rounded-full bg-black-3 px-2 py-1 text-xs font-medium text-gray-2 sm:inline"
                >
                  {{ favoriteLabel(book) }}
                </span>
              </div>
              <p class="mt-3 text-sm leading-6 text-gray-2">
                {{ book.summary || 'Open this novel to start reading its published chapters.' }}
              </p>
            </div>
          </button>
        </li>
      </ul>

      <AppCard v-if="selectedBook" as="article" :padded="false" class="lg:sticky lg:top-24 lg:self-start">
        <div class="border-b border-black-4 px-5 py-4">
          <p class="text-sm font-medium uppercase tracking-wide text-blue-3">Published novel</p>
          <h2 class="mt-1 text-2xl font-semibold tracking-normal text-gray-1">{{ selectedBook.title }}</h2>
          <p class="mt-1 text-sm text-gray-2">{{ bookAuthor(selectedBook) }}</p>
        </div>

        <div class="space-y-5 px-5 py-5">
          <p class="rounded-md bg-black-3 p-5 text-base leading-8 text-gray-1">
            {{ selectedBook.summary || 'This novel has published chapters ready to read.' }}
          </p>

          <dl class="grid gap-3 text-sm sm:grid-cols-2">
            <div class="rounded-md border border-black-4 p-4">
              <dt class="text-gray-2">Catalog popularity</dt>
              <dd class="mt-1 text-xl font-semibold text-gray-1">{{ selectedPopularity }}</dd>
            </div>
            <div class="rounded-md border border-black-4 p-4">
              <dt class="text-gray-2">Last updated</dt>
              <dd class="mt-1 font-semibold text-gray-1">{{ formatDate(selectedBook.updatedAt) }}</dd>
            </div>
          </dl>

          <div class="flex justify-end">
            <AppButton :to="{ name: 'Novel', params: { novelId: selectedBook.id } }">Read novel</AppButton>
          </div>
        </div>
      </AppCard>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'

import { getNovelsApiError, listNovels, Novel } from '@/api/novels'
import AppAlert from '@/components/AppAlert.vue'
import AppButton from '@/components/AppButton.vue'
import AppCard from '@/components/AppCard.vue'
import EmptyState from '@/components/EmptyState.vue'
import LoadingState from '@/components/LoadingState.vue'
import PageHeader from '@/components/PageHeader.vue'

const books = ref<Novel[]>([])
const selectedBookId = ref<string | number | null>(null)
const loading = ref(true)
const errorMessage = ref('')

const selectedBook = computed(() => {
  return books.value.find((book) => book.id === selectedBookId.value) || books.value[0] || null
})
const selectedPopularity = computed(() => {
  if (!selectedBook.value) {
    return ''
  }

  if (typeof selectedBook.value.favoriteCount === 'number') {
    return `${selectedBook.value.favoriteCount} favorites`
  }

  const rank = books.value.findIndex((book) => book.id === selectedBook.value?.id) + 1
  return rank ? `#${rank} in the catalog` : 'Popular'
})

function bookAuthor (book: Novel): string {
  if (typeof book.author === 'string') {
    return book.author
  }

  return book.author?.displayName || 'Siththara writer'
}

function favoriteLabel (book: Novel): string {
  return book.favoriteCount === 1 ? '1 favorite' : `${book.favoriteCount} favorites`
}

function formatDate (value?: string): string {
  if (!value) {
    return 'Recently'
  }

  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString()
}

async function loadBooks (): Promise<void> {
  loading.value = true
  errorMessage.value = ''

  try {
    const page = await listNovels({ limit: 100 })
    books.value = page.items || []
    selectedBookId.value = books.value[0]?.id || null
  } catch (error) {
    books.value = []
    selectedBookId.value = null
    errorMessage.value = getNovelsApiError(error)
  } finally {
    loading.value = false
  }
}

onMounted(loadBooks)
</script>
