<template>
  <button
    :id="id"
    type="button"
    role="switch"
    :aria-checked="modelValue ? 'true' : 'false'"
    :aria-labelledby="labelledby"
    :aria-describedby="describedby"
    :aria-busy="loading ? 'true' : undefined"
    :disabled="disabled || loading"
    class="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border-2 border-transparent transition disabled:cursor-not-allowed disabled:opacity-60"
    :class="modelValue ? 'bg-blue-2' : 'bg-black-4'"
    @click="$emit('toggle', !modelValue)"
  >
    <span
      aria-hidden="true"
      class="inline-block h-5 w-5 rounded-full bg-white shadow transition"
      :class="modelValue ? 'translate-x-5' : 'translate-x-0'"
    />
  </button>
</template>

<script setup lang="ts">
/**
 * An on/off switch. It reports the requested state with `toggle` and does not
 * change `modelValue` itself, so the parent can apply the server's answer.
 */
withDefaults(defineProps<{
  id: string
  modelValue: boolean
  labelledby?: string
  describedby?: string
  disabled?: boolean
  loading?: boolean
}>(), {
  labelledby: undefined,
  describedby: undefined,
  disabled: false,
  loading: false
})

defineEmits<{(event: 'toggle', value: boolean): void}>()
</script>
