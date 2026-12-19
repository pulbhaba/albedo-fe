<template>
  <div class="mx-auto max-w-3xl space-y-6">
    <router-link to="/books" class="inline-flex text-sm font-medium text-blue-2 hover:text-blue-1">
      Back to books
    </router-link>

    <section v-if="loading" class="rounded-lg border border-black-4 bg-black-2 p-6 text-gray-2">
      Loading novel…
    </section>

    <section v-else-if="errorMessage" class="rounded-lg border border-red-1/30 bg-red-1/10 p-6 text-red-1">
      <h1 class="text-xl font-semibold">Unable to open this novel</h1>
      <p class="mt-2">{{ errorMessage }}</p>
      <button class="mt-4 rounded-md border border-red-1/40 px-3 py-2 text-sm font-medium hover:bg-red-1/10" type="button" @click="loadNovel">
        Try again
      </button>
    </section>

    <article v-else-if="novel" class="rounded-lg border border-black-4 bg-black-2 shadow-sm">
      <header class="border-b border-black-4 px-6 py-8">
        <p class="text-sm font-medium uppercase tracking-wide text-blue-2">{{ novel.status }}</p>
        <h1 class="mt-3 text-4xl font-semibold tracking-normal text-gray-1">{{ novel.title }}</h1>
        <p v-if="novel.summary" class="mt-4 text-lg leading-8 text-gray-2">{{ novel.summary }}</p>
      </header>

      <section v-if="!chapters.length" class="px-6 py-8 text-gray-2">
        This book does not have any published chapters yet.
      </section>

      <div v-else class="grid gap-6 p-6 md:grid-cols-[220px_minmax(0,1fr)]">
        <nav aria-label="Published chapters" class="space-y-2">
          <p class="px-3 text-xs font-semibold uppercase tracking-wide text-blue-2">
            Published chapters
          </p>
          <button
            v-for="chapter in chapters"
            :key="chapter.chapterId"
            type="button"
            class="w-full rounded-md border px-3 py-3 text-left transition hover:border-blue-2"
            :class="selectedChapterId === chapter.chapterId ? 'border-blue-2 bg-blue-2/10' : 'border-black-4 bg-black-1'"
            :aria-current="selectedChapterId === chapter.chapterId ? 'page' : undefined"
            @click="loadChapter(chapter)"
          >
            <span class="block text-xs text-gray-2">Chapter {{ chapter.displayOrder }}</span>
            <span class="mt-1 block text-sm font-medium text-gray-1">{{ chapter.title }}</span>
          </button>
        </nav>

        <section class="min-w-0" aria-live="polite">
          <p v-if="chapterLoading" class="rounded-md border border-black-4 bg-black-1 p-6 text-gray-2">
            Loading chapter…
          </p>

          <div v-else-if="chapterError" class="rounded-md border border-red-1/30 bg-red-1/10 p-6 text-red-1" role="alert">
            <p>{{ chapterError }}</p>
            <button
              type="button"
              class="mt-3 rounded-md border border-red-1/40 px-3 py-2 text-sm font-medium hover:bg-red-1/10"
              @click="retryChapter"
            >
              Try again
            </button>
          </div>

          <div v-else-if="selectedChapter && chapterContent">
            <p class="text-xs font-semibold uppercase tracking-wide text-blue-2">
              Chapter {{ selectedChapter.displayOrder }}
            </p>
            <h2 class="mt-2 text-2xl font-semibold text-gray-1">{{ selectedChapter.title }}</h2>
            <div class="mt-6 whitespace-pre-wrap text-lg leading-9 text-gray-1">{{ chapterContent.body }}</div>
          </div>
        </section>
      </div>
    </article>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import {
  Chapter,
  ChapterContent,
  getNovel,
  getNovelApiError,
  getNovelChapterApiError,
  getNovelChapterContent,
  listNovelChapters,
  Novel
} from '@/api/novels'
import { useRoute } from 'vue-router'

import { loadReaderNovel } from '@/domain/reader'

const route = useRoute()
const novel = ref<Novel | null>(null)
const chapters = ref<Chapter[]>([])
const selectedChapterId = ref<string | null>(null)
const chapterContent = ref<ChapterContent | null>(null)
const loading = ref(true)
const chapterLoading = ref(false)
const errorMessage = ref('')
const chapterError = ref('')
let requestVersion = 0

const selectedChapter = computed(() => {
  return chapters.value.find((chapter) => chapter.chapterId === selectedChapterId.value) || null
})

function novelId (): string {
  return String(route.params.novelId)
}

async function loadNovel () {
  const version = ++requestVersion
  const id = novelId()

  loading.value = true
  chapterLoading.value = false
  errorMessage.value = ''
  chapterError.value = ''
  chapterContent.value = null
  selectedChapterId.value = null

  try {
    const result = await loadReaderNovel(id, {
      getNovel,
      listNovelChapters,
      getNovelChapterContent
    })

    if (version !== requestVersion) {
      return
    }

    novel.value = result.novel
    chapters.value = result.chapters
    selectedChapterId.value = result.chapters[0]?.chapterId || null
    chapterContent.value = result.chapterContent
  } catch (error) {
    if (version !== requestVersion) {
      return
    }

    novel.value = null
    chapters.value = []
    errorMessage.value = getNovelApiError(error)
  } finally {
    if (version === requestVersion) {
      loading.value = false
    }
  }
}

async function loadChapter (chapter: Chapter): Promise<void> {
  const version = ++requestVersion
  const id = novelId()

  selectedChapterId.value = chapter.chapterId
  chapterContent.value = null
  chapterError.value = ''
  chapterLoading.value = true

  try {
    const content = await getNovelChapterContent(id, chapter.chapterId)
    if (version !== requestVersion) {
      return
    }

    chapterContent.value = content
  } catch (error) {
    if (version !== requestVersion) {
      return
    }

    chapterError.value = getNovelChapterApiError(error)
  } finally {
    if (version === requestVersion) {
      chapterLoading.value = false
    }
  }
}

function retryChapter (): void {
  const selected = chapters.value.find((chapter) => chapter.chapterId === selectedChapterId.value)
  if (selected) {
    loadChapter(selected)
  }
}

onMounted(loadNovel)
watch(() => route.params.novelId, loadNovel)
</script>
