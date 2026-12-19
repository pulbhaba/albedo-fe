<template>
  <AppCard class="flex justify-center py-10">
    <AppSpinner :label="label" show-label />
  </AppCard>
</template>

<script setup lang="ts">
import AppCard from './AppCard.vue'
import AppSpinner from './AppSpinner.vue'

withDefaults(defineProps<{ label?: string }>(), { label: 'Loading…' })
</script>
