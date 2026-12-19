<template>
  <div class="mx-auto max-w-6xl space-y-6">
    <router-link :to="{ name: 'Writing' }" class="inline-flex rounded text-sm font-medium text-blue-3 hover:text-blue-2">
      Back to my novels
    </router-link>

    <LoadingState v-if="loading" label="Loading novel…" />

    <section v-else-if="forbidden" class="rounded-lg border border-red-1/30 bg-red-1/10 p-6 text-red-1" role="alert">
      <p class="text-sm font-medium uppercase tracking-wide">Access denied</p>
      <h1 class="mt-2 text-2xl font-semibold text-gray-1">You cannot edit this novel</h1>
      <p class="mt-2">Writers can edit only the novels they created.</p>
      <router-link :to="{ name: 'Writing' }" class="mt-4 inline-flex rounded font-medium text-blue-3 hover:text-blue-2">
        Return to my novels
      </router-link>
    </section>

    <section v-else-if="errorMessage" class="rounded-lg border border-red-1/30 bg-red-1/10 p-6 text-red-1" role="alert">
      <h1 class="text-xl font-semibold">Unable to open this novel</h1>
      <p class="mt-2">{{ errorMessage }}</p>
      <button
        type="button"
        class="mt-4 rounded-md border border-red-1/40 px-3 py-2 text-sm font-medium hover:bg-red-1/10"
        @click="loadManuscript"
      >
        Try again
      </button>
    </section>

    <template v-else-if="novel">
      <header class="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <p class="text-sm font-medium uppercase tracking-wide text-blue-2">
            {{ novel.status.toLowerCase() === 'published' ? 'Published novel' : 'Draft novel' }}
          </p>
          <h1 class="mt-2 text-3xl font-semibold tracking-normal text-gray-1">{{ novel.title }}</h1>
          <p class="mt-2 text-gray-2">Manage novel details and publish chapters from their cards.</p>
        </div>
        <router-link
          v-if="isReader && novel.status.toLowerCase() === 'published'"
          :to="{ name: 'Novel', params: { novelId: novel.id } }"
          class="w-fit rounded-md border border-black-4 px-4 py-2 text-sm font-medium text-gray-1 hover:bg-black-3"
        >
          View as a reader
        </router-link>
      </header>

      <section class="rounded-lg border border-black-4 bg-black-2 shadow-sm">
        <div class="border-b border-black-4 px-5 py-4">
          <h2 class="text-xl font-semibold text-gray-1">Novel details</h2>
          <p v-if="metadataLocked" class="mt-1 text-sm text-gray-2">
            Novel details are locked after the first chapter is published.
          </p>
        </div>
        <form class="grid gap-4 p-5 md:grid-cols-2" @submit.prevent="saveMetadata">
          <label class="block text-sm font-medium text-gray-2">
            Title
            <input
              v-model="draftTitle"
              class="mt-2 w-full rounded-md border border-black-4 bg-black-1 px-3 py-2 text-gray-1 disabled:cursor-not-allowed disabled:opacity-60"
              maxlength="255"
              required
              :disabled="metadataLocked || metadataSaving"
            >
          </label>
          <label class="block text-sm font-medium text-gray-2">
            ISBN <span class="font-normal">(optional)</span>
            <input
              v-model="draftIsbn"
              class="mt-2 w-full rounded-md border border-black-4 bg-black-1 px-3 py-2 text-gray-1 disabled:cursor-not-allowed disabled:opacity-60"
              maxlength="32"
              :disabled="metadataLocked || metadataSaving"
            >
          </label>
          <p v-if="metadataError" class="text-sm text-red-1 md:col-span-2" role="alert">{{ metadataError }}</p>
          <p v-if="metadataSaved" class="text-sm text-green-1 md:col-span-2" role="status">Novel details saved.</p>
          <div v-if="!metadataLocked" class="md:col-span-2">
            <button
              type="submit"
              class="rounded-md bg-blue-2 px-4 py-2 text-sm font-medium text-white hover:bg-blue-1 disabled:cursor-not-allowed disabled:opacity-60"
              :disabled="metadataSaving || !draftTitle.trim() || !metadataDirty"
            >
              {{ metadataSaving ? 'Saving…' : 'Save details' }}
            </button>
          </div>
        </form>
      </section>

      <section class="space-y-4" aria-labelledby="chapters-heading">
        <div class="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <div>
            <p class="text-sm font-medium uppercase tracking-wide text-blue-2">Publication</p>
            <h2 id="chapters-heading" class="mt-1 text-2xl font-semibold text-gray-1">Chapters</h2>
            <p class="mt-1 text-sm text-gray-2">
              Save a draft chapter, then publish it from its card.
            </p>
          </div>

          <form class="flex w-full gap-2 md:w-auto" @submit.prevent="createChapter">
            <label class="min-w-0 flex-1">
              <span class="sr-only">New chapter title</span>
              <input
                v-model="newChapterTitle"
                class="w-full rounded-md border border-black-4 bg-black-2 px-3 py-2 text-sm text-gray-1 md:w-64"
                maxlength="255"
                placeholder="New chapter title"
                :disabled="chapterCreating || chapterDirty"
                required
              >
            </label>
            <button
              type="submit"
              class="rounded-md bg-blue-2 px-4 py-2 text-sm font-medium text-white hover:bg-blue-1 disabled:cursor-not-allowed disabled:opacity-60"
              :disabled="chapterCreating || chapterDirty || !newChapterTitle.trim()"
            >
              {{ chapterCreating ? 'Adding…' : 'Add chapter' }}
            </button>
          </form>
        </div>

        <p v-if="chapterDirty" class="text-sm text-gray-2">
          Save chapter changes before adding or switching chapters.
        </p>
        <p v-if="newChapterError" class="text-sm text-red-1" role="alert">{{ newChapterError }}</p>
        <p v-if="publishSuccess" class="rounded-lg border border-green-1/30 bg-green-1/10 px-4 py-3 text-sm font-medium text-green-1" role="status">
          {{ publishSuccess }}
        </p>

        <div v-if="!chapters.length" class="rounded-lg border border-dashed border-black-4 bg-black-2 p-8 text-center text-gray-2">
          Add the first chapter to start writing.
        </div>

        <div v-else class="grid gap-5 lg:grid-cols-[minmax(0,0.82fr)_minmax(0,1.35fr)]">
          <div class="space-y-3" aria-label="Chapter cards">
            <article
              v-for="chapter in chapters"
              :key="chapter.chapterId"
              class="rounded-lg border bg-black-2 p-4 shadow-sm transition"
              :class="selectedChapterId === chapter.chapterId ? 'border-blue-2 ring-1 ring-blue-2/40' : 'border-black-4'"
            >
              <div class="flex items-start justify-between gap-3">
                <div class="min-w-0">
                  <p class="text-xs font-medium uppercase tracking-wide text-blue-2">
                    Chapter {{ chapter.displayOrder }}
                  </p>
                  <h3 class="mt-1 truncate text-lg font-semibold text-gray-1">{{ chapter.title }}</h3>
                </div>
                <span
                  class="shrink-0 rounded-full px-2.5 py-1 text-xs font-medium"
                  :class="chapter.status === 'published' ? 'bg-green-1/10 text-green-1' : 'bg-black-3 text-gray-2'"
                >
                  {{ chapterStatusLabel(chapter.status) }}
                </span>
              </div>

              <p v-if="publishErrors[String(chapter.chapterId)]" class="mt-3 text-sm text-red-1" role="alert">
                {{ publishErrors[String(chapter.chapterId)] }}
              </p>

              <div class="mt-4 flex flex-wrap items-center gap-2 border-t border-black-4 pt-3">
                <button
                  type="button"
                  class="rounded-md border border-black-4 px-3 py-2 text-sm font-medium text-gray-1 hover:bg-black-3"
                  :disabled="chapterDirty"
                  @click="selectChapter(chapter)"
                >
                  {{ selectedChapterId === chapter.chapterId ? 'Editing' : 'Edit chapter' }}
                </button>
                <button
                  v-if="isPublishableChapter(chapter)"
                  type="button"
                  class="rounded-md bg-blue-2 px-3 py-2 text-sm font-medium text-white hover:bg-blue-1 disabled:cursor-not-allowed disabled:opacity-60"
                  :disabled="!canRequestChapterPublication(chapter, { busy: publishingChapterId !== null, hasUnsavedChanges: selectedChapterId === chapter.chapterId && chapterDirty })"
                  @click="publishChapter(chapter)"
                >
                  {{ publishingChapterId === chapter.chapterId ? 'Publishing…' : 'Publish chapter' }}
                </button>
              </div>
            </article>
          </div>

          <article v-if="selectedChapter" class="rounded-lg border border-black-4 bg-black-2 shadow-sm">
            <div class="flex flex-wrap items-start justify-between gap-3 border-b border-black-4 px-5 py-4">
              <div>
                <p class="text-sm font-medium uppercase tracking-wide text-blue-2">
                  Chapter {{ selectedChapter.displayOrder }}
                </p>
                <h2 class="mt-1 text-xl font-semibold text-gray-1">{{ selectedChapter.title }}</h2>
              </div>
              <span class="rounded-full bg-black-3 px-3 py-1 text-xs font-medium text-gray-2">
                {{ chapterStatusLabel(selectedChapter.status) }}
              </span>
            </div>

            <div v-if="selectedChapter.status === 'published'" class="border-b border-black-4 bg-green-1/5 px-5 py-3 text-sm text-gray-2">
              This chapter is published and is now read-only.
            </div>

            <form class="space-y-4 p-5" @submit.prevent="saveContent">
              <label for="chapter-body" class="block text-sm font-medium text-gray-2">Chapter text</label>
              <p v-if="chapterEditorLoading" class="text-sm text-gray-2" aria-live="polite">Loading chapter content…</p>
              <textarea
                id="chapter-body"
                v-model="chapterBody"
                class="min-h-80 w-full resize-y rounded-md border border-black-4 bg-black-1 px-3 py-2 text-gray-1 disabled:cursor-not-allowed disabled:opacity-60"
                placeholder="Write this chapter…"
                rows="16"
                :disabled="chapterEditorLoading || selectedChapter.status === 'published'"
              />
              <p v-if="chapterError" class="text-sm text-red-1" role="alert">{{ chapterError }}</p>
              <p v-if="chapterSaved" class="text-sm text-green-1" role="status">Chapter content saved.</p>
              <button
                v-if="selectedChapter.status === 'draft'"
                type="submit"
                class="rounded-md bg-blue-2 px-4 py-2 text-sm font-medium text-white hover:bg-blue-1 disabled:cursor-not-allowed disabled:opacity-60"
                :disabled="chapterEditorLoading || contentSaving || !chapterDirty || !chapterBody.trim()"
              >
                {{ contentSaving ? 'Saving…' : 'Save chapter' }}
              </button>
            </form>
          </article>
        </div>
      </section>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { useRoute } from 'vue-router'

import LoadingState from '@/components/LoadingState.vue'
import { useAuthStore } from '@/store/auth'

import {
  Chapter,
  createManuscriptChapter,
  getChapterApiError,
  getManuscript,
  getManuscriptApiError,
  getManuscriptChapterContent,
  isNovelForbiddenError,
  isNovelNotFoundError,
  listManuscriptChapters,
  Novel,
  publishManuscriptChapter,
  saveManuscriptChapterContent,
  updateManuscript
} from '@/api/novels'
import {
  canRequestChapterPublication,
  chapterStatusLabel,
  isPublishableChapter
} from '@/domain/manuscripts'

const route = useRoute()
const { isReader } = storeToRefs(useAuthStore())

const novel = ref<Novel | null>(null)
const chapters = ref<Chapter[]>([])
const selectedChapterId = ref<string | null>(null)
const draftTitle = ref('')
const draftIsbn = ref('')
const chapterBody = ref('')
const savedChapterBody = ref('')
const newChapterTitle = ref('')
const loading = ref(true)
const forbidden = ref(false)
const errorMessage = ref('')
const metadataSaving = ref(false)
const metadataError = ref('')
const metadataSaved = ref(false)
const contentSaving = ref(false)
const chapterError = ref('')
const chapterSaved = ref(false)
const chapterEditorLoading = ref(false)
const chapterCreating = ref(false)
const newChapterError = ref('')
const publishingChapterId = ref<string | null>(null)
const publishErrors = ref<Record<string, string>>({})
const publishSuccess = ref('')

const selectedChapter = computed(() => {
  return chapters.value.find((chapter) => chapter.chapterId === selectedChapterId.value) || null
})
const metadataLocked = computed(() => novel.value?.status.toLowerCase() === 'published')
const metadataDirty = computed(() => {
  return Boolean(novel.value) && (
    draftTitle.value.trim() !== novel.value?.title ||
    (draftIsbn.value.trim() || null) !== (novel.value?.isbn || null)
  )
})
const chapterDirty = computed(() => chapterBody.value !== savedChapterBody.value)

function novelId (): string {
  return String(route.params.novelId)
}

function replaceChapter (updated: Chapter): void {
  const index = chapters.value.findIndex((chapter) => chapter.chapterId === updated.chapterId)
  if (index === -1) {
    chapters.value.push(updated)
    return
  }

  chapters.value.splice(index, 1, { ...chapters.value[index], ...updated })
}

async function loadChapterContent (chapterId: string): Promise<void> {
  chapterEditorLoading.value = true
  chapterError.value = ''
  chapterSaved.value = false

  try {
    const content = await getManuscriptChapterContent(novelId(), chapterId)
    replaceChapter(content)
    chapterBody.value = content.body || ''
  } catch (error) {
    if (!isNovelNotFoundError(error)) {
      throw error
    }

    chapterBody.value = ''
  } finally {
    savedChapterBody.value = chapterBody.value
    chapterEditorLoading.value = false
  }
}

async function loadManuscript (): Promise<void> {
  loading.value = true
  forbidden.value = false
  errorMessage.value = ''
  metadataError.value = ''
  chapterError.value = ''
  metadataSaved.value = false
  chapterSaved.value = false
  publishSuccess.value = ''
  publishErrors.value = {}
  novel.value = null
  chapters.value = []
  selectedChapterId.value = null
  chapterBody.value = ''
  savedChapterBody.value = ''

  try {
    const [loadedNovel, chapterList] = await Promise.all([
      getManuscript(novelId()),
      listManuscriptChapters(novelId())
    ])
    novel.value = loadedNovel
    draftTitle.value = loadedNovel.title
    draftIsbn.value = loadedNovel.isbn || ''
    chapters.value = chapterList.items || []

    if (chapters.value.length) {
      selectedChapterId.value = chapters.value[0].chapterId
      await loadChapterContent(chapters.value[0].chapterId)
    }
  } catch (error) {
    if (isNovelForbiddenError(error)) {
      forbidden.value = true
    } else {
      errorMessage.value = getManuscriptApiError(error, 'Could not load this novel.')
    }
  } finally {
    loading.value = false
  }
}

async function saveMetadata (): Promise<void> {
  if (!novel.value || metadataLocked.value || !metadataDirty.value || metadataSaving.value) {
    return
  }

  metadataSaving.value = true
  metadataError.value = ''
  metadataSaved.value = false
  const title = draftTitle.value.trim()
  const isbn = draftIsbn.value.trim() || null

  try {
    const updatedNovel = await updateManuscript(novelId(), { title, isbn })
    novel.value = { ...novel.value, ...updatedNovel, title: updatedNovel.title || title }
    draftTitle.value = novel.value.title
    draftIsbn.value = novel.value.isbn || ''
    metadataSaved.value = true
  } catch (error) {
    metadataError.value = getManuscriptApiError(error, 'Could not save novel details.')
  } finally {
    metadataSaving.value = false
  }
}

async function selectChapter (chapter: Chapter): Promise<void> {
  if (chapterDirty.value || chapterEditorLoading.value) {
    return
  }

  selectedChapterId.value = chapter.chapterId
  await loadChapterContent(chapter.chapterId)
}

async function createChapter (): Promise<void> {
  const title = newChapterTitle.value.trim()
  if (!title || chapterCreating.value || chapterDirty.value) {
    return
  }

  chapterCreating.value = true
  newChapterError.value = ''
  publishSuccess.value = ''

  try {
    const chapter = await createManuscriptChapter(novelId(), title)
    chapters.value = [...chapters.value, chapter].sort(
      (left, right) => left.displayOrder - right.displayOrder
    )
    newChapterTitle.value = ''
    selectedChapterId.value = chapter.chapterId
    chapterBody.value = ''
    savedChapterBody.value = ''
    chapterError.value = ''
    chapterSaved.value = false
  } catch (error) {
    newChapterError.value = getChapterApiError(error, 'Could not add this chapter.')
  } finally {
    chapterCreating.value = false
  }
}

async function saveContent (): Promise<void> {
  if (!selectedChapter.value || !chapterDirty.value || contentSaving.value || !chapterBody.value.trim()) {
    return
  }

  contentSaving.value = true
  chapterError.value = ''
  chapterSaved.value = false

  try {
    const content = await saveManuscriptChapterContent(
      novelId(),
      selectedChapter.value.chapterId,
      chapterBody.value
    )
    replaceChapter(content)
    chapterBody.value = content.body ?? chapterBody.value
    savedChapterBody.value = chapterBody.value
    chapterSaved.value = true
  } catch (error) {
    chapterError.value = getChapterApiError(error, 'Could not save chapter content.')
  } finally {
    contentSaving.value = false
  }
}

async function publishChapter (chapter: Chapter): Promise<void> {
  if (!isPublishableChapter(chapter) || publishingChapterId.value) {
    return
  }

  publishingChapterId.value = chapter.chapterId
  publishSuccess.value = ''
  const key = String(chapter.chapterId)
  const nextErrors = { ...publishErrors.value }
  delete nextErrors[key]
  publishErrors.value = nextErrors

  try {
    const updated = await publishManuscriptChapter(novelId(), chapter.chapterId)
    replaceChapter({ ...chapter, ...updated, status: updated.status || 'published' })
    publishSuccess.value = `${chapter.title} was published.`

    try {
      novel.value = await getManuscript(novelId())
    } catch {
      novel.value = novel.value ? { ...novel.value, status: 'published' } : novel.value
    }
  } catch (error) {
    publishErrors.value = {
      ...publishErrors.value,
      [key]: getChapterApiError(error, 'Could not publish this chapter.')
    }
  } finally {
    publishingChapterId.value = null
  }
}

onMounted(loadManuscript)
watch(() => route.params.novelId, loadManuscript)
</script>
