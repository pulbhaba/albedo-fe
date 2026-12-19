<template>
  <div class="flex min-h-screen flex-col bg-black-1">
    <!-- Top bar -->
    <header class="sticky top-0 z-20 border-b border-black-4 bg-black-2/95 backdrop-blur">
      <div class="mx-auto flex max-w-6xl flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2">
        <div class="flex min-w-0 flex-1 items-center gap-3">
          <router-link
            :to="{ name: 'WritingNovel', params: { novelId } }"
            class="min-w-0 max-w-[16rem] truncate rounded text-sm font-medium text-blue-3 hover:text-blue-2"
          >
            ← {{ novel?.title || 'Novel' }}
          </router-link>
          <span v-if="position.number" class="hidden whitespace-nowrap text-sm text-gray-2 sm:inline">
            Chapter {{ position.number }} of {{ chapters.length }} · {{ pluralize(wordCount, 'word') }}
          </span>
          <ChapterStatusBadge v-if="server" :chapter="server" class="hidden md:inline-flex" />
          <p
            class="ml-auto inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-sm sm:ml-2"
            :class="STATUS_TONES[autosave.status === 'saved' && autosave.dirty ? 'idle' : autosave.status]"
            aria-live="polite"
            data-testid="autosave-status"
          >
            <span class="inline-block h-2 w-2 rounded-full bg-current" aria-hidden="true" />
            <button
              v-if="autosave.status === 'conflict'"
              type="button"
              class="rounded font-medium underline underline-offset-2"
              @click="conflictOpen = true"
            >
              {{ statusLabel }}
            </button>
            <span v-else>{{ statusLabel }}</span>
          </p>
        </div>

        <div class="flex w-full flex-wrap items-center justify-end gap-1 sm:ml-auto sm:w-auto sm:gap-2">
          <AppButton size="sm" variant="ghost" :aria-expanded="historyOpen ? 'true' : 'false'" aria-controls="version-history" @click="toggleHistory">
            History
          </AppButton>
          <AppButton
            v-if="server?.status === 'published'"
            size="sm"
            variant="ghost"
            :disabled="!server || busy"
            @click="requestAction('unpublish')"
          >
            Unpublish
          </AppButton>
          <AppButton
            v-if="server && publishLabel"
            size="sm"
            :loading="busy"
            :disabled="busy || autosave.status === 'conflict'"
            @click="requestAction('publish')"
          >
            {{ publishLabel }}
          </AppButton>
        </div>
      </div>
    </header>

    <div class="flex-1">
      <LoadingState v-if="loading" label="Opening chapter…" class="py-16" />

      <div v-else-if="loadError" class="mx-auto max-w-2xl px-4 py-12">
        <AppAlert tone="error" title="Unable to open this chapter">
          {{ loadError }}
          <template #actions>
            <AppButton variant="danger" size="sm" @click="load">Try again</AppButton>
            <AppButton variant="secondary" size="sm" :to="{ name: 'WritingNovel', params: { novelId } }">Back to chapters</AppButton>
          </template>
        </AppAlert>
      </div>

      <div v-else-if="server" class="mx-auto flex max-w-6xl gap-6 px-4">
        <article class="mx-auto w-full max-w-[44rem] py-8 sm:py-12">
          <AppAlert v-if="localCopy" tone="warning" title="Unsaved text found in this browser" class="mb-6">
            <p>
              A copy from {{ localCopyTime }} ({{ pluralize(countWords(localCopy.body), 'word') }}) was not saved to the server.
              <template v-if="localCopy.baseUpdatedAt && localCopy.baseUpdatedAt !== server.updatedAt">
                The chapter was also saved elsewhere after that copy was made.
              </template>
            </p>
            <template #actions>
              <AppButton size="sm" @click="restoreLocalCopy">Restore it</AppButton>
              <AppButton size="sm" variant="secondary" @click="discardLocalCopy">Discard copy</AppButton>
            </template>
          </AppAlert>

          <AppAlert v-if="actionMessage" :tone="actionMessage.tone" class="mb-6">{{ actionMessage.text }}</AppAlert>
          <AppAlert v-if="autosave.status === 'error'" tone="error" class="mb-6" title="Not saved">
            {{ autosave.message }} Your text is kept in this browser.
            <template #actions>
              <AppButton size="sm" variant="danger" @click="saveNow">Try again</AppButton>
            </template>
          </AppAlert>

          <label for="chapter-title" class="sr-only">Chapter title</label>
          <input
            id="chapter-title"
            ref="titleInput"
            v-model="title"
            class="w-full border-0 bg-transparent font-serif text-3xl font-semibold text-gray-1 placeholder:text-gray-2/50 focus:outline-none sm:text-4xl"
            placeholder="Chapter title"
            :maxlength="MAX_TITLE_LENGTH"
            autocomplete="off"
            aria-describedby="chapter-title-help"
            @input="onEdit"
            @blur="onTitleBlur"
            @keydown.enter.prevent="bodyInput?.focus()"
          >
          <p id="chapter-title-help" class="mt-1 text-xs" :class="titleBlank ? 'text-amber-1' : 'text-gray-2'">
            <template v-if="titleBlank">Enter a title. The previous title is kept until you do.</template>
            <template v-else>Readers see title changes immediately, even before you publish.</template>
          </p>
          <p class="mt-3 text-sm text-gray-2">
            <ChapterStatusBadge :chapter="server" class="mr-1 md:hidden" />
            {{ visibilityHint }}
          </p>

          <label for="chapter-body" class="sr-only">Chapter text</label>
          <textarea
            id="chapter-body"
            ref="bodyInput"
            v-model="body"
            class="mt-6 block min-h-[60vh] w-full resize-none overflow-hidden border-0 bg-transparent font-serif text-[1.1875rem] leading-[1.8] text-gray-1 placeholder:text-gray-2/50 focus:outline-none"
            placeholder="Start writing…"
            spellcheck="true"
            @input="onBodyInput"
            @blur="saveNow"
          />

          <footer class="mt-10 border-t border-black-4 pt-4">
            <p class="text-sm text-gray-2">{{ pluralize(wordCount, 'word') }}</p>
            <nav class="mt-4 flex flex-wrap items-center justify-between gap-2" aria-label="Chapters">
              <AppButton v-if="position.previous" variant="secondary" :to="chapterLink(position.previous.chapterId)">
                ← {{ position.previous.title }}
              </AppButton>
              <span v-else />
              <div class="flex flex-wrap gap-2">
                <AppButton v-if="position.next" variant="secondary" :to="chapterLink(position.next.chapterId)">
                  {{ position.next.title }} →
                </AppButton>
                <AppButton :loading="creating" @click="newChapter">New chapter</AppButton>
              </div>
            </nav>
          </footer>
        </article>

        <aside
          v-if="historyOpen"
          id="version-history"
          class="fixed inset-x-0 bottom-0 z-30 max-h-[60vh] overflow-y-auto border-t border-black-4 bg-black-2 p-4 shadow-card lg:sticky lg:top-16 lg:z-auto lg:mt-8 lg:max-h-[calc(100vh-6rem)] lg:w-72 lg:shrink-0 lg:self-start lg:rounded-lg lg:border"
          aria-labelledby="version-history-title"
        >
          <div class="flex items-center justify-between">
            <h2 id="version-history-title" class="font-semibold text-gray-1">Version history</h2>
            <button type="button" class="rounded px-2 text-gray-2 hover:text-gray-1" @click="historyOpen = false">
              <span class="sr-only">Close version history</span><span aria-hidden="true">×</span>
            </button>
          </div>
          <p class="mt-1 text-xs text-gray-2">
            Autosave updates the working draft in place. A new version starts after each publish.
          </p>
          <LoadingState v-if="versionsLoading" label="Loading versions…" class="py-6" />
          <p v-else-if="versionsError" class="mt-3 text-sm text-red-1">{{ versionsError }}</p>
          <p v-else-if="!versions.length" class="mt-3 text-sm text-gray-2">Nothing saved yet.</p>
          <ol v-else class="mt-3 space-y-2">
            <li v-for="item in versions" :key="item.version" class="rounded-md border border-black-4 bg-black-1 p-3 text-sm">
              <div class="flex items-center justify-between gap-2">
                <span class="font-medium text-gray-1">Version {{ item.version }}</span>
                <span v-if="item.version === server.publishedVersion" class="rounded-full bg-green-1/15 px-2 py-0.5 text-xs text-green-1">Readers see this</span>
                <span v-else-if="item.version === server.latestVersion" class="rounded-full bg-black-3 px-2 py-0.5 text-xs text-gray-2">Working draft</span>
              </div>
              <p class="mt-1 text-xs text-gray-2">Last saved {{ formatDateTime(item.updatedAt) }}</p>
            </li>
          </ol>
          <p class="mt-3 text-xs text-gray-2">Opening an older version is not available yet.</p>
        </aside>
      </div>
    </div>

    <!-- Publish / unpublish confirmation -->
    <AppDialog id="editor-confirm" :open="confirmKind !== null" :title="confirmTitle" @close="confirmKind = null">
      <template v-if="confirmKind === 'publish' && server?.status === 'draft'">
        <p>Readers can open “{{ title.trim() }}” right away, as chapter {{ position.number }}.</p>
        <p v-if="novel && !isPublishedNovel(novel)">This also publishes the novel, so it appears in the catalog.</p>
        <p>You can keep editing afterwards. Readers see edits only after you publish the changes.</p>
      </template>
      <template v-else-if="confirmKind === 'publish'">
        <p>Readers will see the text in the editor now ({{ pluralize(wordCount, 'word') }}) instead of the version they see today.</p>
      </template>
      <template v-else-if="confirmKind === 'unpublish'">
        <p>Readers can no longer open this chapter. Your text and its history are kept, and you can publish it again later.</p>
      </template>
      <template #actions>
        <AppButton variant="secondary" @click="confirmKind = null">Cancel</AppButton>
        <AppButton :variant="confirmKind === 'unpublish' ? 'danger' : 'primary'" @click="runAction">
          {{ confirmKind === 'unpublish' ? 'Unpublish' : publishLabel }}
        </AppButton>
      </template>
    </AppDialog>

    <!-- Save conflict -->
    <AppDialog id="editor-conflict" :open="conflictOpen" title="This chapter was changed somewhere else" @close="conflictOpen = false">
      <p>
        Another tab or device saved this chapter after you opened it, so your latest changes were not saved.
        Choose which text to keep.
      </p>
      <ul class="space-y-1 rounded-md border border-black-4 bg-black-1 p-3">
        <li>
          <span class="text-gray-1">Saved elsewhere:</span>{{ ' ' }}
          <template v-if="conflictServer">
            {{ pluralize(countWords(conflictServer.body), 'word') }}, {{ formatDateTime(conflictServer.updatedAt) }}
          </template>
          <template v-else>loading…</template>
        </li>
        <li><span class="text-gray-1">Your text:</span> {{ pluralize(wordCount, 'word') }}, not saved</li>
      </ul>
      <p>If you load the saved version, your text stays in this browser and you can restore it.</p>
      <template #actions>
        <AppButton variant="secondary" @click="loadServerVersion">Load the saved version</AppButton>
        <AppButton @click="overwrite">Keep my text</AppButton>
      </template>
    </AppDialog>
  </div>
</template>

<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate, useRoute, useRouter } from 'vue-router'

import {
  ChapterDraft,
  ChapterVersion,
  createManuscriptChapter,
  getChapterApiError,
  getFieldError,
  getManuscript,
  getManuscriptChapter,
  isConflictError,
  isRetryableError,
  listManuscriptChapters,
  listManuscriptChapterVersions,
  ManuscriptChapter,
  Novel,
  publishManuscriptChapter,
  saveManuscriptChapter,
  unpublishManuscriptChapter
} from '@/api/novels'
import AppAlert from '@/components/AppAlert.vue'
import AppButton from '@/components/AppButton.vue'
import AppDialog from '@/components/AppDialog.vue'
import ChapterStatusBadge from '@/components/ChapterStatusBadge.vue'
import LoadingState from '@/components/LoadingState.vue'
import {
  AutosaveEvent,
  AutosaveState,
  autosaveLabel,
  autosaveReducer,
  browserDraftStorage,
  chapterNeighbours,
  chapterState,
  clearLocalDraft,
  countWords,
  hasUnsavedWork,
  initialAutosave,
  isPublishedNovel,
  isSaveShortcut,
  LocalDraft,
  localDraftKey,
  MAX_TITLE_LENGTH,
  publishActionLabel,
  readLocalDraft,
  retryDelay,
  saveLocalDraft,
  shouldOfferLocalDraft,
  sortByDisplayOrder
} from '@/domain/manuscripts'
import { pluralize } from '@/domain/novelFormat'
import { useAuthStore } from '@/store/auth'

const AUTOSAVE_DELAY = 2000
const LOCAL_COPY_DELAY = 400

const STATUS_TONES: Record<AutosaveState['status'], string> = {
  idle: 'text-gray-2',
  saving: 'text-gray-2',
  saved: 'text-green-1',
  offline: 'text-amber-1',
  conflict: 'text-red-1',
  error: 'text-red-1'
}

const route = useRoute()
const router = useRouter()
const { username } = storeToRefs(useAuthStore())
const storage = browserDraftStorage()

const novelId = computed(() => String(route.params.novelId))
const chapterId = computed(() => String(route.params.chapterId))

const novel = ref<Novel | null>(null)
const chapters = ref<ManuscriptChapter[]>([])
/** The server's view of the chapter, from the last load, save, or action. */
const server = ref<ChapterDraft | null>(null)
const title = ref('')
const body = ref('')
/** Text the server has, to tell what still needs saving. */
let savedTitle = ''
let savedBody = ''

const loading = ref(true)
const loadError = ref('')
const autosave = ref<AutosaveState>(initialAutosave())
const localCopy = ref<LocalDraft | null>(null)
const actionMessage = ref<{ tone: 'success' | 'error' | 'info', text: string } | null>(null)
const busy = ref(false)
const creating = ref(false)
const confirmKind = ref<'publish' | 'unpublish' | null>(null)
const conflictOpen = ref(false)
const conflictServer = ref<ChapterDraft | null>(null)

const titleInput = ref<HTMLInputElement | null>(null)
const bodyInput = ref<HTMLTextAreaElement | null>(null)

let saveTimer: ReturnType<typeof setTimeout> | undefined
let localTimer: ReturnType<typeof setTimeout> | undefined
let inFlight: Promise<boolean> | null = null
/** Changes with every load, so answers for a previous chapter are ignored. */
let loadToken = 0

function dispatch (event: AutosaveEvent): void {
  autosave.value = autosaveReducer(autosave.value, event)
}

const storageKey = computed(() => localDraftKey(username.value || 'anonymous', novelId.value, chapterId.value))
const wordCount = computed(() => countWords(body.value))
const titleBlank = computed(() => !title.value.trim())
const position = computed(() => chapterNeighbours(chapters.value, chapterId.value))
const publishLabel = computed(() => {
  if (!server.value) {
    return null
  }

  // Unsaved edits on a published chapter become "changes" once saved.
  const pendingEdits = server.value.status === 'published' && bodyChanged()
  return publishActionLabel({ ...server.value, hasUnpublishedChanges: server.value.hasUnpublishedChanges || pendingEdits })
})
const statusLabel = computed(() => autosaveLabel(autosave.value))
const localCopyTime = computed(() => (localCopy.value?.storedAt ? formatDateTime(localCopy.value.storedAt) : 'an earlier visit'))
const visibilityHint = computed(() => {
  if (!server.value) {
    return ''
  }

  switch (chapterState(server.value)) {
  case 'draft':
    return 'Draft: only you can see this chapter until you publish it.'
  case 'changes':
    return 'Readers still see the published version. Publish changes when you are ready.'
  default:
    return 'Published: readers see this text. New edits stay private until you publish them.'
  }
})
const confirmTitle = computed(() => {
  if (confirmKind.value === 'unpublish') {
    return 'Unpublish this chapter?'
  }

  return server.value?.status === 'draft' ? 'Publish this chapter?' : 'Publish your changes?'
})

function formatDateTime (value?: string | null): string {
  if (!value) {
    return ''
  }

  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? ''
    : date.toLocaleString('en', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}

function chapterLink (id: string) {
  return { name: 'WritingChapter', params: { novelId: novelId.value, chapterId: id } }
}

/* What needs saving */

function bodyChanged (): boolean {
  return body.value !== savedBody
}

function titlePending (): boolean {
  const value = title.value.trim()
  return value !== '' && value !== savedTitle
}

function hasChanges (): boolean {
  return bodyChanged() || titlePending()
}

function titleFocused (): boolean {
  return typeof document !== 'undefined' && document.activeElement === titleInput.value
}

/* Local copy */

/**
 * Keeps unsaved text in this browser. While an older copy is offered for
 * restoring, that copy is left untouched so choosing it still works.
 */
function persistLocal (): void {
  clearTimeout(localTimer)

  if (!server.value || localCopy.value) {
    return
  }

  if (hasChanges()) {
    saveLocalDraft(storage, storageKey.value, {
      title: title.value,
      body: body.value,
      baseUpdatedAt: server.value.updatedAt,
      storedAt: new Date().toISOString()
    })
  } else {
    clearLocalDraft(storage, storageKey.value)
  }
}

function restoreLocalCopy (): void {
  const copy = localCopy.value

  if (!copy) {
    return
  }

  localCopy.value = null
  title.value = copy.title.trim() ? copy.title : title.value
  body.value = copy.body
  resizeBody()
  onEdit()
}

function discardLocalCopy (): void {
  localCopy.value = null
  clearLocalDraft(storage, storageKey.value)
  persistLocal()
}

/* Saving */

function scheduleSave (delay = AUTOSAVE_DELAY): void {
  clearTimeout(saveTimer)
  saveTimer = setTimeout(() => { save() }, delay)
}

function onEdit (): void {
  if (!server.value) {
    return
  }

  actionMessage.value = null

  if (hasChanges()) {
    dispatch({ type: 'edit' })
  }

  clearTimeout(localTimer)
  localTimer = setTimeout(persistLocal, LOCAL_COPY_DELAY)

  if (autosave.value.status !== 'conflict') {
    scheduleSave()
  }
}

function onBodyInput (): void {
  resizeBody()
  onEdit()
}

function onTitleBlur (): void {
  if (titlePending()) {
    save()
  }
}

function saveNow (): Promise<boolean> {
  return save({ includeTitle: true })
}

/**
 * Saves the working draft with the last known `updatedAt` as the conflict
 * check. Resolves `true` when nothing is left unsaved.
 */
async function save (options: { includeTitle?: boolean, overwrite?: boolean } = {}): Promise<boolean> {
  clearTimeout(saveTimer)

  if (inFlight) {
    await inFlight
  }

  const current = server.value

  if (!current || (autosave.value.status === 'conflict' && !options.overwrite)) {
    return !hasChanges()
  }

  const sendTitle = titlePending() && (options.includeTitle || options.overwrite || !titleFocused())

  if (!bodyChanged() && !sendTitle) {
    return !hasChanges()
  }

  const token = loadToken
  const sentBody = body.value
  const sentTitle = sendTitle ? title.value.trim() : undefined
  dispatch({ type: 'start' })

  inFlight = (async () => {
    try {
      const result = await saveManuscriptChapter(novelId.value, chapterId.value, {
        body: sentBody,
        ...(sentTitle !== undefined ? { title: sentTitle } : {}),
        ...(options.overwrite ? {} : { baseUpdatedAt: current.updatedAt })
      })

      if (token !== loadToken) {
        return false
      }

      server.value = result
      savedBody = result.body ?? sentBody
      savedTitle = result.title
      updateListEntry(result)
      dispatch({ type: 'saved', at: new Date().toISOString() })

      if (hasChanges()) {
        dispatch({ type: 'edit' })
        if (bodyChanged()) scheduleSave()
        persistLocal()
        return false
      }

      if (!localCopy.value) {
        clearLocalDraft(storage, storageKey.value)
      }
      return true
    } catch (error) {
      if (token !== loadToken) {
        return false
      }

      persistLocal()

      if (isConflictError(error)) {
        dispatch({ type: 'conflict' })
        openConflict()
      } else if (isRetryableError(error)) {
        dispatch({ type: 'offline' })
        scheduleSave(retryDelay(autosave.value.attempts))
      } else {
        const fieldError = getFieldError(error)
        dispatch({ type: 'error', message: fieldError?.message || getChapterApiError(error, 'The chapter could not be saved.') })
      }

      return false
    } finally {
      inFlight = null
    }
  })()

  return inFlight
}

function updateListEntry (chapter: ManuscriptChapter): void {
  chapters.value = chapters.value.map((item) => (item.chapterId === chapter.chapterId ? { ...item, ...chapter } : item))
}

/* Conflicts */

async function openConflict (): Promise<void> {
  conflictServer.value = null
  conflictOpen.value = true

  try {
    conflictServer.value = await getManuscriptChapter(novelId.value, chapterId.value)
  } catch {
    // The dialog still offers both choices.
  }
}

async function loadServerVersion (): Promise<void> {
  conflictOpen.value = false
  persistLocal()
  const kept = readLocalDraft(storage, storageKey.value)

  try {
    const draft = conflictServer.value || await getManuscriptChapter(novelId.value, chapterId.value)
    applyDraft(draft)
    localCopy.value = kept && shouldOfferLocalDraft(kept, draft) ? kept : null
  } catch (error) {
    actionMessage.value = { tone: 'error', text: getChapterApiError(error, 'Could not load the saved version.') }
  }
}

function overwrite (): void {
  conflictOpen.value = false
  save({ overwrite: true })
}

/* Loading */

function applyDraft (draft: ChapterDraft): void {
  server.value = draft
  title.value = draft.title
  body.value = draft.body || ''
  savedTitle = draft.title
  savedBody = draft.body || ''
  autosave.value = initialAutosave()
  updateListEntry(draft)
  resizeBody()
}

function resizeBody (): void {
  nextTick(() => {
    const element = bodyInput.value

    if (element) {
      element.style.height = 'auto'
      element.style.height = `${element.scrollHeight}px`
    }
  })
}

async function load (): Promise<void> {
  const token = ++loadToken
  clearTimeout(saveTimer)
  clearTimeout(localTimer)
  loading.value = true
  loadError.value = ''
  actionMessage.value = null
  localCopy.value = null
  conflictOpen.value = false
  confirmKind.value = null
  historyOpen.value = false
  server.value = null

  try {
    const sameNovel = novel.value && String(novel.value.id) === novelId.value
    const [draft, list, loadedNovel] = await Promise.all([
      getManuscriptChapter(novelId.value, chapterId.value),
      listManuscriptChapters(novelId.value),
      sameNovel ? Promise.resolve(novel.value as Novel) : getManuscript(novelId.value)
    ])

    if (token !== loadToken) {
      return
    }

    novel.value = loadedNovel
    chapters.value = sortByDisplayOrder(list.items || [])
    applyDraft(draft)

    const copy = readLocalDraft(storage, storageKey.value)
    if (shouldOfferLocalDraft(copy, draft)) {
      localCopy.value = copy
    } else if (copy) {
      clearLocalDraft(storage, storageKey.value)
    }

    loading.value = false
    await nextTick()
    resizeBody()

    // A new chapter opens on its title; otherwise at the end of the text.
    if (!draft.body && draft.latestVersion === 0 && draft.title === 'Untitled chapter') {
      titleInput.value?.focus()
      titleInput.value?.select()
    } else if (!draft.body) {
      bodyInput.value?.focus()
    }
  } catch (error) {
    if (token === loadToken) {
      loadError.value = getChapterApiError(error, 'Could not load this chapter.')
      loading.value = false
    }
  }
}

/* Publish and unpublish */

async function requestAction (kind: 'publish' | 'unpublish'): Promise<void> {
  actionMessage.value = null

  if (kind === 'publish') {
    if (titleBlank.value) {
      actionMessage.value = { tone: 'error', text: 'Give this chapter a title before publishing it.' }
      titleInput.value?.focus()
      return
    }

    if (!body.value.trim()) {
      actionMessage.value = { tone: 'error', text: 'Write some text in this chapter before publishing it.' }
      bodyInput.value?.focus()
      return
    }

    if (!(await saveNow())) {
      actionMessage.value = { tone: 'error', text: 'Save the chapter before publishing it. Check the save status above and try again.' }
      return
    }
  }

  confirmKind.value = kind
}

async function runAction (): Promise<void> {
  const kind = confirmKind.value
  confirmKind.value = null

  if (!kind || !server.value) {
    return
  }

  busy.value = true

  try {
    const result = kind === 'publish'
      ? await publishManuscriptChapter(novelId.value, chapterId.value)
      : await unpublishManuscriptChapter(novelId.value, chapterId.value)
    server.value = { ...server.value, ...result }
    updateListEntry(result)
    actionMessage.value = kind === 'publish'
      ? { tone: 'success', text: 'Published. Readers see this text now.' }
      : { tone: 'success', text: 'Unpublished. Readers can no longer open this chapter.' }

    if (novel.value && kind === 'publish' && !isPublishedNovel(novel.value)) {
      getManuscript(novelId.value).then((value) => { novel.value = value }).catch(() => undefined)
    }

    if (historyOpen.value) {
      loadVersions()
    }
  } catch (error) {
    const field = getFieldError(error)?.field
    actionMessage.value = {
      tone: 'error',
      text: field === 'body'
        ? 'Write some text in this chapter before publishing it.'
        : field === 'title'
          ? 'Give this chapter a title before publishing it.'
          : getChapterApiError(error, `Could not ${kind} this chapter.`)
    }
  } finally {
    busy.value = false
  }
}

/* New chapter */

async function newChapter (): Promise<void> {
  creating.value = true

  try {
    const chapter = await createManuscriptChapter(novelId.value)
    chapters.value = [...chapters.value, chapter]
    await router.push(chapterLink(chapter.chapterId))
  } catch (error) {
    actionMessage.value = { tone: 'error', text: getChapterApiError(error, 'Could not create a chapter.') }
  } finally {
    creating.value = false
  }
}

/* Version history */

const historyOpen = ref(false)
const versions = ref<ChapterVersion[]>([])
const versionsLoading = ref(false)
const versionsError = ref('')

async function loadVersions (): Promise<void> {
  versionsLoading.value = true
  versionsError.value = ''

  try {
    const result = await listManuscriptChapterVersions(novelId.value, chapterId.value)
    versions.value = result.items || []
  } catch (error) {
    versionsError.value = getChapterApiError(error, 'Could not load the version history.')
  } finally {
    versionsLoading.value = false
  }
}

function toggleHistory (): void {
  historyOpen.value = !historyOpen.value

  if (historyOpen.value) {
    loadVersions()
  }
}

/* Leaving */

async function confirmLeave (): Promise<boolean> {
  if (!server.value || (!hasChanges() && !inFlight)) {
    return true
  }

  if (await saveNow()) {
    return true
  }

  persistLocal()
  return window.confirm('Some changes are not saved to the server yet. A copy is kept in this browser and offered when you come back. Leave anyway?')
}

onBeforeRouteLeave(confirmLeave)

onBeforeRouteUpdate(async (to, from) => {
  if (to.params.chapterId !== from.params.chapterId || to.params.novelId !== from.params.novelId) {
    return confirmLeave()
  }

  return true
})

function onBeforeUnload (event: BeforeUnloadEvent): void {
  if (server.value && hasUnsavedWork({ ...autosave.value, dirty: hasChanges() })) {
    persistLocal()
    event.preventDefault()
    event.returnValue = ''
  }
}

function onKeydown (event: KeyboardEvent): void {
  if (isSaveShortcut(event)) {
    event.preventDefault()

    if (autosave.value.status === 'conflict') {
      conflictOpen.value = true
    } else {
      saveNow()
    }
  }
}

function onOnline (): void {
  if (autosave.value.status === 'offline') {
    save()
  }
}

watch([novelId, chapterId], load)

onMounted(() => {
  window.addEventListener('beforeunload', onBeforeUnload)
  window.addEventListener('keydown', onKeydown)
  window.addEventListener('online', onOnline)
  load()
})

onBeforeUnmount(() => {
  window.removeEventListener('beforeunload', onBeforeUnload)
  window.removeEventListener('keydown', onKeydown)
  window.removeEventListener('online', onOnline)
  clearTimeout(saveTimer)
  clearTimeout(localTimer)
  persistLocal()
  loadToken += 1
})
</script>
