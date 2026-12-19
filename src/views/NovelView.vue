<template>
  <div class="space-y-6">
    <router-link :to="{ name: 'Novels' }" class="inline-flex rounded text-sm font-medium text-blue-3 hover:text-blue-2">
      ← All novels
    </router-link>

    <LoadingState v-if="loading" label="Loading novel…" />

    <EmptyState
      v-else-if="notFound"
      title="Novel not found"
      description="This novel does not exist or is not published yet. It may have been unpublished by its author."
    >
      <AppButton :to="{ name: 'Novels' }">Browse novels</AppButton>
      <AppButton variant="secondary" :to="{ name: 'Library' }">Your library</AppButton>
    </EmptyState>

    <AppAlert v-else-if="errorMessage" tone="error" title="Unable to open this novel">
      {{ errorMessage }}
      <template #actions>
        <AppButton variant="danger" size="sm" @click="loadNovel">Try again</AppButton>
      </template>
    </AppAlert>

    <template v-else-if="novel">
      <article class="grid gap-6 md:grid-cols-[220px_minmax(0,1fr)] lg:grid-cols-[260px_minmax(0,1fr)]">
        <div class="mx-auto w-44 sm:w-56 md:w-full">
          <NovelCover :novel="novel" :decorative="false" large class="shadow-card" />
        </div>

        <div class="min-w-0 space-y-5">
          <header>
            <div class="flex flex-wrap items-center gap-2">
              <CompletionBadge :status="novel.completionStatus" />
              <span
                v-for="slug in novel.genres || []"
                :key="slug"
                class="rounded-full border border-black-4 px-2 py-0.5 text-xs text-gray-2"
              >
                {{ genres.nameFor(slug) }}
              </span>
            </div>
            <h1 class="mt-3 text-3xl font-semibold tracking-normal text-gray-1 sm:text-4xl">{{ novel.title }}</h1>
            <p class="mt-2 text-gray-2">by <span class="text-gray-1">{{ authorLabel(novel) }}</span></p>
          </header>

          <dl class="flex flex-wrap gap-x-6 gap-y-2 text-sm">
            <div>
              <dt class="text-gray-2">Chapters</dt>
              <dd class="font-semibold text-gray-1">{{ chapters.length || novel.publishedChapterCount || 0 }}</dd>
            </div>
            <div>
              <dt class="text-gray-2">In libraries</dt>
              <dd class="font-semibold text-gray-1">{{ novel.favoriteCount ?? 0 }}</dd>
            </div>
            <div v-if="lastUpdated">
              <dt class="text-gray-2">Updated</dt>
              <dd class="font-semibold text-gray-1">
                <time :datetime="novel.latestChapterPublishedAt || novel.updatedAt">{{ lastUpdated }}</time>
              </dd>
            </div>
          </dl>

          <div class="flex flex-wrap items-center gap-2">
            <AppButton
              v-if="target"
              size="lg"
              :to="{ name: 'NovelChapter', params: { novelId: novel.id, chapterId: target.chapter.chapterId } }"
            >
              {{ target.resume ? `Continue reading · Chapter ${target.chapter.number}` : 'Start reading' }}
            </AppButton>
            <AppButton
              size="lg"
              :variant="inLibrary ? 'secondary' : (target ? 'secondary' : 'primary')"
              :loading="libraryBusy || libraryState === 'loading'"
              :disabled="libraryState !== 'known'"
              @click="toggleLibrary"
            >
              <template v-if="libraryState === 'loading'">Checking library…</template>
              <template v-else>{{ inLibrary ? '✓ In library' : 'Add to library' }}</template>
            </AppButton>
          </div>
          <p v-if="libraryState === 'known' && inLibrary && !libraryBusy" class="text-xs text-gray-2">Select “In library” again to remove it from your library.</p>
          <AppAlert v-if="libraryState === 'failed'" tone="error">
            Could not check whether this novel is in your library.
            <template #actions>
              <AppButton variant="danger" size="sm" @click="loadLibraryState(novelId())">Try again</AppButton>
            </template>
          </AppAlert>
          <AppAlert v-if="libraryError" tone="error">{{ libraryError }}</AppAlert>

          <section aria-labelledby="synopsis-heading">
            <h2 id="synopsis-heading" class="sr-only">Synopsis</h2>
            <p v-if="novel.synopsis" class="whitespace-pre-line text-base leading-7 text-gray-1">{{ novel.synopsis }}</p>
            <p v-else class="text-gray-2">The author has not written a synopsis yet.</p>
          </section>

          <ul v-if="novel.tags?.length" class="flex flex-wrap gap-2" aria-label="Tags">
            <li v-for="tag in novel.tags" :key="tag">
              <router-link
                :to="{ name: 'Novels', query: { q: tag } }"
                class="rounded-md bg-black-3 px-2 py-1 text-xs text-gray-2 hover:text-gray-1"
              >
                #{{ tag }}
              </router-link>
            </li>
          </ul>
        </div>
      </article>

      <AppCard as="section" :padded="false" aria-labelledby="toc-heading">
        <div class="flex items-center justify-between border-b border-black-4 px-5 py-4">
          <h2 id="toc-heading" class="text-lg font-semibold text-gray-1">Table of contents</h2>
          <span class="text-sm text-gray-2">{{ pluralize(chapters.length, 'chapter') }}</span>
        </div>
        <p v-if="!chapters.length" class="px-5 py-6 text-gray-2">No chapters are published yet. Check back soon.</p>
        <ChapterList
          v-else
          class="p-2"
          :chapters="chapters"
          :novel-id="novel.id"
          :last-read-chapter-id="lastRead?.chapterId"
        />
      </AppCard>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'

import {
  addToLibrary,
  getLibraryAddError,
  getLibraryRemovalError,
  listLibrary,
  removeFromLibrary
} from '@/api/library'
import {
  getNovel,
  getNovelApiError,
  isNovelNotFoundError,
  listNovelChapters,
  Novel
} from '@/api/novels'
import AppAlert from '@/components/AppAlert.vue'
import AppButton from '@/components/AppButton.vue'
import AppCard from '@/components/AppCard.vue'
import ChapterList from '@/components/ChapterList.vue'
import CompletionBadge from '@/components/CompletionBadge.vue'
import EmptyState from '@/components/EmptyState.vue'
import LoadingState from '@/components/LoadingState.vue'
import NovelCover from '@/components/NovelCover.vue'
import { authorLabel, pluralize, relativeTime } from '@/domain/novelFormat'
import { getLastRead, LastRead, numberChapters, ReaderChapter, readingTarget } from '@/domain/reader'
import { useAuthStore } from '@/store/auth'
import { useGenresStore } from '@/store/genres'

const route = useRoute()
const auth = useAuthStore()
const genres = useGenresStore()

const novel = ref<Novel | null>(null)
const chapters = ref<ReaderChapter[]>([])
const lastRead = ref<LastRead | null>(null)
const loading = ref(true)
const notFound = ref(false)
const errorMessage = ref('')
const inLibrary = ref(false)
const libraryBusy = ref(false)
const libraryError = ref('')
/** Whether `inLibrary` reflects the server; the toggle works only when it does. */
const libraryState = ref<'loading' | 'known' | 'failed'>('loading')
let requestVersion = 0
// Bumped by every library list request and toggle, so a list answer that was
// requested before a later change is ignored.
let libraryVersion = 0

const target = computed(() => readingTarget(chapters.value, lastRead.value))
const lastUpdated = computed(() => relativeTime(novel.value?.latestChapterPublishedAt || novel.value?.updatedAt))

function novelId (): string {
  return String(route.params.novelId)
}

async function loadLibraryState (id: string): Promise<void> {
  const version = ++libraryVersion
  libraryState.value = 'loading'

  try {
    const library = await listLibrary()

    if (version === libraryVersion && id === novelId()) {
      inLibrary.value = (library.items || []).some((item) => String(item.novel.id) === id)
      libraryState.value = 'known'
    }
  } catch {
    if (version === libraryVersion && id === novelId()) {
      libraryState.value = 'failed'
    }
  }
}

async function loadNovel (): Promise<void> {
  const version = ++requestVersion
  const id = novelId()

  loading.value = true
  notFound.value = false
  errorMessage.value = ''
  libraryError.value = ''
  inLibrary.value = false
  lastRead.value = getLastRead(auth.username, id)
  loadLibraryState(id)

  try {
    const [loadedNovel, chapterList] = await Promise.all([getNovel(id), listNovelChapters(id)])

    if (version !== requestVersion) {
      return
    }

    novel.value = loadedNovel
    chapters.value = numberChapters(chapterList.items || [])
    document.title = `${loadedNovel.title} · Siththara`
  } catch (error) {
    if (version !== requestVersion) {
      return
    }

    novel.value = null
    chapters.value = []
    notFound.value = isNovelNotFoundError(error)
    errorMessage.value = notFound.value ? '' : getNovelApiError(error)
  } finally {
    if (version === requestVersion) {
      loading.value = false
    }
  }
}

async function toggleLibrary (): Promise<void> {
  if (!novel.value || libraryBusy.value || libraryState.value !== 'known') {
    return
  }

  const current = novel.value
  const adding = !inLibrary.value
  // Any list answer still on its way predates this change.
  libraryVersion += 1
  libraryBusy.value = true
  libraryError.value = ''

  try {
    if (adding) {
      await addToLibrary(current.id)
    } else {
      await removeFromLibrary(current.id)
    }

    inLibrary.value = adding
    await refreshFavoriteCount(current, adding)
  } catch (error) {
    libraryError.value = adding ? getLibraryAddError(error) : getLibraryRemovalError(error)
  } finally {
    libraryBusy.value = false
  }
}

/**
 * Takes the library count from the server after a change. If that fails, the
 * count moves by one: the state before the change was known, so the change
 * was real.
 */
async function refreshFavoriteCount (current: Novel, added: boolean): Promise<void> {
  try {
    const fresh = await getNovel(current.id)

    if (typeof fresh.favoriteCount === 'number') {
      current.favoriteCount = fresh.favoriteCount
      return
    }
  } catch {
    // Fall through to the local adjustment.
  }

  current.favoriteCount = Math.max(0, (current.favoriteCount || 0) + (added ? 1 : -1))
}

genres.load()
watch(() => route.params.novelId, (id) => {
  if (id) {
    loadNovel()
  }
}, { immediate: true })
</script>
