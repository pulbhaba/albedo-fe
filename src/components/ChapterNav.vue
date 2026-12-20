<template>
  <nav class="grid grid-cols-2 gap-3" :aria-label="label">
    <router-link
      v-if="position.previous"
      :to="chapterLink(position.previous)"
      rel="prev"
      :class="[linkClass, 'justify-self-start']"
    >
      <span aria-hidden="true">←</span>
      <span>{{ $t('reader.previous') }}<span class="hidden sm:inline"> · {{ $t('reader.chapterNumber', { number: position.previous.number }) }}</span></span>
    </router-link>
    <span v-else :class="[linkClass, disabledClass, 'justify-self-start']" aria-disabled="true">
      <span aria-hidden="true">←</span> {{ $t('reader.previous') }}
    </span>

    <router-link
      v-if="position.next"
      :to="chapterLink(position.next)"
      rel="next"
      :class="[linkClass, 'justify-self-end']"
    >
      <span>{{ $t('reader.next') }}<span class="hidden sm:inline"> · {{ $t('reader.chapterNumber', { number: position.next.number }) }}</span></span>
      <span aria-hidden="true">→</span>
    </router-link>
    <span v-else :class="[linkClass, disabledClass, 'justify-self-end']" aria-disabled="true">
      {{ $t('reader.next') }} <span aria-hidden="true">→</span>
    </span>
  </nav>
</template>

<script setup lang="ts">
import type { ChapterLink, ChapterNavigation } from '@/domain/reader'

/** Previous and next chapter links; a missing neighbour shows as disabled. */
const props = defineProps<{
  novelId: string | number
  position: ChapterNavigation
  label: string
}>()

const linkClass = 'inline-flex items-center gap-2 rounded-md border px-4 py-2 text-sm font-medium transition border-[color:var(--reader-border)] hover:bg-[color:var(--reader-surface)]'
const disabledClass = 'cursor-not-allowed opacity-40 hover:bg-transparent'

function chapterLink (chapter: ChapterLink) {
  return { name: 'NovelChapter', params: { novelId: props.novelId, chapterId: chapter.chapterId } }
}
</script>
