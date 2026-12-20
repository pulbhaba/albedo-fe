<template>
  <ol class="divide-y" :class="dividerClass">
    <li v-for="chapter in chapters" :key="chapter.chapterId">
      <router-link
        :to="{ name: 'NovelChapter', params: { novelId, chapterId: chapter.chapterId } }"
        class="flex items-baseline gap-3 rounded-md px-3 py-2.5 transition"
        :class="chapter.chapterId === currentChapterId ? activeClass : hoverClass"
        :aria-current="chapter.chapterId === currentChapterId ? 'page' : undefined"
        @click="$emit('navigate')"
      >
        <span class="w-10 shrink-0 text-right text-sm tabular-nums opacity-70">{{ chapter.number }}</span>
        <span class="min-w-0 flex-1">
          <span class="block truncate">{{ chapter.title }}</span>
          <span v-if="chapter.chapterId === lastReadChapterId && chapter.chapterId !== currentChapterId" class="block text-xs opacity-70">
            {{ $t('reader.lastRead') }}
          </span>
        </span>
        <span v-if="formatDate(chapter.publishedAt)" class="hidden shrink-0 text-xs opacity-70 sm:inline">
          <time :datetime="chapter.publishedAt || undefined">{{ formatDate(chapter.publishedAt) }}</time>
        </span>
      </router-link>
    </li>
  </ol>
</template>

<script setup lang="ts">
import type { PublishedChapter } from '@/api/novels'
import { formatDate } from '@/domain/novelFormat'

/** Table of contents: chapter number, title, and publication date when known. */
withDefaults(defineProps<{
  chapters: readonly PublishedChapter[]
  novelId: string | number
  currentChapterId?: string
  lastReadChapterId?: string
  dividerClass?: string
  activeClass?: string
  hoverClass?: string
}>(), {
  currentChapterId: '',
  lastReadChapterId: '',
  dividerClass: 'divide-black-4',
  activeClass: 'bg-blue-2/10 text-blue-3 font-medium',
  hoverClass: 'text-gray-1 hover:bg-black-3'
})

defineEmits<{(event: 'navigate'): void}>()
</script>
