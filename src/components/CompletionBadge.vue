<template>
  <span class="inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium" :class="TONES[tone]">
    {{ completionStatusLabel(status) }}
  </span>
</template>

<script setup lang="ts">
import { computed } from 'vue'

import { completionStatusLabel } from '@/domain/novelFormat'

const props = defineProps<{ status?: string | null }>()

const TONES = {
  ongoing: 'bg-blue-2/15 text-blue-3',
  completed: 'bg-green-1/15 text-green-1',
  hiatus: 'bg-amber-1/15 text-amber-1'
} as const

const tone = computed(() => (props.status === 'completed' || props.status === 'hiatus' ? props.status : 'ongoing'))
</script>
