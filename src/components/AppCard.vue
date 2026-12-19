<template>
  <router-link
    v-if="to"
    :to="to"
    class="block rounded-lg border border-black-4 bg-black-2 shadow-sm transition hover:border-blue-2"
    :class="padded ? 'p-5' : ''"
  >
    <slot />
  </router-link>
  <component
    :is="as"
    v-else
    class="rounded-lg border border-black-4 bg-black-2 shadow-sm"
    :class="padded ? 'p-5' : ''"
  >
    <slot />
  </component>
</template>

<script setup lang="ts">
import type { RouteLocationRaw } from 'vue-router'

/**
 * A surface for grouped content. With `to`, the whole card is one link, so it
 * is reachable with Tab and opens with Enter.
 */
withDefaults(defineProps<{
  to?: RouteLocationRaw
  as?: string
  padded?: boolean
}>(), {
  to: undefined,
  as: 'section',
  padded: true
})
</script>
