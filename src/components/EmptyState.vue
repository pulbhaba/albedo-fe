<template>
  <section class="rounded-lg border border-dashed border-black-4 bg-black-2 px-6 py-10 text-center">
    <h2 class="text-xl font-semibold text-gray-1">{{ title }}</h2>
    <p v-if="description" class="mx-auto mt-2 max-w-xl text-gray-2">{{ description }}</p>
    <div v-if="$slots.default" class="mt-5 flex flex-wrap justify-center gap-2">
      <slot />
    </div>
  </section>
</template>

<script setup lang="ts">
withDefaults(defineProps<{
  title: string
  description?: string
}>(), {
  description: ''
})
</script>
