<template>
  <div class="mx-auto max-w-6xl space-y-6">
    <router-link :to="{ name: 'Writing' }" class="inline-flex rounded text-sm font-medium text-blue-3 hover:text-blue-2">
      ← My novels
    </router-link>

    <LoadingState v-if="loading" label="Loading novel…" />

    <AppAlert v-else-if="loadError" tone="error" :title="forbidden ? 'You cannot edit this novel' : 'Unable to open this novel'">
      {{ forbidden ? 'Writers can edit only the novels they created.' : loadError }}
      <template #actions>
        <AppButton v-if="!forbidden" variant="danger" size="sm" @click="load">Try again</AppButton>
        <AppButton variant="secondary" size="sm" :to="{ name: 'Writing' }">My novels</AppButton>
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
            <span v-if="takenDown" class="rounded-full bg-red-1/15 px-2 py-0.5 text-xs font-medium text-red-1">Taken down</span>
            <CompletionBadge :status="novel.completionStatus" />
          </div>
          <h1 class="mt-2 break-words text-2xl font-semibold text-gray-1 sm:text-3xl">{{ novel.title }}</h1>
          <p class="mt-1 text-sm text-gray-2">
            {{ pluralize(publishedCount, 'published chapter') }} · {{ pluralize(chapters.length - publishedCount, 'draft') }}
            <template v-if="novel.updatedAt"> · Updated {{ relativeTime(novel.updatedAt) }}</template>
          </p>
          <p v-if="!isPublishedNovel(novel)" class="mt-1 text-sm text-gray-2">
            Readers see this novel once you publish its first chapter.
          </p>
        </div>
        <div class="flex flex-wrap gap-2">
          <AppButton
            v-if="isPublishedNovel(novel) && isReader"
            variant="secondary"
            :to="{ name: 'Novel', params: { novelId: String(novel.id) } }"
          >
            View as reader
          </AppButton>
          <AppButton size="lg" :loading="creating" @click="newChapter">New chapter</AppButton>
        </div>
      </header>

      <TakedownNotice v-if="novel.moderation && takenDown" :moderation="novel.moderation" />

      <div role="tablist" aria-label="Novel sections" class="flex gap-1 border-b border-black-4">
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
          {{ item.label }}
        </button>
      </div>

      <p class="sr-only" aria-live="polite">{{ announcement }}</p>

      <!-- Chapters -->
      <section v-if="tab === 'chapters'" id="panel-chapters" role="tabpanel" aria-labelledby="tab-chapters" class="space-y-4">
        <AppAlert v-if="message" :tone="message.tone">{{ message.text }}</AppAlert>

        <EmptyState
          v-if="!chapters.length"
          icon="pen"
          title="No chapters yet"
          description="A new chapter opens straight in the editor. It stays a private draft until you publish it."
        >
          <AppButton :loading="creating" @click="newChapter">Write the first chapter</AppButton>
        </EmptyState>

        <template v-else>
          <p v-if="chapters.length > 1" class="text-sm text-gray-2">
            Drag chapters to reorder them, or use the arrow buttons. Readers see the new order at once.
          </p>
          <ol class="divide-y divide-black-4 overflow-hidden rounded-lg border border-black-4 bg-black-2" aria-label="Chapters">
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
                <span class="mt-1 hidden cursor-grab select-none text-gray-2 md:inline" aria-hidden="true" title="Drag to reorder">⋮⋮</span>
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
                    {{ pluralize(chapter.wordCount || 0, 'word') }}
                    · Updated <time :datetime="chapter.updatedAt" :title="formatDate(chapter.updatedAt)">{{ relativeTime(chapter.updatedAt) }}</time>
                    <template v-if="chapter.publishedAt">
                      · Published <time :datetime="chapter.publishedAt">{{ formatDate(chapter.publishedAt) }}</time>
                    </template>
                  </p>
                  <p v-if="rowError[chapter.chapterId]" class="mt-1 text-sm text-red-1" role="alert">{{ rowError[chapter.chapterId] }}</p>
                </div>
              </div>

              <div class="flex flex-wrap items-center gap-1 pl-11 md:pl-0">
                <AppButton size="sm" variant="secondary" :to="editorLink(chapter)">Edit</AppButton>
                <AppButton
                  v-if="publishActionLabel(chapter)"
                  size="sm"
                  :loading="busyChapter === chapter.chapterId"
                  :disabled="busyChapter !== null || takenDown"
                  :title="takenDown ? 'Publishing is disabled while the novel is taken down' : undefined"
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
                  Unpublish
                </AppButton>
                <AppButton size="sm" variant="ghost" :disabled="busyChapter !== null" @click="ask('delete', chapter)">
                  Delete
                </AppButton>
                <span class="ml-1 inline-flex">
                  <button
                    type="button"
                    class="inline-flex h-8 w-8 items-center justify-center rounded-l-md border border-black-4 text-gray-2 hover:bg-black-3 hover:text-gray-1 disabled:cursor-not-allowed disabled:opacity-40"
                    :disabled="index === 0 || reordering"
                    :aria-label="`Move “${chapter.title}” up`"
                    :data-move="`${chapter.chapterId}:up`"
                    @click="move(index, index - 1)"
                  >
                    <span aria-hidden="true">↑</span>
                  </button>
                  <button
                    type="button"
                    class="-ml-px inline-flex h-8 w-8 items-center justify-center rounded-r-md border border-black-4 text-gray-2 hover:bg-black-3 hover:text-gray-1 disabled:cursor-not-allowed disabled:opacity-40"
                    :disabled="index === chapters.length - 1 || reordering"
                    :aria-label="`Move “${chapter.title}” down`"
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
          <h2 class="mb-4 text-lg font-semibold text-gray-1">Novel details</h2>
          <AppAlert v-if="settingsSaved" tone="success" class="mb-4">Novel details saved. Readers see the changes at once.</AppAlert>
          <AppAlert v-if="createCoverError" tone="warning" class="mb-4" title="The novel was created, but its cover was not uploaded">
            {{ createCoverError }} Choose the image again below.
          </AppAlert>
          <NovelMetadataForm
            :initial="settingsInitial"
            submit-label="Save changes"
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
              <AppButton v-if="changed" variant="secondary" :disabled="settingsSaving" @click="reset">Discard changes</AppButton>
            </template>
          </NovelMetadataForm>
        </AppCard>

        <section class="rounded-lg border border-red-1/40 p-5" aria-labelledby="danger-zone">
          <h2 id="danger-zone" class="text-lg font-semibold text-red-1">Danger zone</h2>
          <p class="mt-1 text-sm text-gray-2">
            Deleting the novel removes every chapter, all saved versions, and readers' library entries. This cannot be undone.
          </p>
          <AppButton class="mt-4" variant="danger" @click="openDeleteNovel">Delete novel</AppButton>
        </section>
      </section>
    </template>

    <AppDialog id="chapter-confirm" :open="Boolean(pending)" :title="confirmTitle" @close="pending = null">
      <template v-if="pending?.kind === 'publish' && pending.chapter.status === 'draft'">
        <p>Readers can open this chapter right away, as chapter {{ chapterNumber(pending.chapter) }}.</p>
        <p v-if="novel && !isPublishedNovel(novel)">This also publishes the novel, so it appears in the catalog.</p>
        <p>You can keep editing afterwards. Readers see edits only after you publish the changes.</p>
      </template>
      <template v-else-if="pending?.kind === 'publish'">
        <p>Readers will see the latest saved text instead of the version they see now.</p>
      </template>
      <template v-else-if="pending?.kind === 'unpublish'">
        <p>Readers can no longer open this chapter. Your text and its history are kept, and you can publish it again later.</p>
      </template>
      <template v-else-if="pending?.kind === 'delete'">
        <p>This deletes the chapter and all its saved versions. It cannot be undone.</p>
        <p v-if="pending.chapter.status === 'published'">Readers lose access to it immediately.</p>
      </template>
      <template #actions>
        <AppButton variant="secondary" @click="pending = null">Cancel</AppButton>
        <AppButton :variant="pending?.kind === 'publish' ? 'primary' : 'danger'" @click="confirmPending">{{ confirmLabel }}</AppButton>
      </template>
    </AppDialog>

    <AppDialog id="novel-delete" :open="deleteNovelOpen" title="Delete this novel?" @close="deleteNovelOpen = false">
      <p>
        This permanently deletes <strong class="text-gray-1">{{ novel?.title }}</strong>, its {{ pluralize(chapters.length, 'chapter') }},
        and every saved version.
      </p>
      <div>
        <label for="delete-confirm" class="block text-sm font-medium text-gray-2">Type the novel's title to confirm</label>
        <input
          id="delete-confirm"
          v-model="deleteConfirmText"
          class="mt-2 w-full rounded-md border border-black-4 bg-black-3 px-3 py-2 text-gray-1"
          autocomplete="off"
          @keydown.enter.prevent="deleteNovel"
        >
      </div>
      <AppAlert v-if="deleteNovelError" tone="error">{{ deleteNovelError }}</AppAlert>
      <template #actions>
        <AppButton variant="secondary" :disabled="deletingNovel" @click="deleteNovelOpen = false">Cancel</AppButton>
        <AppButton variant="danger" :loading="deletingNovel" :disabled="!deleteConfirmed || deletingNovel" @click="deleteNovel">
          Delete novel
        </AppButton>
      </template>
    </AppDialog>
  </div>
</template>

<script setup lang="ts">
import { translate } from '@/i18n/message'
import { storeToRefs } from 'pinia'
import { computed, reactive, ref, watch } from 'vue'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'

import {
  createManuscriptChapter,
  deleteManuscript,
  deleteManuscriptChapter,
  getChapterApiError,
  getFieldError,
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
import { formatDate, pluralize, relativeTime } from '@/domain/novelFormat'
import { useAuthStore } from '@/store/auth'

type Tab = 'chapters' | 'settings'
type PendingKind = 'publish' | 'unpublish' | 'delete'

const TABS: { id: Tab, label: string }[] = [
  { id: 'chapters', label: 'Chapters' },
  { id: 'settings', label: 'Settings' }
]

const route = useRoute()
const router = useRouter()
const { isReader } = storeToRefs(useAuthStore())

const novelId = computed(() => String(route.params.novelId))
const tab = computed<Tab>(() => (route.query.tab === 'settings' ? 'settings' : 'chapters'))

const novel = ref<Novel | null>(null)
const chapters = ref<ManuscriptChapter[]>([])
const loading = ref(true)
const loadError = ref('')
const forbidden = ref(false)
const creating = ref(false)
const message = ref<{ tone: 'success' | 'error', text: string } | null>(null)
const announcement = ref('')
const rowError = reactive<Record<string, string>>({})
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
    loadError.value = translate(getManuscriptApiError(error))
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
    if (!window.confirm('Leave without saving the novel details?')) {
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
    message.value = { tone: 'error', text: translate(getChapterApiError(error, 'Could not create a chapter.')) }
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
    announcement.value = `Moved “${moved.title}” to position ${to + 1}.`
  } catch (error) {
    chapters.value = previous
    message.value = { tone: 'error', text: `${translate(getChapterApiError(error, 'Could not save the new order.'))} The previous order was restored.` }
    announcement.value = 'The chapter order could not be saved.'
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

  const title = `“${value.chapter.title}”`

  if (value.kind === 'publish') {
    return value.chapter.status === 'draft' ? `Publish ${title}?` : `Publish changes to ${title}?`
  }

  return value.kind === 'unpublish' ? `Unpublish ${title}?` : `Delete ${title}?`
})

const confirmLabel = computed(() => {
  if (pending.value?.kind === 'publish') {
    return publishActionLabel(pending.value.chapter) || 'Publish'
  }

  return pending.value?.kind === 'unpublish' ? 'Unpublish' : 'Delete chapter'
})

function ask (kind: PendingKind, chapter: ManuscriptChapter): void {
  rowError[chapter.chapterId] = ''
  pending.value = { kind, chapter }
}

function replaceChapter (updated: ManuscriptChapter): void {
  chapters.value = chapters.value.map((chapter) => (chapter.chapterId === updated.chapterId ? { ...chapter, ...updated } : chapter))
}

function publishError (error: unknown): string {
  const field = getFieldError(error)?.field

  if (isConflictError(error)) {
    return 'This novel was taken down by an administrator, so its chapters cannot be published until it is restored.'
  }

  if (field === 'body') {
    return 'Write some text in this chapter before publishing it.'
  }

  if (field === 'title') {
    return 'Give this chapter a title before publishing it.'
  }

  return translate(getChapterApiError(error, 'Could not publish this chapter.'))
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
      message.value = { tone: 'success', text: `“${value.chapter.title}” is published. Readers see it now.` }
    } else if (value.kind === 'unpublish') {
      replaceChapter(await unpublishManuscriptChapter(novelId.value, value.chapter.chapterId))
      message.value = { tone: 'success', text: `“${value.chapter.title}” is unpublished and hidden from readers.` }
    } else {
      await deleteManuscriptChapter(novelId.value, value.chapter.chapterId)
      chapters.value = renumberChapters(chapters.value.filter((chapter) => chapter.chapterId !== value.chapter.chapterId))
      message.value = { tone: 'success', text: `“${value.chapter.title}” was deleted.` }
    }

    refreshNovel()
  } catch (error) {
    rowError[value.chapter.chapterId] = value.kind === 'publish'
      ? publishError(error)
      : translate(getChapterApiError(error, `Could not ${value.kind} this chapter.`))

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
const settingsError = ref('')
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
const createCoverError = ref(takeCreateCoverError())

function takeCreateCoverError (): string {
  const state = typeof window === 'undefined' ? null : window.history.state as Record<string, unknown> | null

  if (!state || typeof state.coverError !== 'string') {
    return ''
  }

  // Show it once: not again after a reload.
  window.history.replaceState({ ...state, coverError: undefined }, '')
  return state.coverError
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
      settingsErrors.value = { [field]: translate(fieldError.message) }
    } else {
      settingsError.value = translate(getManuscriptApiError(error, 'Could not save the novel details.'))
    }
  } finally {
    settingsSaving.value = false
  }
}

const deleteNovelOpen = ref(false)
const deleteConfirmText = ref('')
const deletingNovel = ref(false)
const deleteNovelError = ref('')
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
    deleteNovelError.value = translate(getManuscriptApiError(error, 'Could not delete this novel.'))
  } finally {
    deletingNovel.value = false
  }
}

onBeforeRouteLeave(() => {
  if (!settingsDirty.value || tab.value !== 'settings') {
    return true
  }

  return window.confirm('Leave without saving the novel details?')
})

watch(novelId, () => {
  message.value = null
  load()
}, { immediate: true })
</script>
