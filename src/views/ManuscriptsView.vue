<template>
  <div class="space-y-6">
    <section class="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <div>
        <p class="text-sm font-medium uppercase tracking-wide text-blue-2">Writing workspace</p>
        <h1 class="mt-2 text-3xl font-semibold tracking-normal text-gray-1">Manuscripts</h1>
        <p class="mt-2 max-w-2xl text-gray-2">
          Books you are writing. Open a manuscript to manage its chapters and publish drafts.
        </p>
      </div>

      <button
        v-if="!creatingManuscript"
        type="button"
        class="rounded-md bg-blue-2 px-4 py-2 text-sm font-medium text-white hover:bg-blue-1"
        @click="startManuscript"
      >
        New manuscript
      </button>
    </section>

    <section v-if="creatingManuscript" class="rounded-lg border border-black-4 bg-black-2 p-5 shadow-sm">
      <h2 class="text-xl font-semibold text-gray-1">Start a manuscript</h2>
      <form class="mt-4 grid gap-4 md:grid-cols-2" @submit.prevent="createManuscript">
        <label class="block text-sm font-medium text-gray-2">
          Title
          <input
            v-model="draftTitle"
            class="mt-2 w-full rounded-md border border-black-4 bg-black-1 px-3 py-2 text-gray-1"
            autocomplete="off"
            maxlength="255"
            required
          >
        </label>
        <label class="block text-sm font-medium text-gray-2">
          ISBN <span class="font-normal">(optional)</span>
          <input
            v-model="draftIsbn"
            class="mt-2 w-full rounded-md border border-black-4 bg-black-1 px-3 py-2 text-gray-1"
            autocomplete="off"
            maxlength="32"
          >
        </label>
        <p v-if="createError" class="text-sm text-red-1 md:col-span-2" role="alert">
          {{ createError }}
        </p>
        <div class="flex gap-2 md:col-span-2">
          <button
            type="submit"
            class="rounded-md bg-blue-2 px-4 py-2 text-sm font-medium text-white hover:bg-blue-1 disabled:cursor-not-allowed disabled:opacity-60"
            :disabled="submitting || !draftTitle.trim()"
          >
            {{ submitting ? 'Creating…' : 'Create manuscript' }}
          </button>
          <button
            type="button"
            class="rounded-md border border-black-4 px-4 py-2 text-sm font-medium text-gray-1 hover:bg-black-3"
            :disabled="submitting"
            @click="cancelManuscript"
          >
            Cancel
          </button>
        </div>
      </form>
    </section>

    <section v-if="loading" class="rounded-lg border border-black-4 bg-black-2 p-6 text-gray-2">
      Loading manuscripts…
    </section>

    <section v-else-if="errorMessage" class="rounded-lg border border-red-1/30 bg-red-1/10 p-6 text-red-1" role="alert">
      <h2 class="text-xl font-semibold">Unable to load manuscripts</h2>
      <p class="mt-2">{{ errorMessage }}</p>
      <button
        type="button"
        class="mt-4 rounded-md border border-red-1/40 px-3 py-2 text-sm font-medium hover:bg-red-1/10"
        @click="loadManuscripts"
      >
        Try again
      </button>
    </section>

    <section v-else-if="!manuscripts.length" class="rounded-lg border border-dashed border-black-4 bg-black-2 p-8 text-center">
      <h2 class="text-xl font-semibold text-gray-1">No manuscripts yet</h2>
      <p class="mt-2 text-gray-2">Create a manuscript to start adding chapters.</p>
      <button
        type="button"
        class="mt-4 rounded-md bg-blue-2 px-4 py-2 text-sm font-medium text-white hover:bg-blue-1"
        @click="startManuscript"
      >
        Start writing
      </button>
    </section>

    <section v-else class="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
      <article
        v-for="manuscript in manuscripts"
        :key="manuscript.id"
        class="flex flex-col rounded-lg border border-black-4 bg-black-2 p-5 shadow-sm"
      >
        <div class="flex items-start justify-between gap-3">
          <div class="min-w-0">
            <p class="text-xs font-medium uppercase tracking-wide text-blue-2">Manuscript</p>
            <h2 class="mt-2 text-xl font-semibold text-gray-1">{{ manuscript.title }}</h2>
          </div>
          <span class="rounded-full bg-black-3 px-3 py-1 text-xs font-medium text-gray-2">
            {{ manuscriptStatusLabel(manuscript) }}
          </span>
        </div>

        <dl class="mt-5 space-y-2 text-sm text-gray-2">
          <div v-if="manuscript.isbn" class="flex justify-between gap-4">
            <dt>ISBN</dt>
            <dd class="text-right text-gray-1">{{ manuscript.isbn }}</dd>
          </div>
          <div v-if="manuscript.updatedAt" class="flex justify-between gap-4">
            <dt>Last updated</dt>
            <dd class="text-right text-gray-1">{{ formatDate(manuscript.updatedAt) }}</dd>
          </div>
        </dl>

        <div class="mt-auto flex items-center justify-between gap-3 border-t border-black-4 pt-5">
          <p class="text-sm leading-6 text-gray-2">Manage chapters and publication inside.</p>
          <button
            type="button"
            class="shrink-0 rounded-md bg-blue-2 px-4 py-2 text-sm font-medium text-white hover:bg-blue-1"
            @click="openManuscript(manuscript)"
          >
            Open chapters
          </button>
        </div>
      </article>
    </section>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'

import {
  createManuscript as createManuscriptRequest,
  getManuscriptApiError,
  listManuscripts,
  Novel
} from '@/api/novels'

const router = useRouter()

const manuscripts = ref<Novel[]>([])
const loading = ref(true)
const errorMessage = ref('')
const creatingManuscript = ref(false)
const draftTitle = ref('')
const draftIsbn = ref('')
const createError = ref('')
const submitting = ref(false)

function manuscriptStatusLabel (manuscript: Novel): string {
  return manuscript.status.toLowerCase() === 'published' ? 'Published' : 'Draft'
}

function formatDate (value?: string): string {
  if (!value) {
    return 'Unknown'
  }

  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString()
}

async function loadManuscripts (): Promise<void> {
  loading.value = true
  errorMessage.value = ''

  try {
    const page = await listManuscripts({ limit: 100 })
    manuscripts.value = page.items || []
  } catch (error) {
    manuscripts.value = []
    errorMessage.value = getManuscriptApiError(error, 'Could not load your manuscripts.')
  } finally {
    loading.value = false
  }
}

function startManuscript (): void {
  creatingManuscript.value = true
  draftTitle.value = ''
  draftIsbn.value = ''
  createError.value = ''
}

function cancelManuscript (): void {
  creatingManuscript.value = false
  createError.value = ''
}

async function createManuscript (): Promise<void> {
  const title = draftTitle.value.trim()
  if (!title || submitting.value) {
    return
  }

  submitting.value = true
  createError.value = ''

  try {
    const isbn = draftIsbn.value.trim()
    const manuscript = await createManuscriptRequest({ title, ...(isbn ? { isbn } : {}) })
    await router.push({ name: 'ManuscriptEditor', params: { novelId: manuscript.id } })
  } catch (error) {
    createError.value = getManuscriptApiError(error, 'Could not create this manuscript.')
  } finally {
    submitting.value = false
  }
}

function openManuscript (manuscript: Novel): void {
  router.push({ name: 'ManuscriptEditor', params: { novelId: manuscript.id } })
}

onMounted(loadManuscripts)
</script>
