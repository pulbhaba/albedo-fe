<template>
  <div class="space-y-6">
    <PageHeader
      eyebrow="Writing"
      title="My novels"
      description="Write chapter by chapter. Drafts stay private until you publish them."
    >
      <template v-if="novels.length" #actions>
        <AppButton :to="{ name: 'WritingNewNovel' }" size="lg">New novel</AppButton>
      </template>
    </PageHeader>

    <LoadingState v-if="loading" label="Loading your novels…" />

    <AppAlert v-else-if="errorMessage" tone="error" title="Unable to load your novels">
      {{ errorMessage }}
      <template #actions>
        <AppButton variant="danger" size="sm" @click="load">Try again</AppButton>
      </template>
    </AppAlert>

    <section
      v-else-if="!novels.length"
      class="rounded-lg border border-dashed border-black-4 bg-black-2 px-6 py-10"
      aria-labelledby="writer-empty-title"
    >
      <div class="mx-auto max-w-2xl text-center">
        <h2 id="writer-empty-title" class="text-xl font-semibold text-gray-1">Start your first novel</h2>
        <p class="mt-2 text-gray-2">Serial fiction, one chapter at a time. Here is how it works:</p>
      </div>
      <ol class="mx-auto mt-6 grid max-w-3xl gap-4 sm:grid-cols-3">
        <li v-for="(step, index) in STEPS" :key="step.title" class="rounded-lg border border-black-4 bg-black-1 p-4">
          <p class="text-sm font-semibold text-blue-3">Step {{ index + 1 }}</p>
          <p class="mt-1 font-medium text-gray-1">{{ step.title }}</p>
          <p class="mt-1 text-sm text-gray-2">{{ step.text }}</p>
        </li>
      </ol>
      <div class="mt-6 flex justify-center">
        <AppButton :to="{ name: 'WritingNewNovel' }" size="lg">Create your first novel</AppButton>
      </div>
    </section>

    <ul v-else class="grid gap-4 md:grid-cols-2 xl:grid-cols-3" aria-label="Your novels">
      <li
        v-for="novel in novels"
        :key="novel.id"
        class="flex gap-4 rounded-lg border border-black-4 bg-black-2 p-4 shadow-sm"
      >
        <router-link :to="dashboardLink(novel)" class="w-20 shrink-0 sm:w-24" tabindex="-1" aria-hidden="true">
          <NovelCover :novel="novel" owner />
        </router-link>
        <div class="flex min-w-0 flex-1 flex-col">
          <div class="flex items-start justify-between gap-2">
            <h2 class="min-w-0 text-lg font-semibold leading-snug text-gray-1">
              <router-link :to="dashboardLink(novel)" class="rounded hover:text-blue-3">{{ novel.title }}</router-link>
            </h2>
            <span
              class="shrink-0 rounded-full px-2 py-0.5 text-xs font-medium"
              :class="isPublishedNovel(novel) ? 'bg-green-1/15 text-green-1' : 'bg-black-3 text-gray-2'"
            >
              {{ novelStatusLabel(novel) }}
            </span>
          </div>
          <p class="mt-1 text-sm text-gray-2">
            {{ pluralize(novel.publishedChapterCount || 0, 'published chapter') }} ·
            {{ pluralize(novel.draftChapterCount || 0, 'draft') }}
          </p>
          <p v-if="novel.updatedAt" class="mt-1 text-xs text-gray-2">
            Updated <time :datetime="novel.updatedAt" :title="formatDate(novel.updatedAt)">{{ relativeTime(novel.updatedAt) }}</time>
          </p>
          <div class="mt-auto flex flex-wrap gap-2 pt-3">
            <AppButton size="sm" :loading="creatingFor === novel.id" :disabled="creatingFor !== null" @click="newChapter(novel)">
              New chapter
            </AppButton>
            <AppButton size="sm" variant="secondary" :to="dashboardLink(novel)">Chapters</AppButton>
            <AppButton size="sm" variant="ghost" :to="{ ...dashboardLink(novel), query: { tab: 'settings' } }">Settings</AppButton>
          </div>
          <p v-if="actionError[String(novel.id)]" class="mt-2 text-sm text-red-1" role="alert">{{ actionError[String(novel.id)] }}</p>
        </div>
      </li>
    </ul>
  </div>
</template>

<script setup lang="ts">
import { translate } from '@/i18n/message'
import { onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'

import {
  createManuscriptChapter,
  getChapterApiError,
  getManuscriptApiError,
  listManuscripts,
  Novel
} from '@/api/novels'
import AppAlert from '@/components/AppAlert.vue'
import AppButton from '@/components/AppButton.vue'
import LoadingState from '@/components/LoadingState.vue'
import NovelCover from '@/components/NovelCover.vue'
import PageHeader from '@/components/PageHeader.vue'
import { isPublishedNovel, novelStatusLabel } from '@/domain/manuscripts'
import { formatDate, pluralize, relativeTime } from '@/domain/novelFormat'

const STEPS = [
  { title: 'Set up the novel', text: 'Title, synopsis, cover, genres, and tags. You can change them any time.' },
  { title: 'Write chapters', text: 'A new chapter opens in a full-page editor that saves as you type.' },
  { title: 'Publish', text: 'Readers see a chapter once you publish it. Edits stay private until you publish the changes.' }
]

const router = useRouter()
const novels = ref<Novel[]>([])
const loading = ref(true)
const errorMessage = ref('')
const creatingFor = ref<string | number | null>(null)
const actionError = reactive<Record<string, string>>({})

function dashboardLink (novel: Novel) {
  return { name: 'WritingNovel', params: { novelId: String(novel.id) } }
}

async function load (): Promise<void> {
  loading.value = true
  errorMessage.value = ''

  try {
    const page = await listManuscripts({ limit: 100 })
    novels.value = [...(page.items || [])].sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')))
  } catch (error) {
    novels.value = []
    errorMessage.value = translate(getManuscriptApiError(error, 'Could not load your novels.'))
  } finally {
    loading.value = false
  }
}

async function newChapter (novel: Novel): Promise<void> {
  creatingFor.value = novel.id
  actionError[String(novel.id)] = ''

  try {
    const chapter = await createManuscriptChapter(novel.id)
    await router.push({ name: 'WritingChapter', params: { novelId: String(novel.id), chapterId: chapter.chapterId } })
  } catch (error) {
    actionError[String(novel.id)] = translate(getChapterApiError(error, 'Could not create a chapter.'))
  } finally {
    creatingFor.value = null
  }
}

onMounted(load)
</script>
