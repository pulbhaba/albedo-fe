<template>
  <header class="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
    <div class="min-w-0">
      <p v-if="eyebrow" class="text-sm font-medium uppercase tracking-wide text-blue-3">{{ eyebrow }}</p>
      <h1 class="mt-2 text-2xl font-semibold tracking-normal text-gray-1 sm:text-3xl">{{ title }}</h1>
      <p v-if="description" class="mt-2 max-w-2xl text-gray-2">{{ description }}</p>
    </div>
    <div v-if="$slots.actions" class="flex flex-wrap gap-2">
      <slot name="actions" />
    </div>
  </header>
</template>

<script setup lang="ts">
withDefaults(defineProps<{
  title: string
  eyebrow?: string
  description?: string
}>(), {
  eyebrow: '',
  description: ''
})
</script>
