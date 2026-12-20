<template>
  <div class="space-y-5 text-sm">
    <fieldset>
      <legend class="mb-2 font-medium">{{ $t('readerSettings.theme') }}</legend>
      <div class="grid grid-cols-3 gap-2">
        <button
          v-for="(theme, key) in READER_THEMES"
          :key="key"
          type="button"
          class="rounded-md border-2 px-3 py-2 font-medium"
          :style="{ background: theme.background, color: theme.text, borderColor: modelValue.theme === key ? '#3B82F6' : theme.border }"
          :aria-pressed="modelValue.theme === key ? 'true' : 'false'"
          @click="update({ theme: key })"
        >
          {{ $t(`readerSettings.themes.${key}`) }}
        </button>
      </div>
    </fieldset>

    <fieldset>
      <legend class="mb-2 font-medium">{{ $t('readerSettings.textSize') }}</legend>
      <div class="flex items-center gap-2">
        <button
          type="button"
          :class="optionClass(false)"
          :aria-disabled="atSmallest ? 'true' : undefined"
          :aria-label="$t('readerSettings.smaller')"
          @click="stepSize(-1)"
        >
          {{ $t('readerSettings.smallerShort') }}
        </button>
        <span class="w-16 text-center tabular-nums" aria-live="polite">{{ $t('readerSettings.pixels', { size: formatNumber(modelValue.fontSize) }) }}</span>
        <button
          type="button"
          :class="optionClass(false)"
          :aria-disabled="atLargest ? 'true' : undefined"
          :aria-label="$t('readerSettings.larger')"
          @click="stepSize(1)"
        >
          {{ $t('readerSettings.largerShort') }}
        </button>
      </div>
    </fieldset>

    <fieldset>
      <legend class="mb-2 font-medium">{{ $t('readerSettings.font') }}</legend>
      <div class="grid grid-cols-2 gap-2">
        <button
          v-for="(font, key) in READER_FONTS"
          :key="key"
          type="button"
          :class="optionClass(modelValue.fontFamily === key)"
          :style="{ fontFamily: font.css }"
          :aria-pressed="modelValue.fontFamily === key ? 'true' : 'false'"
          @click="update({ fontFamily: key })"
        >
          {{ $t(`readerSettings.fonts.${key}`) }}
        </button>
      </div>
    </fieldset>

    <fieldset>
      <legend class="mb-2 font-medium">{{ $t('readerSettings.lineSpacing') }}</legend>
      <div class="grid grid-cols-3 gap-2">
        <button
          v-for="(_spacing, key) in READER_LINE_SPACING"
          :key="key"
          type="button"
          :class="optionClass(modelValue.lineSpacing === key)"
          :aria-pressed="modelValue.lineSpacing === key ? 'true' : 'false'"
          @click="update({ lineSpacing: key })"
        >
          {{ $t(`readerSettings.spacings.${key}`) }}
        </button>
      </div>
    </fieldset>

    <fieldset>
      <legend class="mb-2 font-medium">{{ $t('readerSettings.width') }}</legend>
      <div class="grid grid-cols-3 gap-2">
        <button
          v-for="(_width, key) in READER_WIDTHS"
          :key="key"
          type="button"
          :class="optionClass(modelValue.width === key)"
          :aria-pressed="modelValue.width === key ? 'true' : 'false'"
          @click="update({ width: key })"
        >
          {{ $t(`readerSettings.widths.${key}`) }}
        </button>
      </div>
    </fieldset>

    <button type="button" class="text-sm underline opacity-80 hover:opacity-100" @click="$emit('update:modelValue', { ...DEFAULT_READER_SETTINGS })">
      {{ $t('readerSettings.reset') }}
    </button>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'

import {
  DEFAULT_READER_SETTINGS,
  FONT_SIZES,
  READER_FONTS,
  READER_LINE_SPACING,
  READER_THEMES,
  READER_WIDTHS,
  ReaderSettings,
  stepFontSize
} from '@/domain/reader'
import { formatNumber } from '@/i18n/format'

const props = defineProps<{ modelValue: ReaderSettings }>()
const emit = defineEmits<{(event: 'update:modelValue', value: ReaderSettings): void}>()

function update (changes: Partial<ReaderSettings>): void {
  emit('update:modelValue', { ...props.modelValue, ...changes })
}

// The size buttons use aria-disabled rather than disabled at the ends of the
// scale, so a keyboard user's focus stays on the button.
const atSmallest = computed(() => props.modelValue.fontSize <= FONT_SIZES[0])
const atLargest = computed(() => props.modelValue.fontSize >= FONT_SIZES[FONT_SIZES.length - 1])

function stepSize (direction: 1 | -1): void {
  if ((direction < 0 && atSmallest.value) || (direction > 0 && atLargest.value)) {
    return
  }

  update({ fontSize: stepFontSize(props.modelValue.fontSize, direction) })
}

function optionClass (selected: boolean): string {
  return [
    'rounded-md border px-3 py-2 font-medium transition aria-disabled:cursor-not-allowed aria-disabled:opacity-40',
    selected ? 'border-blue-2 bg-blue-2/15' : 'border-[color:var(--reader-border)] hover:bg-[color:var(--reader-surface)]'
  ].join(' ')
}
</script>
