<template>
  <div class="mx-auto max-w-6xl space-y-6">
    <router-link :to="{ name: 'Writing' }" class="inline-flex rounded text-sm font-medium text-blue-3 hover:text-blue-2">
      ← {{ $t('nav.myNovels') }}
    </router-link>

    <LoadingState v-if="loading" :label="$t('novelPage.loading')" />

    <AppAlert v-else-if="loadError" tone="error" :title="forbidden ? $t('dashboard.forbiddenTitle') : $t('novelPage.loadFailedTitle')">
      {{ forbidden ? $t('dashboard.forbidden') : translate(loadError) }}
      <template #actions>
        <AppButton v-if="!forbidden" variant="danger" size="sm" @click="load">{{ $t('common.tryAgain') }}</AppButton>
        <AppButton variant="secondary" size="sm" :to="{ name: 'Writing' }">{{ $t('nav.myNovels') }}</AppButton>
      </template>
    </AppAlert>

    <template v-else-if="novel">
      <header class="flex flex-col gap-5 sm:flex-row sm:items-end">
        <div class="w-24 shrink-0 sm:w-28">
          <NovelCover :novel="novel" owner />
        </div>
        <div class="min-w-0 flex-1">
          <div class="flex flex-wrap items-center gap-2">
            <span
              class="rounded-full px-2 py-0.5 text-xs font-medium"
              :class="isPublishedNovel(novel) ? 'bg-green-1/15 text-green-1' : 'bg-black-3 text-gray-2'"
            >
              {{ novelStatusLabel(novel) }}
            </span>
            <span v-if="takenDown" class="rounded-full bg-red-1/15 px-2 py-0.5 text-xs font-medium text-red-1">{{ $t('moderationState.taken_down') }}</span>
            <CompletionBadge :status="novel.completionStatus" />
          </div>
          <h1 class="mt-2 break-words text-2xl font-semibold text-gray-1 sm:text-3xl">{{ novel.title }}</h1>
          <p class="mt-1 text-sm text-gray-2">
            {{ countLabel('publishedChapters', publishedCount) }} · {{ countLabel('drafts', chapters.length - publishedCount) }}
            <template v-if="novel.updatedAt"> · {{ $t('novel.updatedAgo', { time: relativeTime(novel.updatedAt) }) }}</template>
          </p>
          <p v-if="!isPublishedNovel(novel)" class="mt-1 text-sm text-gray-2">
            {{ $t('dashboard.unpublishedHint') }}
          </p>
        </div>
        <div class="flex flex-wrap gap-2">
          <AppButton
            v-if="isPublishedNovel(novel) && isReader"
            variant="secondary"
            :to="{ name: 'Novel', params: { novelId: String(novel.id) } }"
          >
            {{ $t('dashboard.viewAsReader') }}
          </AppButton>
          <AppButton size="lg" :loading="creating" @click="newChapter">{{ $t('writerHome.newChapter') }}</AppButton>
        </div>
      </header>

      <TakedownNotice v-if="novel.moderation && takenDown" :moderation="novel.moderation" />

      <div role="tablist" :aria-label="$t('dashboard.sections')" class="flex gap-1 border-b border-black-4">
        <button
          v-for="item in TABS"
          :id="`tab-${item.id}`"
          :key="item.id"
          type="button"
          role="tab"
          class="-mb-px border-b-2 px-4 py-2 text-sm font-medium transition"
          :class="tab === item.id ? 'border-blue-2 text-gray-1' : 'border-transparent text-gray-2 hover:text-gray-1'"
          :aria-selected="tab === item.id ? 'true' : 'false'"
          :aria-controls="`panel-${item.id}`"
          :tabindex="tab === item.id ? 0 : -1"
          @click="selectTab(item.id)"
          @keydown.right.prevent="selectTab(item.id === 'chapters' ? 'settings' : 'chapters', true)"
          @keydown.left.prevent="selectTab(item.id === 'chapters' ? 'settings' : 'chapters', true)"
        >
          {{ $t(item.labelKey) }}
        </button>
      </div>

      <p class="sr-only" aria-live="polite">{{ translate(announcement) }}</p>

      <!-- Chapters -->
      <section v-if="tab === 'chapters'" id="panel-chapters" role="tabpanel" aria-labelledby="tab-chapters" class="space-y-4">
        <AppAlert v-if="message" :tone="message.tone">{{ translate(message.text) }}</AppAlert>

        <EmptyState
          v-if="!chapters.length"
          icon="pen"
          :title="$t('dashboard.noChaptersTitle')"
          :description="$t('dashboard.noChapters')"
        >
          <AppButton :loading="creating" @click="newChapter">{{ $t('dashboard.writeFirst') }}</AppButton>
        </EmptyState>

        <template v-else>
          <p v-if="chapters.length > 1" class="text-sm text-gray-2">
            {{ $t('dashboard.reorderHint') }}
          </p>
          <ol class="divide-y divide-black-4 overflow-hidden rounded-lg border border-black-4 bg-black-2" :aria-label="$t('novelPage.chapters')">
            <li
              v-for="(chapter, index) in chapters"
              :key="chapter.chapterId"
              class="relative flex flex-col gap-3 p-4 transition md:flex-row md:items-center"
              :class="[
                dragIndex === index ? 'opacity-50' : '',
                dropIndex === index && dragIndex !== null && dragIndex !== index ? (dragIndex < index ? 'shadow-[inset_0_-2px_0_0_#3B82F6]' : 'shadow-[inset_0_2px_0_0_#3B82F6]') : ''
              ]"
              :draggable="!reordering"
              @dragstart="onDragStart($event, index)"
              @dragover.prevent="onDragOver(index)"
              @drop.prevent="onDrop(index)"
              @dragend="resetDrag"
            >
              <div class="flex min-w-0 flex-1 items-start gap-3">
                <span class="mt-1 hidden cursor-grab select-none text-gray-2 md:inline" aria-hidden="true" :title="$t('dashboard.dragToReorder')">⋮⋮</span>
                <span class="mt-0.5 w-8 shrink-0 text-right font-mono text-sm text-gray-2">{{ index + 1 }}</span>
                <div class="min-w-0 flex-1">
                  <div class="flex flex-wrap items-center gap-2">
                    <router-link
                      :to="editorLink(chapter)"
                      class="min-w-0 break-words rounded font-medium text-gray-1 hover:text-blue-3"
                    >
                      {{ chapter.title }}
                    </router-link>
                    <ChapterStatusBadge :chapter="chapter" />
                  </div>
                  <p class="mt-1 text-xs text-gray-2">
                    {{ countLabel('words', chapter.wordCount || 0) }}
                    · <i18n-t keypath="novel.updatedAgo">
                      <template #time>
                        <time :datetime="chapter.updatedAt" :title="formatDate(chapter.updatedAt)">{{ relativeTime(chapter.updatedAt) }}</time>
                      </template>
                    </i18n-t>
                    <template v-if="chapter.publishedAt">
                      · <i18n-t keypath="dashboard.publishedOn">
                        <template #date>
                          <time :datetime="chapter.publishedAt">{{ formatDate(chapter.publishedAt) }}</time>
                        </template>
                      </i18n-t>
                    </template>
                  </p>
                  <p v-if="rowError[chapter.chapterId]" class="mt-1 text-sm text-red-1" role="alert">{{ translate(rowError[chapter.chapterId]) }}</p>
                </div>
              </div>

              <div class="flex flex-wrap items-center gap-1 pl-11 md:pl-0">
                <AppButton size="sm" variant="secondary" :to="editorLink(chapter)">{{ $t('common.edit') }}</AppButton>
                <AppButton
                  v-if="publishActionLabel(chapter)"
                  size="sm"
                  :loading="busyChapter === chapter.chapterId"
                  :disabled="busyChapter !== null || takenDown"
                  :title="takenDown ? $t('dashboard.publishDisabled') : undefined"
                  @click="ask('publish', chapter)"
                >
                  {{ publishActionLabel(chapter) }}
                </AppButton>
                <AppButton
                  v-if="chapter.status === 'published'"
                  size="sm"
                  variant="ghost"
                  :disabled="busyChapter !== null"
                  @click="ask('unpublish', chapter)"
                >
                  {{ $t('chapterActions.unpublish') }}
                </AppButton>
                <AppButton size="sm" variant="ghost" :disabled="busyChapter !== null" @click="ask('delete', chapter)">
                  {{ $t('common.delete') }}
                </AppButton>
                <span class="ml-1 inline-flex">
                  <button
                    type="button"
                    class="inline-flex h-8 w-8 items-center justify-center rounded-l-md border border-black-4 text-gray-2 hover:bg-black-3 hover:text-gray-1 disabled:cursor-not-allowed disabled:opacity-40"
                    :disabled="index === 0 || reordering"
                    :aria-label="$t('dashboard.moveUp', { title: chapter.title })"
                    :data-move="`${chapter.chapterId}:up`"
                    @click="move(index, index - 1)"
                  >
                    <span aria-hidden="true">↑</span>
                  </button>
                  <button
                    type="button"
                    class="-ml-px inline-flex h-8 w-8 items-center justify-center rounded-r-md border border-black-4 text-gray-2 hover:bg-black-3 hover:text-gray-1 disabled:cursor-not-allowed disabled:opacity-40"
                    :disabled="index === chapters.length - 1 || reordering"
                    :aria-label="$t('dashboard.moveDown', { title: chapter.title })"
                    :data-move="`${chapter.chapterId}:down`"
                    @click="move(index, index + 1)"
                  >
                    <span aria-hidden="true">↓</span>
                  </button>
                </span>
              </div>
            </li>
          </ol>
        </template>
      </section>

      <!-- Settings -->
      <section v-else id="panel-settings" role="tabpanel" aria-labelledby="tab-settings" class="space-y-6">
        <AppCard>
          <h2 class="mb-4 text-lg font-semibold text-gray-1">{{ $t('dashboard.details') }}</h2>
          <AppAlert v-if="settingsSaved" tone="success" class="mb-4">{{ $t('dashboard.detailsSaved') }}</AppAlert>
          <AppAlert v-if="createCoverError" tone="warning" class="mb-4" :title="$t('dashboard.coverNotUploadedTitle')">
            {{ translate(createCoverError) }} {{ $t('dashboard.chooseCoverAgain') }}
          </AppAlert>
          <NovelMetadataForm
            :initial="settingsInitial"
            :submit-label="$t('common.saveChanges')"
            :busy="settingsSaving"
            :server-errors="settingsErrors"
            :general-error="settingsError"
            :preview-id="novel.id"
            :cover-novel-id="novel.id"
            :cover-image-url="novel.coverImageUrl ?? null"
            require-changes
            @submit="saveSettings"
            @dirty="onSettingsDirty"
            @cover-uploaded="onCoverChanged"
            @cover-removed="onCoverChanged(null)"
          >
            <template #secondary="{ changed, reset }">
              <AppButton v-if="changed" variant="secondary" :disabled="settingsSaving" @click="reset">{{ $t('common.discardChanges') }}</AppButton>
            </template>
          </NovelMetadataForm>
        </AppCard>

        <section class="rounded-lg border border-red-1/40 p-5" aria-labelledby="danger-zone">
          <h2 id="danger-zone" class="text-lg font-semibold text-red-1">{{ $t('dashboard.dangerZone') }}</h2>
          <p class="mt-1 text-sm text-gray-2">
            {{ $t('dashboard.dangerZoneDescription') }}
          </p>
          <AppButton class="mt-4" variant="danger" @click="openDeleteNovel">{{ $t('dashboard.deleteNovel') }}</AppButton>
        </section>
      </section>
    </template>

    <AppDialog id="chapter-confirm" :open="Boolean(pending)" :title="confirmTitle" @close="pending = null">
      <template v-if="pending?.kind === 'publish' && pending.chapter.status === 'draft'">
        <p>{{ $t('dashboard.confirm.publishDraft', { number: chapterNumber(pending.chapter) }) }}</p>
        <p v-if="novel && !isPublishedNovel(novel)">{{ $t('dashboard.confirm.publishesNovel') }}</p>
        <p>{{ $t('dashboard.confirm.keepEditing') }}</p>
      </template>
      <template v-else-if="pending?.kind === 'publish'">
        <p>{{ $t('dashboard.confirm.publishChanges') }}</p>
      </template>
      <template v-else-if="pending?.kind === 'unpublish'">
        <p>{{ $t('dashboard.confirm.unpublish') }}</p>
      </template>
      <template v-else-if="pending?.kind === 'delete'">
        <p>{{ $t('dashboard.confirm.delete') }}</p>
        <p v-if="pending.chapter.status === 'published'">{{ $t('dashboard.confirm.deletePublished') }}</p>
      </template>
      <template #actions>
        <AppButton variant="secondary" @click="pending = null">{{ $t('common.cancel') }}</AppButton>
        <AppButton :variant="pending?.kind === 'publish' ? 'primary' : 'danger'" @click="confirmPending">{{ confirmLabel }}</AppButton>
      </template>
    </AppDialog>

    <AppDialog id="novel-delete" :open="deleteNovelOpen" :title="$t('dashboard.deleteNovelTitle')" @close="deleteNovelOpen = false">
      <i18n-t keypath="dashboard.deleteNovelDescription" tag="p">
        <template #title>
          <strong class="text-gray-1">{{ novel?.title }}</strong>
        </template>
        <template #chapters>{{ countLabel('chapters', chapters.length) }}</template>
      </i18n-t>
      <div>
        <label for="delete-confirm" class="block text-sm font-medium text-gray-2">{{ $t('dashboard.typeTitle') }}</label>
        <input
          id="delete-confirm"
          v-model="deleteConfirmText"
          class="mt-2 w-full rounded-md border border-black-4 bg-black-3 px-3 py-2 text-gray-1"
          autocomplete="off"
          @keydown.enter.prevent="deleteNovel"
        >
      </div>
      <AppAlert v-if="deleteNovelError" tone="error">{{ translate(deleteNovelError) }}</AppAlert>
      <template #actions>
        <AppButton variant="secondary" :disabled="deletingNovel" @click="deleteNovelOpen = false">{{ $t('common.cancel') }}</AppButton>
        <AppButton variant="danger" :loading="deletingNovel" :disabled="!deleteConfirmed || deletingNovel" @click="deleteNovel">
          {{ $t('dashboard.deleteNovel') }}
        </AppButton>
      </template>
    </AppDialog>
  </div>
</template>

<script setup lang="ts">
import { isMessage, msg, Text, translate } from '@/i18n/message'
import { storeToRefs } from 'pinia'
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'

import {
  createManuscriptChapter,
  deleteManuscript,
  deleteManuscriptChapter,
  getChapterApiError,
  getFieldError,
  isDuplicateIsbnError,
  getManuscript,
  getManuscriptApiError,
  isConflictError,
  isNovelForbiddenError,
  listManuscriptChapters,
  ManuscriptChapter,
  Novel,
  publishManuscriptChapter,
  reorderManuscriptChapters,
  unpublishManuscriptChapter,
  updateManuscript
} from '@/api/novels'
import AppAlert from '@/components/AppAlert.vue'
import AppButton from '@/components/AppButton.vue'
import AppCard from '@/components/AppCard.vue'
import AppDialog from '@/components/AppDialog.vue'
import ChapterStatusBadge from '@/components/ChapterStatusBadge.vue'
import CompletionBadge from '@/components/CompletionBadge.vue'
import EmptyState from '@/components/EmptyState.vue'
import LoadingState from '@/components/LoadingState.vue'
import NovelCover from '@/components/NovelCover.vue'
import NovelMetadataForm from '@/components/NovelMetadataForm.vue'
import TakedownNotice from '@/components/TakedownNotice.vue'
import {
  chaptersAfterReorder,
  emptyNovelForm,
  isPublishedNovel,
  moveItem,
  NovelForm,
  NovelFormErrors,
  novelFormField,
  novelFormFrom,
  novelStatusLabel,
  publishActionLabel,
  renumberChapters,
  sortByDisplayOrder,
  updateNovelPayload
} from '@/domain/manuscripts'
import { isTakenDown } from '@/domain/moderation'
import { countLabel, formatDate, relativeTime } from '@/domain/novelFormat'
import { useAuthStore } from '@/store/auth'

type Tab = 'chapters' | 'settings'
type PendingKind = 'publish' | 'unpublish' | 'delete'

const TABS: { id: Tab, labelKey: string }[] = [
  { id: 'chapters', labelKey: 'novelPage.chapters' },
  { id: 'settings', labelKey: 'writerHome.settings' }
]

const route = useRoute()
const router = useRouter()
const { t } = useI18n()
const { isReader } = storeToRefs(useAuthStore())

const novelId = computed(() => String(route.params.novelId))
const tab = computed<Tab>(() => (route.query.tab === 'settings' ? 'settings' : 'chapters'))

const novel = ref<Novel | null>(null)
const chapters = ref<ManuscriptChapter[]>([])
const loading = ref(true)
const loadError = ref<Text>('')
const forbidden = ref(false)
const creating = ref(false)
const message = ref<{ tone: 'success' | 'error', text: Text } | null>(null)
const announcement = ref<Text>('')
const rowError = reactive<Record<string, Text>>({})
const busyChapter = ref<string | null>(null)
const pending = ref<{ kind: PendingKind, chapter: ManuscriptChapter } | null>(null)

const takenDown = computed(() => isTakenDown(novel.value))
const publishedCount = computed(() => chapters.value.filter((chapter) => chapter.status === 'published').length)

function editorLink (chapter: ManuscriptChapter) {
  return { name: 'WritingChapter', params: { novelId: novelId.value, chapterId: chapter.chapterId } }
}

function chapterNumber (chapter: ManuscriptChapter): number {
  return chapters.value.findIndex((item) => item.chapterId === chapter.chapterId) + 1
}

async function load (): Promise<void> {
  loading.value = true
  loadError.value = ''
  forbidden.value = false

  try {
    const [loadedNovel, list] = await Promise.all([getManuscript(novelId.value), listManuscriptChapters(novelId.value)])
    novel.value = loadedNovel
    chapters.value = sortByDisplayOrder(list.items || [])
  } catch (error) {
    novel.value = null
    forbidden.value = isNovelForbiddenError(error)
    loadError.value = getManuscriptApiError(error)
  } finally {
    loading.value = false
  }
}

async function refreshNovel (): Promise<void> {
  try {
    novel.value = await getManuscript(novelId.value)
  } catch {
    // The header keeps the previous figures.
  }
}

function selectTab (id: Tab, focus = false): void {
  if (tab.value === 'settings' && id !== 'settings' && settingsDirty.value) {
    if (!window.confirm(t('dashboard.confirmLeave'))) {
      return
    }

    settingsDirty.value = false
  }

  router.replace({ query: { ...route.query, tab: id === 'chapters' ? undefined : id } })

  if (focus) {
    document.getElementById(`tab-${id}`)?.focus()
  }
}

async function newChapter (): Promise<void> {
  creating.value = true
  message.value = null

  try {
    const chapter = await createManuscriptChapter(novelId.value)
    await router.push(editorLink(chapter))
  } catch (error) {
    message.value = { tone: 'error', text: getChapterApiError(error, 'writerHome.errors.createChapter') }
    selectTab('chapters')
  } finally {
    creating.value = false
  }
}

/* Reorder: optimistic, rolled back when the service refuses. */

const reordering = ref(false)
const dragIndex = ref<number | null>(null)
const dropIndex = ref<number | null>(null)

async function move (from: number, to: number): Promise<void> {
  if (reordering.value || to < 0 || to >= chapters.value.length || from === to) {
    return
  }

  const previous = chapters.value
  const moved = previous[from]
  const next = renumberChapters(moveItem(previous, from, to))
  chapters.value = next
  reordering.value = true
  message.value = null

  try {
    const result = await reorderManuscriptChapters(novelId.value, next.map((chapter) => chapter.chapterId))
    chapters.value = chaptersAfterReorder(result, next)
    announcement.value = msg('dashboard.moved', { title: moved.title, position: to + 1 })
  } catch (error) {
    chapters.value = previous
    message.value = { tone: 'error', text: msg('dashboard.reorderFailed', { reason: getChapterApiError(error, 'dashboard.errors.reorder') }) }
    announcement.value = msg('dashboard.reorderFailedShort')
  } finally {
    reordering.value = false
  }

  // Keep keyboard focus on the moved chapter's arrow button.
  const direction = to < from ? 'up' : 'down'
  const button = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-move]'))
    .find((element) => element.dataset.move === `${moved.chapterId}:${direction}`)

  if (button && !button.disabled) {
    button.focus()
  }
}

function onDragStart (event: DragEvent, index: number): void {
  dragIndex.value = index
  event.dataTransfer?.setData('text/plain', chapters.value[index].chapterId)
  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = 'move'
  }
}

function onDragOver (index: number): void {
  if (dragIndex.value !== null) {
    dropIndex.value = index
  }
}

function onDrop (index: number): void {
  const from = dragIndex.value
  resetDrag()

  if (from !== null) {
    move(from, index)
  }
}

function resetDrag (): void {
  dragIndex.value = null
  dropIndex.value = null
}

/* Publish, unpublish, delete */

const confirmTitle = computed(() => {
  const value = pending.value

  if (!value) {
    return ''
  }

  const title = value.chapter.title

  if (value.kind === 'publish') {
    return value.chapter.status === 'draft' ? t('dashboard.confirm.publishTitle', { title }) : t('dashboard.confirm.publishChangesTitle', { title })
  }

  return value.kind === 'unpublish' ? t('dashboard.confirm.unpublishTitle', { title }) : t('dashboard.confirm.deleteTitle', { title })
})

const confirmLabel = computed(() => {
  if (pending.value?.kind === 'publish') {
    return publishActionLabel(pending.value.chapter) || t('chapterActions.publish')
  }

  return pending.value?.kind === 'unpublish' ? t('chapterActions.unpublish') : t('dashboard.deleteChapter')
})

function ask (kind: PendingKind, chapter: ManuscriptChapter): void {
  rowError[chapter.chapterId] = ''
  pending.value = { kind, chapter }
}

function replaceChapter (updated: ManuscriptChapter): void {
  chapters.value = chapters.value.map((chapter) => (chapter.chapterId === updated.chapterId ? { ...chapter, ...updated } : chapter))
}

function publishError (error: unknown): Text {
  const field = getFieldError(error)?.field

  if (isConflictError(error)) {
    return msg('dashboard.errors.publishTakenDown')
  }

  if (field === 'body') {
    return msg('dashboard.errors.publishEmpty')
  }

  if (field === 'title') {
    return msg('dashboard.errors.publishUntitled')
  }

  return getChapterApiError(error, 'dashboard.errors.publish')
}

async function confirmPending (): Promise<void> {
  const value = pending.value

  if (!value) {
    return
  }

  pending.value = null
  busyChapter.value = value.chapter.chapterId
  message.value = null

  try {
    if (value.kind === 'publish') {
      replaceChapter(await publishManuscriptChapter(novelId.value, value.chapter.chapterId))
      message.value = { tone: 'success', text: msg('dashboard.published', { title: value.chapter.title }) }
    } else if (value.kind === 'unpublish') {
      replaceChapter(await unpublishManuscriptChapter(novelId.value, value.chapter.chapterId))
      message.value = { tone: 'success', text: msg('dashboard.unpublished', { title: value.chapter.title }) }
    } else {
      await deleteManuscriptChapter(novelId.value, value.chapter.chapterId)
      chapters.value = renumberChapters(chapters.value.filter((chapter) => chapter.chapterId !== value.chapter.chapterId))
      message.value = { tone: 'success', text: msg('dashboard.deleted', { title: value.chapter.title }) }
    }

    refreshNovel()
  } catch (error) {
    rowError[value.chapter.chapterId] = value.kind === 'publish'
      ? publishError(error)
      : getChapterApiError(error, `dashboard.errors.${value.kind}`)

    if (value.kind === 'publish' && isConflictError(error)) {
      // An administrator may have taken the novel down since it was loaded;
      // reloading shows the notice and disables publishing.
      refreshNovel()
    }
  } finally {
    busyChapter.value = null
  }
}

/* Settings */

const settingsInitial = ref<NovelForm>(emptyNovelForm())
const settingsSaving = ref(false)
const settingsSaved = ref(false)
const settingsErrors = ref<NovelFormErrors>({})
const settingsError = ref<Text>('')
const settingsDirty = ref(false)

watch(novel, (value) => {
  if (!value) {
    return
  }

  // Keep unsaved form edits when only the cover changed.
  const next = novelFormFrom(value)
  if (JSON.stringify(next) !== JSON.stringify(settingsInitial.value)) {
    settingsInitial.value = next
  }
})

/** Set by the create page when the novel was created but its cover upload failed. */
const createCoverError = ref<Text>(takeCreateCoverError())

/** The upload failure the create page passed along: a message or plain text. */
function takeCreateCoverError (): Text {
  const state = typeof window === 'undefined' ? null : window.history.state as Record<string, unknown> | null
  const coverError = state?.coverError

  if (!state || !(typeof coverError === 'string' || isMessage(coverError))) {
    return ''
  }

  // Show it once: not again after a reload.
  window.history.replaceState({ ...state, coverError: undefined }, '')
  return coverError
}

/** An upload returns the manuscript; a removal returns nothing. */
function onCoverChanged (updated: Novel | null): void {
  createCoverError.value = ''

  if (!novel.value) {
    return
  }

  novel.value = updated
    ? { ...novel.value, coverImageUrl: updated.coverImageUrl ?? null, updatedAt: updated.updatedAt ?? novel.value.updatedAt }
    : { ...novel.value, coverImageUrl: null }
}

function onSettingsDirty (dirty: boolean): void {
  settingsDirty.value = dirty
  if (dirty) {
    settingsSaved.value = false
  }
}

async function saveSettings (form: NovelForm): Promise<void> {
  const payload = updateNovelPayload(form, settingsInitial.value)

  if (!Object.keys(payload).length) {
    return
  }

  settingsSaving.value = true
  settingsErrors.value = {}
  settingsError.value = ''
  settingsSaved.value = false

  try {
    novel.value = await updateManuscript(novelId.value, payload)
    settingsSaved.value = true
  } catch (error) {
    const fieldError = getFieldError(error)
    const field = fieldError && novelFormField(fieldError.field)

    if (fieldError && field) {
      settingsErrors.value = { [field]: fieldError.message }
    } else if (isDuplicateIsbnError(error)) {
      settingsErrors.value = { isbn: msg('novelErrors.duplicateIsbn') }
    } else {
      settingsError.value = getManuscriptApiError(error, 'dashboard.errors.saveDetails')
    }
  } finally {
    settingsSaving.value = false
  }
}

const deleteNovelOpen = ref(false)
const deleteConfirmText = ref('')
const deletingNovel = ref(false)
const deleteNovelError = ref<Text>('')
const deleteConfirmed = computed(() => Boolean(novel.value) && deleteConfirmText.value.trim() === novel.value!.title.trim())

function openDeleteNovel (): void {
  deleteConfirmText.value = ''
  deleteNovelError.value = ''
  deleteNovelOpen.value = true
}

async function deleteNovel (): Promise<void> {
  if (!deleteConfirmed.value || deletingNovel.value) {
    return
  }

  deletingNovel.value = true
  deleteNovelError.value = ''

  try {
    await deleteManuscript(novelId.value)
    settingsDirty.value = false
    deleteNovelOpen.value = false
    await router.push({ name: 'Writing' })
  } catch (error) {
    deleteNovelError.value = getManuscriptApiError(error, 'dashboard.errors.deleteNovel')
  } finally {
    deletingNovel.value = false
  }
}

onBeforeRouteLeave(() => {
  if (!settingsDirty.value || tab.value !== 'settings') {
    return true
  }

  return window.confirm(t('dashboard.confirmLeave'))
})

watch(novelId, () => {
  message.value = null
  load()
}, { immediate: true })
</script>
