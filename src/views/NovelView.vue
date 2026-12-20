<template>
  <div class="space-y-6">
    <router-link :to="{ name: 'Novels' }" class="inline-flex rounded text-sm font-medium text-blue-3 hover:text-blue-2">
      ← {{ $t('novelPage.allNovels') }}
    </router-link>

    <LoadingState v-if="loading" :label="$t('novelPage.loading')" />

    <EmptyState
      v-else-if="notFound"
      :title="$t('novelPage.notFoundTitle')"
      :description="$t('novelPage.notFoundDescription')"
    >
      <AppButton :to="{ name: 'Novels' }">{{ $t('common.browseNovels') }}</AppButton>
      <AppButton variant="secondary" :to="{ name: 'Library' }">{{ $t('library.title') }}</AppButton>
    </EmptyState>

    <AppAlert v-else-if="errorMessage" tone="error" :title="$t('novelPage.loadFailedTitle')">
      {{ translate(errorMessage) }}
      <template #actions>
        <AppButton variant="danger" size="sm" @click="loadNovel">{{ $t('common.tryAgain') }}</AppButton>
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
            <i18n-t keypath="novel.byAuthor" tag="p" class="mt-2 text-gray-2">
              <template #author>
                <span class="text-gray-1">{{ authorLabel(novel) }}</span>
              </template>
            </i18n-t>
          </header>

          <dl class="flex flex-wrap gap-x-6 gap-y-2 text-sm">
            <div>
              <dt class="text-gray-2">{{ $t('novelPage.chapters') }}</dt>
              <dd class="font-semibold text-gray-1">{{ formatNumber(chapters.length || novel.publishedChapterCount || 0) }}</dd>
            </div>
            <div>
              <dt class="text-gray-2">{{ $t('novelPage.inLibraries') }}</dt>
              <dd class="font-semibold text-gray-1">{{ formatNumber(novel.favoriteCount ?? 0) }}</dd>
            </div>
            <div v-if="lastUpdated">
              <dt class="text-gray-2">{{ $t('novelPage.updated') }}</dt>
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
              {{ target.resume ? $t('novelPage.continueReading', { number: target.chapter.number }) : $t('novelPage.startReading') }}
            </AppButton>
            <AppButton
              size="lg"
              :variant="inLibrary ? 'secondary' : (target ? 'secondary' : 'primary')"
              :loading="libraryBusy"
              @click="toggleLibrary"
            >
              {{ inLibrary ? $t('novelPage.inLibrary') : $t('novelPage.addToLibrary') }}
            </AppButton>
          </div>
          <p v-if="inLibrary && !libraryBusy" class="text-xs text-gray-2">{{ $t('novelPage.removeHint') }}</p>
          <AppAlert v-if="libraryError" tone="error">{{ translate(libraryError) }}</AppAlert>

          <section aria-labelledby="synopsis-heading">
            <h2 id="synopsis-heading" class="sr-only">{{ $t('novelPage.synopsis') }}</h2>
            <p v-if="novel.synopsis" class="whitespace-pre-line text-base leading-7 text-gray-1">{{ novel.synopsis }}</p>
            <p v-else class="text-gray-2">{{ $t('novelPage.noSynopsis') }}</p>
          </section>

          <ul v-if="novel.tags?.length" class="flex flex-wrap gap-2" :aria-label="$t('novelPage.tags')">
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
          <h2 id="toc-heading" class="text-lg font-semibold text-gray-1">{{ $t('novelPage.tableOfContents') }}</h2>
          <span class="text-sm text-gray-2">{{ countLabel('chapters', chapters.length) }}</span>
        </div>
        <EmptyState
          v-if="!chapters.length"
          class="m-4"
          compact
          :level="3"
          icon="list"
          :title="$t('novelPage.noChaptersTitle')"
          :description="inLibrary ? $t('novelPage.noChaptersInLibrary') : $t('novelPage.noChaptersAdd')"
        />
        <ChapterList
          v-else
          class="p-2"
          :chapters="chapters"
          :novel-id="novel.id"
          :last-read-chapter-id="progress?.chapterId"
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
  removeFromLibrary
} from '@/api/library'
import {
  getNovel,
  getNovelApiError,
  isNovelNotFoundError,
  listNovelChapters,
  Novel,
  PublishedChapter,
  ReadingProgress,
  saveReadingProgress
} from '@/api/novels'
import AppAlert from '@/components/AppAlert.vue'
import { Message, translate } from '@/i18n/message'
import AppButton from '@/components/AppButton.vue'
import AppCard from '@/components/AppCard.vue'
import ChapterList from '@/components/ChapterList.vue'
import CompletionBadge from '@/components/CompletionBadge.vue'
import EmptyState from '@/components/EmptyState.vue'
import LoadingState from '@/components/LoadingState.vue'
import NovelCover from '@/components/NovelCover.vue'
import { authorLabel, countLabel, relativeTime } from '@/domain/novelFormat'
import { pageTitle } from '@/i18n'
import { formatNumber } from '@/i18n/format'
import { migrateLegacyLastRead, readingTarget } from '@/domain/reader'
import { useAuthStore } from '@/store/auth'
import { useGenresStore } from '@/store/genres'

const route = useRoute()
const auth = useAuthStore()
const genres = useGenresStore()

const novel = ref<Novel | null>(null)
const chapters = ref<PublishedChapter[]>([])
const progress = ref<ReadingProgress | null>(null)
const loading = ref(true)
const notFound = ref(false)
const errorMessage = ref<Message | null>(null)
const inLibrary = ref(false)
const libraryBusy = ref(false)
const libraryError = ref<Message | null>(null)
let requestVersion = 0

const target = computed(() => readingTarget(chapters.value, progress.value))
const lastUpdated = computed(() => relativeTime(novel.value?.latestChapterPublishedAt || novel.value?.updatedAt))

function novelId (): string {
  return String(route.params.novelId)
}

async function loadNovel (): Promise<void> {
  const version = ++requestVersion
  const id = novelId()

  loading.value = true
  notFound.value = false
  errorMessage.value = null
  libraryError.value = null
  inLibrary.value = false
  progress.value = null

  try {
    const [loadedNovel, chapterList] = await Promise.all([getNovel(id), listNovelChapters(id)])

    if (version !== requestVersion) {
      return
    }

    novel.value = loadedNovel
    chapters.value = chapterList.items || []
    inLibrary.value = loadedNovel.inLibrary === true
    progress.value = loadedNovel.progress ?? null
    pageTitle.value = loadedNovel.title
  } catch (error) {
    if (version !== requestVersion) {
      return
    }

    novel.value = null
    chapters.value = []
    notFound.value = isNovelNotFoundError(error)
    errorMessage.value = notFound.value ? null : getNovelApiError(error)
    return
  } finally {
    if (version === requestVersion) {
      loading.value = false
    }
  }

  const migrated = await migrateLegacyLastRead(auth.username, id, progress.value, saveReadingProgress)

  if (version === requestVersion) {
    progress.value = migrated
  }
}

async function toggleLibrary (): Promise<void> {
  if (!novel.value || libraryBusy.value) {
    return
  }

  const current = novel.value
  const adding = !inLibrary.value
  libraryBusy.value = true
  libraryError.value = null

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
