<template>
  <span
    class="inline-flex items-center gap-3 text-gray-2"
    :role="decorative ? undefined : 'status'"
    :aria-hidden="decorative ? 'true' : undefined"
  >
    <svg
      class="animate-spin text-blue-3"
      :class="size === 'sm' ? 'h-4 w-4' : 'h-6 w-6'"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" />
      <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 0 1 8-8v4a4 4 0 0 0-4 4H4z" />
    </svg>
    <span v-if="!decorative" :class="showLabel ? '' : 'sr-only'">{{ label || $t('common.loading') }}</span>
  </span>
</template>

<script setup lang="ts">
withDefaults(defineProps<{
  label?: string
  size?: 'sm' | 'md'
  /** Show the label next to the spinner instead of only to screen readers. */
  showLabel?: boolean
  /** Purely visual, for use inside a control that already announces its state. */
  decorative?: boolean
}>(), {
  label: '',
  size: 'md',
  showLabel: false,
  decorative: false
})
</script>
