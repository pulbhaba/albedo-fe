<template>
  <section
    class="rounded-lg border border-dashed border-black-4 bg-black-2 text-center"
    :class="compact ? 'px-4 py-6' : 'px-4 py-10 sm:px-6'"
  >
    <span
      v-if="icon"
      class="mx-auto mb-3 flex items-center justify-center rounded-full bg-black-3 text-gray-2"
      :class="compact ? 'h-9 w-9' : 'h-12 w-12'"
      aria-hidden="true"
    >
      <svg
        :class="compact ? 'h-4 w-4' : 'h-6 w-6'"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.75"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        <path v-for="(d, index) in ICONS[icon]" :key="index" :d="d" />
      </svg>
    </span>
    <component
      :is="headingTag"
      class="font-semibold text-gray-1"
      :class="compact ? 'text-base' : 'text-xl'"
    >
      {{ title }}
    </component>
    <p
      v-if="description"
      class="mx-auto mt-2 max-w-xl text-gray-2"
      :class="compact ? 'text-sm' : ''"
    >
      {{ description }}
    </p>
    <div v-if="$slots.default" class="flex flex-wrap justify-center gap-2" :class="compact ? 'mt-4' : 'mt-5'">
      <slot />
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'

type Icon = 'book' | 'search' | 'inbox' | 'list' | 'pen' | 'tag' | 'users'

const props = withDefaults(defineProps<{
  title: string
  description?: string
  /** Smaller padding and type, for an empty list inside a card or form. */
  compact?: boolean
  /** Heading level of the title; use 3 inside a section that has its own heading. */
  level?: 2 | 3
  icon?: Icon | ''
}>(), {
  description: '',
  compact: false,
  level: 2,
  icon: ''
})

const headingTag = computed(() => `h${props.level}`)

/** Outline icons, 24 × 24, drawn with the current text colour. */
const ICONS: Record<Icon, string[]> = {
  book: ['M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z', 'M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5'],
  search: ['M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14z', 'M20 20l-4-4'],
  inbox: ['M4 13l2.5-8h11L20 13', 'M4 13v6h16v-6h-5l-1.5 2h-3L9 13z'],
  list: ['M9 6h11', 'M9 12h11', 'M9 18h11', 'M4.5 6h.01', 'M4.5 12h.01', 'M4.5 18h.01'],
  pen: ['M4 20h4L19 9l-4-4L4 16z', 'M13.5 6.5l4 4'],
  tag: ['M3 12V4h8l10 10-8 8z', 'M7.5 8.5h.01'],
  users: ['M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', 'M2 21a7 7 0 0 1 14 0', 'M16 3.5a4 4 0 0 1 0 7.5', 'M18 14a6 6 0 0 1 4 7']
}
</script>
