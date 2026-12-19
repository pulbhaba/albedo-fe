<template>
  <span
    class="inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium"
    :class="state === 'taken_down' ? 'bg-red-1/10 text-red-1' : 'bg-green-1/10 text-green-1'"
  >
    {{ moderationStateLabel(state) }}
  </span>
</template>

<script setup lang="ts">
import type { ModerationState } from '@/api/moderation'
import { moderationStateLabel } from '@/domain/moderation'

defineProps<{ state: ModerationState }>()
</script>
