<template>
  <div class="space-y-5 text-sm">
    <fieldset>
      <legend class="mb-2 font-medium">Theme</legend>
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
          {{ theme.label }}
        </button>
      </div>
    </fieldset>

    <fieldset>
      <legend class="mb-2 font-medium">Text size</legend>
      <div class="flex items-center gap-2">
        <button
          type="button"
          :class="optionClass(false)"
          :aria-disabled="atSmallest ? 'true' : undefined"
          aria-label="Smaller text"
          @click="stepSize(-1)"
        >
          A−
        </button>
        <span class="w-16 text-center tabular-nums" aria-live="polite">{{ modelValue.fontSize }} px</span>
        <button
          type="button"
          :class="optionClass(false)"
          :aria-disabled="atLargest ? 'true' : undefined"
          aria-label="Larger text"
          @click="stepSize(1)"
        >
          A+
        </button>
      </div>
    </fieldset>

    <fieldset>
      <legend class="mb-2 font-medium">Font</legend>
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
          {{ font.label }}
        </button>
      </div>
    </fieldset>

    <fieldset>
      <legend class="mb-2 font-medium">Line spacing</legend>
      <div class="grid grid-cols-3 gap-2">
        <button
          v-for="(spacing, key) in READER_LINE_SPACING"
          :key="key"
          type="button"
          :class="optionClass(modelValue.lineSpacing === key)"
          :aria-pressed="modelValue.lineSpacing === key ? 'true' : 'false'"
          @click="update({ lineSpacing: key })"
        >
          {{ spacing.label }}
        </button>
      </div>
    </fieldset>

    <fieldset>
      <legend class="mb-2 font-medium">Width</legend>
      <div class="grid grid-cols-3 gap-2">
        <button
          v-for="(width, key) in READER_WIDTHS"
          :key="key"
          type="button"
          :class="optionClass(modelValue.width === key)"
          :aria-pressed="modelValue.width === key ? 'true' : 'false'"
          @click="update({ width: key })"
        >
          {{ width.label }}
        </button>
      </div>
    </fieldset>

    <button type="button" class="text-sm underline opacity-80 hover:opacity-100" @click="$emit('update:modelValue', { ...DEFAULT_READER_SETTINGS })">
      Reset to defaults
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
