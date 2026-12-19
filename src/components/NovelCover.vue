<template>
  <div
    class="relative aspect-[2/3] w-full overflow-hidden rounded-md bg-black-3"
    :class="rounded"
  >
    <img
      v-if="imageUrl && !failed"
      :src="imageUrl"
      :alt="decorative ? '' : `Cover of ${novel.title}`"
      class="h-full w-full object-cover"
      loading="lazy"
      decoding="async"
      referrerpolicy="no-referrer"
      @error="failed = true"
    >
    <div
      v-else
      class="flex h-full w-full flex-col justify-between p-3 text-white"
      :style="{ background: fallback.background }"
      :role="decorative ? undefined : 'img'"
      :aria-label="decorative ? undefined : `Cover of ${novel.title}`"
      :aria-hidden="decorative ? 'true' : undefined"
    >
      <span class="font-serif text-3xl font-semibold tracking-wide opacity-90" :class="large ? 'sm:text-5xl' : ''">
        {{ fallback.initials }}
      </span>
      <span class="line-clamp-3 font-serif text-sm font-medium leading-snug opacity-90" :class="large ? 'sm:text-base' : ''">
        {{ novel.title }}
      </span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'

import type { Novel } from '@/api/novels'
import { coverFallback, safeCoverUrl } from '@/domain/novelFormat'

/**
 * A novel cover. Without a usable `coverUrl`, or when the image fails to load,
 * it shows a generated cover with the title's initials.
 */
const props = withDefaults(defineProps<{
  novel: Pick<Novel, 'id' | 'title' | 'coverUrl'>
  /** Hide from assistive technology when the title is shown next to it. */
  decorative?: boolean
  large?: boolean
  rounded?: string
}>(), {
  decorative: true,
  large: false,
  rounded: ''
})

const failed = ref(false)
const imageUrl = computed(() => safeCoverUrl(props.novel.coverUrl))
const fallback = computed(() => coverFallback(props.novel))

watch(imageUrl, () => {
  failed.value = false
})
</script>
