<template>
  <div class="space-y-6">
    <router-link :to="novelLink" class="inline-flex text-sm font-medium text-blue-3 hover:underline">
      ← {{ content?.novelTitle || $t('routes.novel') }}
    </router-link>

    <LoadingState v-if="isLoading && !content" :label="$t('reader.loadingChapter')" />

    <EmptyState
      v-else-if="notFound"
      :title="$t('adminChapter.notFoundTitle')"
      :description="$t('adminChapter.notFound')"
    >
      <AppButton :to="novelLink" variant="secondary">{{ $t('adminChapter.backToNovel') }}</AppButton>
    </EmptyState>

    <AppAlert v-else-if="loadError" tone="error" :title="$t('reader.loadFailedTitle')">
      {{ translate(loadError) }}
      <template #actions>
        <AppButton variant="secondary" size="sm" @click="loadChapter">{{ $t('common.tryAgain') }}</AppButton>
      </template>
    </AppAlert>

    <template v-else-if="content">
      <AppAlert tone="info">
        {{ $t('adminChapter.adminView') }}
      </AppAlert>

      <AppCard as="article" class="mx-auto max-w-3xl sm:px-10 sm:py-10" :aria-busy="isLoading ? 'true' : 'false'">
        <header class="mb-8">
          <p class="text-sm font-medium uppercase tracking-wider text-gray-2">
            {{ $t('reader.chapterOf', { number: content.number, total: content.totalPublishedChapters }) }}
          </p>
          <h1 ref="heading" tabindex="-1" class="mt-1 break-words font-serif text-2xl font-semibold leading-tight text-gray-1 outline-none sm:text-3xl">
            {{ content.title }}
          </h1>
          <p class="mt-2 text-sm text-gray-2">
            {{ countLabel('words', content.wordCount) }}
            <template v-if="content.lastPublishedAt"> · {{ $t('adminChapter.lastPublished', { time: formatDateTime(content.lastPublishedAt) }) }}</template>
          </p>
        </header>

        <div class="font-serif text-lg leading-relaxed text-gray-1">
          <p v-for="(paragraph, index) in paragraphs" :key="index" class="mb-[1em] whitespace-pre-line break-words">{{ paragraph }}</p>
          <p v-if="!paragraphs.length" class="text-gray-2">{{ $t('reader.noText') }}</p>
        </div>

        <nav :aria-label="$t('adminChapter.navigation')" class="mt-10 flex items-center justify-between gap-3 border-t border-black-4 pt-6">
          <AppButton
            variant="secondary"
            size="sm"
            :to="content.previousChapterId ? chapterLink(content.previousChapterId) : undefined"
            :disabled="!content.previousChapterId"
          >
            ← {{ $t('common.previous') }}
          </AppButton>
          <AppButton
            variant="secondary"
            size="sm"
            :to="content.nextChapterId ? chapterLink(content.nextChapterId) : undefined"
            :disabled="!content.nextChapterId"
          >
            {{ $t('common.next') }} →
          </AppButton>
        </nav>
      </AppCard>
    </template>
  </div>
</template>

<script setup lang="ts">
import { Text, translate } from '@/i18n/message'
import { computed, nextTick, ref, watch } from 'vue'
import { useRoute } from 'vue-router'

import AppAlert from '@/components/AppAlert.vue'
import AppButton from '@/components/AppButton.vue'
import AppCard from '@/components/AppCard.vue'
import EmptyState from '@/components/EmptyState.vue'
import LoadingState from '@/components/LoadingState.vue'
import { errorStatus } from '@/api/adminUsers'
import { getModeratedChapter } from '@/api/moderation'
import type { ChapterContent } from '@/api/novels'
import { getApiErrorMessage } from '@/api/roleRequests'
import { formatDateTime } from '@/domain/moderation'
import { countLabel } from '@/domain/novelFormat'
import { splitParagraphs } from '@/domain/reader'

const route = useRoute()

const novelId = computed(() => String(route.params.novelId || ''))
const chapterId = computed(() => String(route.params.chapterId || ''))
const novelLink = computed(() => ({ name: 'AdminNovel', params: { novelId: novelId.value } }))

const content = ref<ChapterContent | null>(null)
const isLoading = ref(false)
const loadError = ref<Text>('')
const notFound = ref(false)
const heading = ref<HTMLElement | null>(null)

const paragraphs = computed(() => splitParagraphs(content.value?.body))

let latestRequest = 0

function chapterLink (id: string) {
  return { name: 'AdminNovelChapter', params: { novelId: novelId.value, chapterId: id } }
}

async function loadChapter (): Promise<void> {
  const request = ++latestRequest
  const moving = Boolean(content.value)
  isLoading.value = true
  loadError.value = ''
  notFound.value = false

  try {
    const loaded = await getModeratedChapter(novelId.value, chapterId.value)

    if (request !== latestRequest) {
      return
    }

    content.value = loaded

    if (moving) {
      // Moving between chapters starts at the top, with focus on the title.
      window.scrollTo({ top: 0 })
      await nextTick()
      heading.value?.focus()
    }
  } catch (error) {
    if (request !== latestRequest) {
      return
    }

    content.value = null

    if (errorStatus(error) === 404) {
      notFound.value = true
    } else {
      loadError.value = getApiErrorMessage(error, 'adminChapter.errors.load')
    }
  } finally {
    if (request === latestRequest) {
      isLoading.value = false
    }
  }
}

watch([novelId, chapterId], () => {
  if (route.name === 'AdminNovelChapter') {
    loadChapter()
  }
}, { immediate: true })
</script>
