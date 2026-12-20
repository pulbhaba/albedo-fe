<template>
  <div
    class="relative aspect-[2/3] w-full overflow-hidden rounded-md bg-black-3"
    :class="rounded"
  >
    <img
      v-if="imageUrl && !failed"
      :src="imageUrl"
      :alt="decorative ? '' : $t('novel.coverOf', { title: novel.title })"
      width="400"
      height="600"
      class="h-full w-full object-cover"
      loading="lazy"
      decoding="async"
      referrerpolicy="no-referrer"
      @error="onError"
    >
    <div
      v-else
      class="flex h-full w-full flex-col justify-between p-3 text-white"
      :style="{ background: fallback.background }"
      :role="decorative ? undefined : 'img'"
      :aria-label="decorative ? undefined : $t('novel.coverOf', { title: novel.title })"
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
import { computed, onBeforeUnmount, ref, watch } from 'vue'

import { getManuscriptCover, Novel } from '@/api/novels'
import { loadsOwnerCoverDirectly, resolveCoverSource } from '@/domain/covers'
import { coverFallback } from '@/domain/novelFormat'

/**
 * A novel cover: the uploaded image (`coverImageUrl`), else the external
 * `coverUrl`, else a generated cover with the title's initials (also shown
 * when the image fails to load).
 */
const props = withDefaults(defineProps<{
  novel: Pick<Novel, 'id' | 'title' | 'coverUrl' | 'coverImageUrl'> & Partial<Pick<Novel, 'status' | 'moderation'>>
  /** Hide from assistive technology when the title is shown next to it. */
  decorative?: boolean
  large?: boolean
  rounded?: string
  /** An image URL to show instead of the novel's own cover (form previews). */
  src?: string | null
  /**
   * The viewer is the author. Public cover URLs return `404` until the novel
   * is publicly visible, so the uploaded cover of a draft or taken-down novel
   * is fetched straight through the authenticated manuscript route, and an
   * uploaded cover that fails to load publicly is retried there.
   */
  owner?: boolean
}>(), {
  decorative: true,
  large: false,
  rounded: '',
  src: undefined,
  owner: false
})

const failed = ref(false)
const ownerUrl = ref<string | null>(null)
let ownerRequest: AbortController | null = null

/** Skip the public URL: it would `404` for this owner's hidden novel. */
const ownerOnly = computed(() => props.owner && props.src === undefined && loadsOwnerCoverDirectly(props.novel))
const sourceUrl = computed(() => {
  if (props.src !== undefined) {
    return props.src
  }

  return ownerOnly.value ? null : resolveCoverSource(props.novel)
})
const imageUrl = computed(() => ownerUrl.value ?? sourceUrl.value)
const fallback = computed(() => coverFallback(props.novel))
/** Changes whenever a different image should be loaded. */
const coverKey = computed(() => (ownerOnly.value
  ? `owner:${props.novel.id}:${props.novel.coverImageUrl}`
  : `public:${sourceUrl.value}`))

function releaseOwnerUrl (): void {
  ownerRequest?.abort()
  ownerRequest = null

  if (ownerUrl.value) {
    URL.revokeObjectURL(ownerUrl.value)
    ownerUrl.value = null
  }
}

async function loadOwnerCover (): Promise<void> {
  const request = new AbortController()
  ownerRequest = request

  try {
    const blob = await getManuscriptCover(props.novel.id, request.signal)

    if (request.signal.aborted) {
      return
    }

    if (blob) {
      ownerUrl.value = URL.createObjectURL(blob)
    } else {
      failed.value = true
    }
  } catch {
    if (!request.signal.aborted) {
      failed.value = true
    }
  }
}

async function onError (): Promise<void> {
  if (!props.owner || props.src !== undefined || ownerUrl.value || ownerOnly.value || !props.novel.coverImageUrl) {
    failed.value = true
    return
  }

  await loadOwnerCover()
}

watch(coverKey, () => {
  releaseOwnerUrl()
  failed.value = false

  if (ownerOnly.value) {
    loadOwnerCover()
  }
}, { immediate: true })

onBeforeUnmount(releaseOwnerUrl)
</script>
