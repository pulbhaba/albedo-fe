<template>
  <div class="flex min-h-screen items-start justify-center px-4 py-10 sm:items-center">
    <div class="w-full max-w-md">
      <div class="mb-6 flex items-center justify-between gap-4">
        <p class="flex items-center gap-3 text-2xl font-semibold tracking-normal text-gray-1">
          <img src="@/assets/logo.svg" alt="" class="h-10 w-10">
          {{ $t('app.name') }}
        </p>
        <LanguageSwitch id="language-switch-auth" />
      </div>
      <AppCard class="p-6 shadow-card sm:p-8" :padded="false">
        <h1 class="text-2xl font-bold text-gray-1">{{ title }}</h1>
        <p v-if="description" class="mt-2 text-sm text-gray-2">{{ description }}</p>
        <div class="mt-6">
          <slot />
        </div>
      </AppCard>
      <div v-if="$slots.footer" class="mt-6 text-center text-sm text-gray-2">
        <slot name="footer" />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import AppCard from './AppCard.vue'
import LanguageSwitch from './LanguageSwitch.vue'

withDefaults(defineProps<{
  title: string
  description?: string
}>(), {
  description: ''
})
</script>
