<template>
  <div class="space-y-6">
    <PageHeader
      eyebrow="Writing"
      title="My novels"
      description="Novels you are writing. Open a novel to manage its chapters and publish drafts."
    >
      <template v-if="!creatingManuscript" #actions>
        <AppButton @click="startManuscript">New novel</AppButton>
      </template>
    </PageHeader>

    <AppCard v-if="creatingManuscript">
      <h2 class="text-xl font-semibold text-gray-1">Start a novel</h2>
      <form class="mt-4 grid gap-4 md:grid-cols-2" @submit.prevent="createManuscript">
        <FormField id="new-novel-title" v-model="draftTitle" label="Title" :maxlength="255" required />
        <FormField id="new-novel-isbn" v-model="draftIsbn" label="ISBN" :maxlength="32" optional />
        <AppAlert v-if="createError" tone="error" class="md:col-span-2">{{ createError }}</AppAlert>
        <div class="flex flex-wrap gap-2 md:col-span-2">
          <AppButton type="submit" :loading="submitting" :disabled="!draftTitle.trim()">
            {{ submitting ? 'Creating…' : 'Create novel' }}
          </AppButton>
          <AppButton variant="secondary" :disabled="submitting" @click="cancelManuscript">Cancel</AppButton>
        </div>
      </form>
    </AppCard>

    <LoadingState v-if="loading" label="Loading your novels…" />

    <AppAlert v-else-if="errorMessage" tone="error" title="Unable to load your novels">
      {{ errorMessage }}
      <template #actions>
        <AppButton variant="danger" size="sm" @click="loadManuscripts">Try again</AppButton>
      </template>
    </AppAlert>

    <EmptyState
      v-else-if="!manuscripts.length && !creatingManuscript"
      title="No novels yet"
      description="Create a novel to start adding chapters."
    >
      <AppButton @click="startManuscript">Start writing</AppButton>
    </EmptyState>

    <section v-else-if="manuscripts.length" class="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
      <AppCard
        v-for="manuscript in manuscripts"
        :key="manuscript.id"
        :to="{ name: 'WritingNovel', params: { novelId: manuscript.id } }"
        class="flex flex-col"
      >
        <div class="flex items-start justify-between gap-3">
          <h2 class="min-w-0 text-xl font-semibold text-gray-1">{{ manuscript.title }}</h2>
          <span
            class="shrink-0 rounded-full px-3 py-1 text-xs font-medium"
            :class="isPublished(manuscript) ? 'bg-green-1/10 text-green-1' : 'bg-black-3 text-gray-2'"
          >
            {{ isPublished(manuscript) ? 'Published' : 'Draft' }}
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

        <div class="mt-auto pt-5">
          <p class="border-t border-black-4 pt-4 text-sm font-medium text-blue-3">Open chapters →</p>
        </div>
      </AppCard>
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
import AppAlert from '@/components/AppAlert.vue'
import AppButton from '@/components/AppButton.vue'
import AppCard from '@/components/AppCard.vue'
import EmptyState from '@/components/EmptyState.vue'
import FormField from '@/components/FormField.vue'
import LoadingState from '@/components/LoadingState.vue'
import PageHeader from '@/components/PageHeader.vue'

const router = useRouter()

const manuscripts = ref<Novel[]>([])
const loading = ref(true)
const errorMessage = ref('')
const creatingManuscript = ref(false)
const draftTitle = ref('')
const draftIsbn = ref('')
const createError = ref('')
const submitting = ref(false)

function isPublished (manuscript: Novel): boolean {
  return manuscript.status.toLowerCase() === 'published'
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
    errorMessage.value = getManuscriptApiError(error, 'Could not load your novels.')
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
    await router.push({ name: 'WritingNovel', params: { novelId: manuscript.id } })
  } catch (error) {
    createError.value = getManuscriptApiError(error, 'Could not create this novel.')
  } finally {
    submitting.value = false
  }
}

onMounted(loadManuscripts)
</script>
