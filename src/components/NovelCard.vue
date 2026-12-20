<template>
  <router-link
    :to="{ name: 'Novel', params: { novelId: novel.id } }"
    class="group flex h-full flex-col overflow-hidden rounded-lg border border-black-4 bg-black-2 shadow-sm transition hover:border-blue-2 focus-visible:border-blue-2"
  >
    <NovelCover :novel="novel" rounded="rounded-none" />
    <div class="flex flex-1 flex-col gap-2 p-3">
      <div>
        <h2 class="line-clamp-2 text-base font-semibold leading-snug text-gray-1 group-hover:text-blue-3">{{ novel.title }}</h2>
        <p class="mt-0.5 truncate text-sm text-gray-2">{{ authorLabel(novel) }}</p>
      </div>
      <p v-if="genreNames.length" class="truncate text-xs text-gray-2">{{ genreNames.join(' · ') }}</p>
      <div class="mt-auto flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-gray-2">
        <CompletionBadge :status="novel.completionStatus" />
        <span>{{ countLabel('chapters', novel.publishedChapterCount || 0) }}</span>
      </div>
      <p v-if="updated" class="text-xs text-gray-2">{{ $t('novel.updatedAgo', { time: updated }) }}</p>
    </div>
  </router-link>
</template>

<script setup lang="ts">
import { computed } from 'vue'

import type { Novel } from '@/api/novels'
import CompletionBadge from '@/components/CompletionBadge.vue'
import NovelCover from '@/components/NovelCover.vue'
import { authorLabel, countLabel, relativeTime } from '@/domain/novelFormat'
import { useGenresStore } from '@/store/genres'

/** A catalog card. The whole card is one link, so it is reachable with Tab. */
const props = defineProps<{ novel: Novel }>()

const genres = useGenresStore()
const genreNames = computed(() => (props.novel.genres || []).map((slug) => genres.nameFor(slug)))
const updated = computed(() => relativeTime(props.novel.latestChapterPublishedAt || props.novel.updatedAt))
</script>
