<template>
  <div class="space-y-6">
    <router-link :to="{ name: 'AdminNovels' }" class="inline-flex text-sm font-medium text-blue-3 hover:underline">
      ← All novels
    </router-link>

    <LoadingState v-if="isLoading" label="Loading novel…" />

    <EmptyState
      v-else-if="notFound"
      title="Novel not found"
      description="No published novel has this ID. Novels that were never published do not appear in administration."
    >
      <AppButton :to="{ name: 'AdminNovels' }" variant="secondary">Back to novels</AppButton>
    </EmptyState>

    <AppAlert v-else-if="loadError" tone="error" title="Could not load this novel">
      {{ loadError }}
      <template #actions>
        <AppButton variant="secondary" size="sm" @click="loadNovel">Try again</AppButton>
      </template>
    </AppAlert>

    <template v-else-if="novel">
      <header class="flex flex-col gap-5 sm:flex-row sm:items-end">
        <div class="w-24 shrink-0 sm:w-28">
          <NovelCover :novel="novel" />
        </div>
        <div class="min-w-0 flex-1">
          <p class="text-sm font-medium uppercase tracking-wide text-blue-3">Admin · Novel</p>
          <h1 class="mt-1 break-words text-2xl font-semibold text-gray-1 sm:text-3xl">{{ novel.title }}</h1>
          <p class="mt-1 text-gray-2">by {{ authorLabel(novel) }}</p>
          <div class="mt-3 flex flex-wrap items-center gap-2">
            <ModerationBadge :state="novel.moderation.state" />
            <CompletionBadge :status="novel.completionStatus" />
          </div>
        </div>
      </header>

      <AppAlert v-if="message" :tone="message.tone">{{ message.text }}</AppAlert>

      <div class="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div class="space-y-6">
          <!-- Moderation -->
          <AppCard>
            <h2 class="text-lg font-semibold text-gray-1">Moderation</h2>
            <p class="mt-2 text-sm text-gray-1" data-testid="moderation-summary">{{ moderationSummary(novel.moderation) }}</p>
            <div v-if="novel.moderation.state === 'taken_down'" class="mt-3 rounded-md border border-black-4 bg-black-3 px-4 py-3">
              <p class="text-xs font-semibold uppercase tracking-wide text-gray-2">Reason shown to the author</p>
              <p class="mt-1 whitespace-pre-line break-words text-sm text-gray-1">{{ novel.moderation.reason }}</p>
            </div>
            <p class="mt-3 text-sm text-gray-2">
              <template v-if="novel.moderation.state === 'taken_down'">
                Readers cannot open this novel or its chapters, and it is left out of the catalog and libraries. The author
                can still edit it but cannot publish until it is restored.
              </template>
              <template v-else>
                Taking the novel down hides it from readers at once. Favorites, reading progress, and chapters are kept,
                so restoring it brings everything back.
              </template>
            </p>
            <div class="mt-4 flex flex-wrap gap-2">
              <template v-if="novel.moderation.state === 'taken_down'">
                <AppButton id="restore-novel" :loading="busy === 'restore'" :disabled="Boolean(busy)" @click="openRestore">
                  Restore
                </AppButton>
                <AppButton id="takedown-novel" variant="secondary" :disabled="Boolean(busy)" @click="openTakedown">
                  Change reason
                </AppButton>
              </template>
              <AppButton
                v-else
                id="takedown-novel"
                variant="danger"
                :loading="busy === 'takedown'"
                :disabled="Boolean(busy)"
                @click="openTakedown"
              >
                Take down
              </AppButton>
            </div>
            <AppAlert v-if="actionError && !takedownOpen && !restoreOpen" tone="error" class="mt-4">{{ actionError }}</AppAlert>
          </AppCard>

          <!-- Chapters -->
          <AppCard :padded="false">
            <div class="px-5 pt-5">
              <h2 class="text-lg font-semibold text-gray-1">Published chapters</h2>
              <p class="mt-1 text-sm text-gray-2">Only published text is shown; drafts and unpublished edits stay private to the author.</p>
            </div>
            <EmptyState
              v-if="!novel.chapters.length"
              class="mx-5 mb-5 mt-3"
              compact
              :level="3"
              icon="list"
              title="No chapters are published right now"
              description="The author has unpublished or deleted every chapter. Readers cannot open this novel until one is published again."
            />
            <ol v-else class="mt-3 divide-y divide-black-4 border-t border-black-4">
              <li v-for="chapter in novel.chapters" :key="chapter.chapterId">
                <router-link
                  :to="{ name: 'AdminNovelChapter', params: { novelId: String(novel.id), chapterId: chapter.chapterId } }"
                  class="flex items-baseline gap-3 px-5 py-3 transition hover:bg-black-3"
                >
                  <span class="w-8 shrink-0 text-right text-sm tabular-nums text-gray-2">{{ chapter.number }}</span>
                  <span class="min-w-0 flex-1 truncate text-gray-1">{{ chapter.title }}</span>
                  <time
                    v-if="chapter.publishedAt"
                    :datetime="chapter.publishedAt"
                    class="hidden shrink-0 text-xs text-gray-2 sm:inline"
                  >
                    {{ formatDate(chapter.publishedAt) }}
                  </time>
                </router-link>
              </li>
            </ol>
          </AppCard>
        </div>

        <!-- Details -->
        <AppCard>
          <h2 class="text-lg font-semibold text-gray-1">Details</h2>
          <dl class="mt-3 space-y-3 text-sm">
            <div>
              <dt class="text-gray-2">Novel ID</dt>
              <dd class="break-all text-gray-1">{{ novel.id }}</dd>
            </div>
            <div>
              <dt class="text-gray-2">Author ID</dt>
              <dd class="break-all text-gray-1">{{ novel.authorId || '—' }}</dd>
            </div>
            <div v-if="novel.isbn">
              <dt class="text-gray-2">ISBN</dt>
              <dd class="text-gray-1">{{ novel.isbn }}</dd>
            </div>
            <div>
              <dt class="text-gray-2">Genres</dt>
              <dd class="text-gray-1">{{ genreNames || '—' }}</dd>
            </div>
            <div v-if="novel.tags?.length">
              <dt class="text-gray-2">Tags</dt>
              <dd class="text-gray-1">{{ novel.tags.join(', ') }}</dd>
            </div>
            <div>
              <dt class="text-gray-2">Chapters and favorites</dt>
              <dd class="text-gray-1">
                {{ pluralize(novel.publishedChapterCount ?? 0, 'published chapter') }} ·
                {{ pluralize(novel.favoriteCount ?? 0, 'favorite') }}
              </dd>
            </div>
            <div v-if="novel.latestChapterPublishedAt">
              <dt class="text-gray-2">Latest chapter</dt>
              <dd class="text-gray-1">{{ formatDateTime(novel.latestChapterPublishedAt) }}</dd>
            </div>
            <div v-if="novel.createdAt">
              <dt class="text-gray-2">Created</dt>
              <dd class="text-gray-1">{{ formatDateTime(novel.createdAt) }}</dd>
            </div>
            <div v-if="novel.updatedAt">
              <dt class="text-gray-2">Last updated</dt>
              <dd class="text-gray-1">{{ formatDateTime(novel.updatedAt) }}</dd>
            </div>
          </dl>
          <div v-if="novel.synopsis" class="mt-4 border-t border-black-4 pt-4">
            <h3 class="text-sm text-gray-2">Synopsis</h3>
            <p class="mt-1 whitespace-pre-line break-words text-sm text-gray-1">{{ novel.synopsis }}</p>
          </div>
        </AppCard>
      </div>
    </template>

    <!-- Take down -->
    <AppDialog
      id="takedown-dialog"
      :open="takedownOpen"
      :title="novel?.moderation.state === 'taken_down' ? 'Change the takedown reason' : `Take down ${novel?.title || 'this novel'}?`"
      @close="closeTakedown"
    >
      <p>
        Readers lose access at once. The author sees the reason on their novel and cannot publish until an
        administrator restores it.
      </p>
      <form id="takedown-form" novalidate @submit.prevent="submitTakedown">
        <label for="takedown-reason" class="block text-sm font-medium text-gray-1">Reason</label>
        <textarea
          id="takedown-reason"
          ref="reasonInput"
          v-model="reason"
          rows="4"
          required
          class="mt-2 w-full rounded-md border bg-black-3 px-3 py-2 text-gray-1 placeholder:text-gray-2/70"
          :class="reasonError ? 'border-red-1' : 'border-black-4'"
          placeholder="For example: copied from another author's work"
          :aria-invalid="reasonError ? 'true' : undefined"
          aria-describedby="takedown-reason-count takedown-reason-error"
        />
        <div class="mt-1 flex items-start justify-between gap-3 text-xs">
          <p id="takedown-reason-error" class="text-sm text-red-1" :class="reasonError ? '' : 'sr-only'">{{ reasonError }}</p>
          <p id="takedown-reason-count" class="shrink-0 tabular-nums" :class="reasonLength > TAKEDOWN_REASON_MAX ? 'text-red-1' : 'text-gray-2'">
            {{ reasonLength }} / {{ TAKEDOWN_REASON_MAX }}
          </p>
        </div>
      </form>
      <AppAlert v-if="actionError" tone="error">{{ actionError }}</AppAlert>
      <template #actions>
        <AppButton variant="ghost" :disabled="busy === 'takedown'" @click="closeTakedown">Cancel</AppButton>
        <AppButton type="submit" form="takedown-form" variant="danger" :loading="busy === 'takedown'">
          {{ novel?.moderation.state === 'taken_down' ? 'Save reason' : 'Take down' }}
        </AppButton>
      </template>
    </AppDialog>

    <!-- Restore -->
    <AppDialog id="restore-dialog" :open="restoreOpen" :title="`Restore ${novel?.title || 'this novel'}?`" @close="closeRestore">
      <p>
        Readers can open the novel and its published chapters again, and it returns to the catalog and to readers'
        libraries. The author can publish again.
      </p>
      <AppAlert v-if="actionError" tone="error">{{ actionError }}</AppAlert>
      <template #actions>
        <AppButton variant="ghost" :disabled="busy === 'restore'" @click="closeRestore">Cancel</AppButton>
        <AppButton :loading="busy === 'restore'" @click="submitRestore">Restore</AppButton>
      </template>
    </AppDialog>
  </div>
</template>

<script setup lang="ts">
import { translate } from '@/i18n/message'
import { computed, nextTick, ref, watch } from 'vue'
import { useRoute } from 'vue-router'

import AppAlert from '@/components/AppAlert.vue'
import AppButton from '@/components/AppButton.vue'
import AppCard from '@/components/AppCard.vue'
import AppDialog from '@/components/AppDialog.vue'
import CompletionBadge from '@/components/CompletionBadge.vue'
import EmptyState from '@/components/EmptyState.vue'
import LoadingState from '@/components/LoadingState.vue'
import NovelCover from '@/components/NovelCover.vue'
import { errorStatus } from '@/api/adminUsers'
import {
  AdminGenre,
  getModeratedNovel,
  listAdminGenres,
  ModeratedNovel,
  ModeratedNovelDetail,
  restoreNovel,
  takeDownNovel
} from '@/api/moderation'
import { getApiErrorMessage } from '@/api/roleRequests'
import {
  formatDateTime,
  moderationSummary,
  TAKEDOWN_REASON_MAX,
  takedownReasonError,
  takedownReasonLength
} from '@/domain/moderation'
import { authorLabel, formatDate, genreName, pluralize } from '@/domain/novelFormat'
import ModerationBadge from './ModerationBadge.vue'

type Action = 'takedown' | 'restore'

const route = useRoute()

const novelId = computed(() => String(route.params.novelId || ''))
const novel = ref<ModeratedNovelDetail | null>(null)
const genres = ref<AdminGenre[]>([])
const isLoading = ref(false)
const loadError = ref('')
const notFound = ref(false)
const busy = ref<Action | null>(null)
const actionError = ref('')
const message = ref<{ tone: 'success' | 'info', text: string } | null>(null)

const takedownOpen = ref(false)
const restoreOpen = ref(false)
const reason = ref('')
const reasonTouched = ref(false)
const reasonInput = ref<HTMLTextAreaElement | null>(null)

const reasonLength = computed(() => takedownReasonLength(reason.value))
const reasonError = computed(() => reasonTouched.value ? takedownReasonError(reason.value) : '')
const genreNames = computed(() => (novel.value?.genres || []).map((slug) => genreName(slug, genres.value)).join(', '))

async function loadNovel (): Promise<void> {
  isLoading.value = true
  loadError.value = ''
  notFound.value = false
  message.value = null
  actionError.value = ''

  try {
    novel.value = await getModeratedNovel(novelId.value)
  } catch (error) {
    novel.value = null

    if (errorStatus(error) === 404) {
      notFound.value = true
    } else {
      loadError.value = translate(getApiErrorMessage(error, 'The novel is unavailable right now.'))
    }
  } finally {
    isLoading.value = false
  }
}

/** Genre names for the details; slugs are shown in words when this fails. */
async function loadGenres (): Promise<void> {
  try {
    genres.value = (await listAdminGenres()).items || []
  } catch {
    genres.value = []
  }
}

function actionErrorMessage (error: unknown, fallback: string): string {
  return errorStatus(error) === 404
    ? 'This novel is no longer available to administrators. Reload the list.'
    : translate(getApiErrorMessage(error, fallback))
}

/** Keeps the loaded chapters and takes everything else from the server. */
function applyServerNovel (updated: ModeratedNovel): void {
  if (novel.value) {
    novel.value = { ...novel.value, ...updated, chapters: novel.value.chapters }
  }
}

async function openTakedown (): Promise<void> {
  actionError.value = ''
  reason.value = novel.value?.moderation.reason || ''
  reasonTouched.value = false
  takedownOpen.value = true
  await nextTick()
  reasonInput.value?.focus()
}

function closeTakedown (): void {
  if (busy.value !== 'takedown') {
    takedownOpen.value = false
    actionError.value = ''
  }
}

async function submitTakedown (): Promise<void> {
  reasonTouched.value = true

  if (takedownReasonError(reason.value) || busy.value || !novel.value) {
    reasonInput.value?.focus()
    return
  }

  const wasTakenDown = novel.value.moderation.state === 'taken_down'
  busy.value = 'takedown'
  actionError.value = ''
  message.value = null

  try {
    applyServerNovel(await takeDownNovel(novelId.value, reason.value.trim()))
    takedownOpen.value = false
    message.value = {
      tone: 'success',
      text: wasTakenDown ? 'The takedown reason was updated.' : 'The novel is taken down. Readers can no longer open it.'
    }
  } catch (error) {
    actionError.value = actionErrorMessage(error, 'The novel could not be taken down.')
  } finally {
    busy.value = null
  }
}

function openRestore (): void {
  actionError.value = ''
  restoreOpen.value = true
}

function closeRestore (): void {
  if (busy.value !== 'restore') {
    restoreOpen.value = false
    actionError.value = ''
  }
}

async function submitRestore (): Promise<void> {
  if (busy.value || !novel.value) {
    return
  }

  busy.value = 'restore'
  actionError.value = ''
  message.value = null

  try {
    applyServerNovel(await restoreNovel(novelId.value))
    restoreOpen.value = false
    message.value = { tone: 'success', text: 'The novel is restored. Readers can open it again.' }
  } catch (error) {
    actionError.value = actionErrorMessage(error, 'The novel could not be restored.')
  } finally {
    busy.value = null
  }
}

watch(novelId, () => {
  if (route.name === 'AdminNovel') {
    takedownOpen.value = false
    restoreOpen.value = false
    loadNovel()
  }
}, { immediate: true })

loadGenres()
</script>
