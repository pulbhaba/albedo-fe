<template>
  <div
    class="rounded-lg border px-4 py-3 text-sm"
    :class="TONES[tone]"
    :role="tone === 'error' ? 'alert' : 'status'"
  >
    <p v-if="title" class="font-semibold">{{ title }}</p>
    <div :class="title ? 'mt-1' : ''">
      <slot />
    </div>
    <div v-if="$slots.actions" class="mt-3 flex flex-wrap gap-2">
      <slot name="actions" />
    </div>
  </div>
</template>

<script setup lang="ts">
type Tone = 'info' | 'success' | 'warning' | 'error'

withDefaults(defineProps<{
  tone?: Tone
  title?: string
}>(), {
  tone: 'info',
  title: ''
})

const TONES: Record<Tone, string> = {
  info: 'border-blue-2/30 bg-blue-2/10 text-blue-3',
  success: 'border-green-1/30 bg-green-1/10 text-green-1',
  warning: 'border-amber-1/30 bg-amber-1/10 text-amber-1',
  error: 'border-red-1/30 bg-red-1/10 text-red-1'
}
</script>
