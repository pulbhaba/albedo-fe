<template>
  <div>
    <label :for="id" class="block text-sm font-medium text-gray-2">
      {{ label }}
      <span v-if="optional" class="font-normal text-gray-2/80">{{ $t('common.optional') }}</span>
    </label>
    <input
      :id="id"
      :value="modelValue"
      :type="type"
      :name="name || id"
      :autocomplete="autocomplete"
      :placeholder="placeholder"
      :required="required"
      :maxlength="maxlength"
      :aria-invalid="error ? 'true' : undefined"
      :aria-describedby="describedBy"
      class="mt-2 w-full rounded-md border bg-black-3 px-3 py-2 text-gray-1 placeholder:text-gray-2/70"
      :class="error ? 'border-red-1' : 'border-black-4'"
      @input="$emit('update:modelValue', ($event.target as HTMLInputElement).value)"
    >
    <p v-if="hint && hint !== error" :id="`${id}-hint`" class="mt-1 text-xs text-gray-2">{{ hint }}</p>
    <p v-if="error" :id="`${id}-error`" class="mt-1 text-sm text-red-1">{{ error }}</p>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(defineProps<{
  id: string
  label: string
  modelValue?: string
  type?: string
  name?: string
  autocomplete?: string
  placeholder?: string
  hint?: string
  error?: string
  required?: boolean
  optional?: boolean
  maxlength?: number
}>(), {
  modelValue: '',
  type: 'text',
  name: '',
  autocomplete: 'off',
  placeholder: '',
  hint: '',
  error: '',
  required: false,
  optional: false,
  maxlength: undefined
})

defineEmits(['update:modelValue'])

const describedBy = computed(() => {
  const ids = [props.hint && props.hint !== props.error ? `${props.id}-hint` : '', props.error ? `${props.id}-error` : ''].filter(Boolean)
  return ids.length ? ids.join(' ') : undefined
})
</script>
