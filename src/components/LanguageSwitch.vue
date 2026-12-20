<template>
  <div class="inline-flex items-center gap-2">
    <label :for="id" class="sr-only">{{ $t('language.label') }}</label>
    <svg class="h-4 w-4 shrink-0 text-gray-2" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />
    </svg>
    <select
      :id="id"
      :value="locale"
      class="rounded-md border border-black-4 bg-black-2 py-1 pl-2 pr-7 text-sm text-gray-1 hover:bg-black-3"
      @change="onChange"
    >
      <option v-for="option in options" :key="option.value" :value="option.value" :lang="option.value">
        {{ option.label }}
      </option>
    </select>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { isSupportedLocale, LOCALE_NAMES, setLocale, SUPPORTED_LOCALES } from '@/i18n'

withDefaults(defineProps<{ id?: string }>(), { id: 'language-switch' })

const { locale } = useI18n()

// Each language is listed in its own script, whatever the current language.
const options = SUPPORTED_LOCALES.map((value) => ({ value, label: LOCALE_NAMES[value] }))

function onChange (event: Event): void {
  const value = (event.target as HTMLSelectElement).value
  if (isSupportedLocale(value)) {
    setLocale(value)
  }
}
</script>
