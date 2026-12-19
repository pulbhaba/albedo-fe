<template>
  <div class="space-y-6">
    <section>
      <p class="text-sm font-medium uppercase tracking-wide text-blue-2">Common library</p>
      <h1 class="mt-2 text-3xl font-semibold tracking-normal text-gray-1">Books</h1>
      <p class="mt-2 max-w-2xl text-gray-2">
        Published books from across Siththara, ordered by how many readers saved them.
      </p>
    </section>

    <section
      v-if="loading"
      class="rounded-lg border border-black-4 bg-black-2 p-6 text-gray-2"
      aria-live="polite"
    >
      Loading books…
    </section>

    <section v-else-if="errorMessage" class="rounded-lg border border-red-1/30 bg-red-1/10 p-6 text-red-1" role="alert">
      <h2 class="text-xl font-semibold">Unable to load books</h2>
      <p class="mt-2">{{ errorMessage }}</p>
      <button
        type="button"
        class="mt-4 rounded-md border border-red-1/40 px-3 py-2 text-sm font-medium hover:bg-red-1/10"
        @click="loadBooks"
      >
        Try again
      </button>
    </section>

    <section v-else-if="!books.length" class="rounded-lg border border-black-4 bg-black-2 p-8 text-center text-gray-2">
      No published books are available yet.
    </section>

    <section v-else class="grid gap-6 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.35fr)]">
      <div class="space-y-3" aria-label="Popular books">
        <article
          v-for="(book, index) in books"
          :key="book.id"
          class="grid cursor-pointer grid-cols-[72px_minmax(0,1fr)] gap-4 rounded-lg border bg-black-2 p-3 shadow-sm transition hover:border-blue-2"
          :class="selectedBookId === book.id ? 'border-blue-2 ring-1 ring-blue-2/40' : 'border-black-4'"
          @click="selectedBookId = book.id"
        >
          <div
            class="flex aspect-[3/4] items-end rounded-md bg-black-3 bg-cover bg-center p-2 text-xs font-semibold text-white"
            :style="book.coverImageUrl ? { backgroundImage: `url(${book.coverImageUrl})` } : undefined"
          >
            <span class="rounded bg-black-5/70 px-1">{{ book.title }}</span>
          </div>
          <div class="min-w-0">
            <div class="flex items-start justify-between gap-3">
              <div class="min-w-0">
                <p class="text-xs font-medium uppercase tracking-wide text-blue-2">#{{ index + 1 }} popular</p>
                <h2 class="mt-1 truncate text-base font-semibold text-gray-1">{{ book.title }}</h2>
                <p class="mt-1 text-sm text-gray-2">{{ bookAuthor(book) }}</p>
              </div>
              <span class="shrink-0 rounded-full bg-black-3 px-2 py-1 text-xs font-medium text-gray-2">
                {{ favoriteLabel(book, index) }}
              </span>
            </div>
            <p class="mt-3 text-sm leading-6 text-gray-2">
              {{ book.summary || 'Open this book to start reading its published chapters.' }}
            </p>
          </div>
        </article>
      </div>

      <article v-if="selectedBook" class="rounded-lg border border-black-4 bg-black-2 shadow-sm">
        <div class="border-b border-black-4 px-5 py-4">
          <p class="text-sm font-medium uppercase tracking-wide text-blue-2">Published book</p>
          <h2 class="mt-1 text-2xl font-semibold tracking-normal text-gray-1">{{ selectedBook.title }}</h2>
          <p class="mt-1 text-sm text-gray-2">{{ bookAuthor(selectedBook) }}</p>
        </div>

        <div class="space-y-5 px-5 py-5">
          <p class="rounded-md bg-black-3 p-5 text-base leading-8 text-gray-1">
            {{ selectedBook.summary || 'This book has published chapters ready to read.' }}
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
            <button
              type="button"
              class="rounded-md bg-blue-2 px-4 py-2 text-sm font-medium text-white hover:bg-blue-1"
              @click="openBook"
            >
              Read book
            </button>
          </div>
        </div>
      </article>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'

import { getNovelsApiError, listNovels, Novel } from '@/api/novels'

const router = useRouter()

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

  return book.author?.displayName || 'Siththara author'
}

function favoriteLabel (book: Novel, index: number): string {
  if (typeof book.favoriteCount !== 'number') {
    return `#${index + 1} popular`
  }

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

function openBook (): void {
  if (!selectedBook.value) {
    return
  }

  router.push({ name: 'NovelReader', params: { novelId: selectedBook.value.id } })
}

onMounted(loadBooks)
</script>
