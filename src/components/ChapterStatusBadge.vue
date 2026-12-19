<template>
  <span class="inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium" :class="TONES[state]">
    {{ chapterStateLabel(state) }}
  </span>
</template>

<script setup lang="ts">
import { computed } from 'vue'

import type { ManuscriptChapter } from '@/api/novels'
import { ChapterState, chapterState, chapterStateLabel } from '@/domain/manuscripts'

const props = defineProps<{
  chapter: Pick<ManuscriptChapter, 'status' | 'hasUnpublishedChanges'>
}>()

const TONES: Record<ChapterState, string> = {
  draft: 'bg-black-3 text-gray-2',
  published: 'bg-green-1/15 text-green-1',
  changes: 'bg-amber-1/15 text-amber-1'
}

const state = computed(() => chapterState(props.chapter))
</script>
