<template>
  <div class="space-y-6">
    <PageHeader eyebrow="Library" title="Your library" description="Novels you added to your library, where you are in each, and what is new." />

    <AppAlert v-if="removed" tone="info">
      Removed “{{ removed.novel.title }}” from your library.
      <template #actions>
        <AppButton variant="secondary" size="sm" :loading="undoing" @click="undoRemove">Undo</AppButton>
      </template>
    </AppAlert>

    <AppAlert v-if="actionError" tone="error">{{ actionError }}</AppAlert>

    <ul v-if="loading" class="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-label="Loading your library" aria-busy="true">
      <li v-for="index in 3" :key="index" class="flex animate-pulse gap-4 rounded-lg border border-black-4 bg-black-2 p-4" aria-hidden="true">
        <div class="aspect-[2/3] w-24 shrink-0 rounded-md bg-black-3" />
        <div class="flex-1 space-y-2">
          <div class="h-4 w-3/4 rounded bg-black-3" />
          <div class="h-3 w-1/2 rounded bg-black-3" />
        </div>
      </li>
    </ul>

    <AppAlert v-else-if="errorMessage" tone="error" title="Unable to load your library">
      {{ errorMessage }}
      <template #actions>
        <AppButton variant="danger" size="sm" @click="loadLibrary">Try again</AppButton>
      </template>
    </AppAlert>

    <EmptyState
      v-else-if="!items.length"
      icon="book"
      title="Your library is empty"
      description="Open a novel and choose “Add to library” to keep it here."
    >
      <AppButton :to="{ name: 'Novels' }">Browse novels</AppButton>
    </EmptyState>

    <ul v-else class="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-label="Novels in your library">
      <li v-for="item in items" :key="item.novel.id">
        <article class="flex h-full gap-4 rounded-lg border border-black-4 bg-black-2 p-4">
          <router-link :to="{ name: 'Novel', params: { novelId: item.novel.id } }" class="w-24 shrink-0 self-start" tabindex="-1" aria-hidden="true">
            <NovelCover :novel="item.novel" />
          </router-link>
          <div class="flex min-w-0 flex-1 flex-col">
            <p v-if="reading[item.novel.id]?.hasNewChapter" class="mb-1">
              <span class="inline-flex items-center rounded-full bg-blue-2/15 px-2 py-0.5 text-xs font-semibold text-blue-3">New chapter</span>
            </p>
            <h2 class="text-base font-semibold leading-snug text-gray-1">
              <router-link :to="{ name: 'Novel', params: { novelId: item.novel.id } }" class="hover:text-blue-3">
                {{ item.novel.title }}
              </router-link>
            </h2>
            <p class="mt-0.5 truncate text-sm text-gray-2">{{ authorLabel(item.novel) }}</p>
            <div class="mt-2 flex flex-wrap items-center gap-2 text-xs text-gray-2">
              <CompletionBadge :status="item.novel.completionStatus" />
              <span>{{ pluralize(item.novel.publishedChapterCount || 0, 'chapter') }}</span>
            </div>
            <p class="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-gray-2">
              <template v-if="item.progress">
                <span>Read up to chapter {{ item.progress.chapterNumber }}<template v-if="item.latestChapter"> of {{ item.latestChapter.number }}</template></span>
                <span
                  v-if="reading[item.novel.id]?.unread"
                  class="rounded-full bg-black-3 px-2 py-0.5 font-semibold text-gray-1"
                >
                  {{ pluralize(reading[item.novel.id]?.unread || 0, 'unread chapter') }}
                </span>
                <span v-else>· Caught up</span>
              </template>
              <template v-else>
                <span>Not started</span>
              </template>
            </p>
            <p v-if="item.latestChapter" class="mt-1 truncate text-xs text-gray-2">
              Latest: Chapter {{ item.latestChapter.number }} · {{ item.latestChapter.title }}<template v-if="relativeTime(item.latestChapter.publishedAt)"> · {{ relativeTime(item.latestChapter.publishedAt) }}</template>
            </p>

            <div class="mt-auto flex flex-wrap gap-2 pt-3">
              <AppButton
                v-if="item.progress"
                size="sm"
                :to="{ name: 'NovelChapter', params: { novelId: item.novel.id, chapterId: item.progress.chapterId } }"
              >
                Continue reading
              </AppButton>
              <AppButton v-else size="sm" :to="{ name: 'Novel', params: { novelId: item.novel.id } }">
                View novel
              </AppButton>
              <AppButton
                variant="ghost"
                size="sm"
                :loading="removingNovelId === item.novel.id"
                :disabled="Boolean(removingNovelId)"
                @click="remove(item)"
              >
                Remove from library
              </AppButton>
            </div>
          </div>
        </article>
      </li>
    </ul>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'

import {
  addToLibrary,
  getLibraryAddError,
  getLibraryApiError,
  getLibraryRemovalError,
  LibraryItem,
  listLibrary,
  removeFromLibrary
} from '@/api/library'
import AppAlert from '@/components/AppAlert.vue'
import AppButton from '@/components/AppButton.vue'
import CompletionBadge from '@/components/CompletionBadge.vue'
import EmptyState from '@/components/EmptyState.vue'
import NovelCover from '@/components/NovelCover.vue'
import PageHeader from '@/components/PageHeader.vue'
import { saveReadingProgress } from '@/api/novels'
import { authorLabel, pluralize, relativeTime } from '@/domain/novelFormat'
import { legacyMigrations, LibraryReading, libraryReading, migrateLegacyLastRead } from '@/domain/reader'
import { useAuthStore } from '@/store/auth'

const auth = useAuthStore()

const items = ref<LibraryItem[]>([])
const loading = ref(true)
const errorMessage = ref('')
const actionError = ref('')
const removingNovelId = ref<string | number | null>(null)
const removed = ref<{ item: LibraryItem, index: number, novel: LibraryItem['novel'] } | null>(null)
const undoing = ref(false)

/** Progress, unread count, and "New chapter" for each card, from the server. */
const reading = computed(() => {
  const result: Record<string, LibraryReading> = {}
  items.value.forEach((item) => {
    result[String(item.novel.id)] = libraryReading(item)
  })
  return result
})

/**
 * Moves last-read chapters stored in this browser by the older reader to the
 * server for novels without server progress, and deletes them where the
 * server already has progress. Returns true when any moved, so the library is
 * loaded again with fresh unread counts.
 */
async function migrateLegacyProgress (list: LibraryItem[]): Promise<boolean> {
  const pending = legacyMigrations(auth.username, list)
  const results = await Promise.all(
    pending.map(({ novelId, progress }) => migrateLegacyLastRead(auth.username, novelId, progress, saveReadingProgress)
      .then((result) => !progress && Boolean(result)))
  )
  return results.some(Boolean)
}

async function loadLibrary (): Promise<void> {
  loading.value = true
  errorMessage.value = ''

  try {
    const library = await listLibrary()
    items.value = library.items || []

    if (await migrateLegacyProgress(items.value)) {
      try {
        items.value = (await listLibrary()).items || []
      } catch {
        // Keep the first answer; the next visit shows the moved progress.
      }
    }
  } catch (error) {
    items.value = []
    errorMessage.value = getLibraryApiError(error)
  } finally {
    loading.value = false
  }
}

async function remove (item: LibraryItem): Promise<void> {
  if (removingNovelId.value) {
    return
  }

  removingNovelId.value = item.novel.id
  actionError.value = ''

  try {
    await removeFromLibrary(item.novel.id)
    const index = items.value.findIndex((entry) => entry.novel.id === item.novel.id)
    items.value = items.value.filter((entry) => entry.novel.id !== item.novel.id)
    removed.value = { item, index, novel: item.novel }
  } catch (error) {
    actionError.value = getLibraryRemovalError(error)
  } finally {
    removingNovelId.value = null
  }
}

async function undoRemove (): Promise<void> {
  const last = removed.value

  if (!last || undoing.value) {
    return
  }

  undoing.value = true
  actionError.value = ''

  try {
    await addToLibrary(last.novel.id)
    const next = items.value.slice()
    next.splice(Math.min(Math.max(last.index, 0), next.length), 0, last.item)
    items.value = next
    removed.value = null
  } catch (error) {
    actionError.value = getLibraryAddError(error)
  } finally {
    undoing.value = false
  }
}

onMounted(loadLibrary)
</script>
