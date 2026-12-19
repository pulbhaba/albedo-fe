<template>
  <dialog
    ref="dialog"
    class="w-[calc(100%-2rem)] max-w-lg rounded-lg border border-black-4 bg-black-2 p-0 text-gray-1 shadow-card backdrop:bg-black-5/70"
    :aria-labelledby="`${id}-title`"
    :aria-describedby="$slots.default ? `${id}-body` : undefined"
    @cancel.prevent="$emit('close')"
    @click="closeOnBackdrop"
  >
    <div class="p-5">
      <h2 :id="`${id}-title`" class="text-lg font-semibold text-gray-1">{{ title }}</h2>
      <div v-if="$slots.default" :id="`${id}-body`" class="mt-3 space-y-3 text-sm text-gray-2">
        <slot />
      </div>
      <div class="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <slot name="actions" />
      </div>
    </div>
  </dialog>
</template>

<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'

/**
 * A modal dialog on the native `<dialog>` element, which keeps focus inside,
 * makes the page behind it inert, and closes on Escape (emitted as `close`).
 */
const props = defineProps<{
  id: string
  open: boolean
  title: string
}>()

const emit = defineEmits<{ close: [] }>()

const dialog = ref<HTMLDialogElement | null>(null)
let returnFocus: HTMLElement | null = null

function sync (open: boolean): void {
  const element = dialog.value

  if (!element) {
    return
  }

  if (open && !element.open) {
    returnFocus = document.activeElement as HTMLElement | null
    element.showModal()
  } else if (!open && element.open) {
    element.close()
    returnFocus?.focus?.()
    returnFocus = null
  }
}

function closeOnBackdrop (event: MouseEvent): void {
  if (event.target === dialog.value) {
    emit('close')
  }
}

watch(() => props.open, (open) => nextTick(() => sync(open)))
onMounted(() => sync(props.open))
onBeforeUnmount(() => {
  if (dialog.value?.open) {
    dialog.value.close()
  }
})
</script>
