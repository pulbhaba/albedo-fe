<template>
  <router-link v-if="to && !disabled" :to="to" :class="classes">
    <slot />
  </router-link>
  <button
    v-else
    :type="type"
    :class="classes"
    :disabled="disabled || loading"
    :aria-busy="loading ? 'true' : undefined"
  >
    <AppSpinner v-if="loading" size="sm" decorative />
    <slot />
  </button>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { RouteLocationRaw } from 'vue-router'

import AppSpinner from './AppSpinner.vue'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger'
type Size = 'sm' | 'md' | 'lg'

const props = withDefaults(defineProps<{
  variant?: Variant
  size?: Size
  type?: 'button' | 'submit' | 'reset'
  to?: RouteLocationRaw
  disabled?: boolean
  loading?: boolean
  block?: boolean
}>(), {
  variant: 'primary',
  size: 'md',
  type: 'button',
  to: undefined,
  disabled: false,
  loading: false,
  block: false
})

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-blue-2 text-white hover:bg-blue-1',
  secondary: 'border border-black-4 bg-black-2 text-gray-1 hover:bg-black-3',
  ghost: 'text-gray-2 hover:bg-black-3 hover:text-gray-1',
  danger: 'border border-red-1/40 text-red-1 hover:bg-red-1/10'
}

const SIZES: Record<Size, string> = {
  sm: 'px-3 py-1.5 text-sm',
  md: 'px-4 py-2 text-sm',
  lg: 'px-5 py-3 text-base'
}

const classes = computed(() => [
  'inline-flex items-center justify-center gap-2 rounded-md font-medium transition',
  'disabled:cursor-not-allowed disabled:opacity-60',
  VARIANTS[props.variant],
  SIZES[props.size],
  props.block ? 'w-full' : ''
])
</script>
