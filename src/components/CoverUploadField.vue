<template>
  <div class="space-y-3">
    <div
      class="rounded-md border border-dashed px-4 py-5 text-center transition"
      :class="dragging ? 'border-blue-2 bg-blue-2/10' : fileError ? 'border-red-1' : 'border-black-4 bg-black-3/40'"
      data-testid="cover-dropzone"
      @dragenter.prevent="dragging = !busy"
      @dragover.prevent="dragging = !busy"
      @dragleave.prevent="dragging = false"
      @drop.prevent="onDrop"
    >
      <input
        :id="inputId"
        ref="input"
        type="file"
        class="sr-only"
        tabindex="-1"
        aria-hidden="true"
        :accept="COVER_ACCEPT"
        :disabled="busy"
        @change="onPick"
      >
      <p class="text-sm text-gray-1">
        <AppButton
          :id="`${inputId}-button`"
          variant="secondary"
          size="sm"
          :disabled="busy"
          :aria-describedby="`${inputId}-hint${fileError ? ` ${inputId}-error` : ''}`"
          @click="input?.click()"
        >
          {{ selected || coverImageUrl ? 'Choose another image' : 'Choose an image' }}
        </AppButton>
        <span class="ml-2 hidden text-gray-2 sm:inline">or drop one here</span>
      </p>
      <p :id="`${inputId}-hint`" class="mt-2 text-xs text-gray-2">
        JPEG, PNG, or WebP, up to {{ formatFileSize(MAX_COVER_BYTES) }}, each side {{ MIN_COVER_SIDE }}–{{ MAX_COVER_SIDE.toLocaleString('en-US') }} pixels.
        A 2:3 portrait image works best; other shapes are cropped.
      </p>
    </div>

    <p v-if="checking" class="text-sm text-gray-2" role="status">Checking the image…</p>
    <p v-if="fileError" :id="`${inputId}-error`" class="text-sm text-red-1" role="alert">{{ fileError }}</p>

    <div v-if="selected" class="rounded-md border border-black-4 bg-black-2 p-3 text-sm" data-testid="cover-selected">
      <p class="break-all text-gray-1">{{ selected.file.name || 'Selected image' }}</p>
      <p class="mt-1 text-xs text-gray-2">
        {{ selected.width }} × {{ selected.height }} pixels · {{ formatFileSize(selected.file.size) }}
        <template v-if="!isPortraitCover(selected.width, selected.height)"> · not 2:3, the edges are cropped</template>
      </p>
      <p v-if="novelId === undefined" class="mt-2 text-xs text-gray-2">Uploaded after the novel is created.</p>

      <div v-if="uploading" class="mt-3">
        <div class="flex items-center justify-between text-xs text-gray-2">
          <span>Uploading…</span>
          <span>{{ Math.round(progress * 100) }}%</span>
        </div>
        <div
          class="mt-1 h-2 overflow-hidden rounded-full bg-black-4"
          role="progressbar"
          aria-label="Cover upload"
          aria-valuemin="0"
          aria-valuemax="100"
          :aria-valuenow="Math.round(progress * 100)"
        >
          <div class="h-full bg-blue-2 transition-[width]" :style="{ width: `${Math.round(progress * 100)}%` }" />
        </div>
      </div>

      <div class="mt-3 flex flex-wrap gap-2">
        <template v-if="novelId !== undefined">
          <AppButton v-if="!uploading" size="sm" @click="upload">Upload cover</AppButton>
          <AppButton v-else size="sm" variant="secondary" @click="cancelUpload">Cancel upload</AppButton>
        </template>
        <AppButton v-if="!uploading" size="sm" variant="ghost" @click="clearSelection">
          {{ novelId === undefined ? 'Remove' : 'Discard' }}
        </AppButton>
      </div>
    </div>

    <AppAlert v-if="uploadError" :tone="uploadCancelled ? 'info' : 'error'">{{ uploadError }}</AppAlert>
    <AppAlert v-if="message" tone="success">{{ message }}</AppAlert>

    <div v-if="coverImageUrl && !selected" class="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-gray-2">
      <span>An uploaded cover is set.</span>
      <AppButton size="sm" variant="ghost" :disabled="busy" @click="openRemove">Remove uploaded cover</AppButton>
    </div>
    <p v-if="ownerError" class="text-xs text-amber-1">{{ ownerError }}</p>

    <AppDialog :id="`${inputId}-remove`" :open="removeOpen" title="Remove the uploaded cover?" @close="removeOpen = false">
      <p>The image is deleted. {{ hasCoverUrl ? 'Readers see the cover from the image URL instead.' : 'Readers see a generated cover until you add another.' }}</p>
      <AppAlert v-if="removeError" tone="error">{{ removeError }}</AppAlert>
      <template #actions>
        <AppButton variant="secondary" :disabled="removing" @click="removeOpen = false">Keep cover</AppButton>
        <AppButton variant="danger" :loading="removing" @click="remove">Remove cover</AppButton>
      </template>
    </AppDialog>
  </div>
</template>

<script setup lang="ts">
import { translate } from '@/i18n/message'
import { computed, onBeforeUnmount, ref, watch } from 'vue'

import {
  deleteManuscriptCover,
  getCoverApiError,
  getManuscriptCover,
  isCancelledRequest,
  Novel,
  uploadManuscriptCover
} from '@/api/novels'
import AppAlert from '@/components/AppAlert.vue'
import AppButton from '@/components/AppButton.vue'
import AppDialog from '@/components/AppDialog.vue'
import {
  COVER_ACCEPT,
  CoverPreview,
  formatFileSize,
  isPortraitCover,
  MAX_COVER_BYTES,
  MAX_COVER_SIDE,
  MIN_COVER_SIDE,
  readImageSize,
  validateCoverDimensions,
  validateCoverFile
} from '@/domain/covers'

interface SelectedCover {
  file: File
  url: string
  width: number
  height: number
}

/**
 * Cover image upload. With `novelId`, a chosen image is uploaded on request
 * (with progress and cancel) and the current upload can be removed; without
 * it (a novel being created), the chosen file is emitted for the caller to
 * upload once the novel exists.
 *
 * Emits `preview`: the image to show in the cover preview (the chosen file,
 * else the current upload fetched with the author's token, since public cover
 * URLs return `404` until the novel is publicly visible), or a `null` URL.
 */
const props = withDefaults(defineProps<{
  inputId?: string
  novelId?: string | number
  coverImageUrl?: string | null
  hasCoverUrl?: boolean
  /** Disable choosing while the surrounding form is busy. */
  disabled?: boolean
}>(), {
  inputId: 'novel-cover-file',
  novelId: undefined,
  coverImageUrl: null,
  hasCoverUrl: false,
  disabled: false
})

const emit = defineEmits<{
  uploaded: [novel: Novel]
  removed: []
  file: [file: File | null]
  preview: [preview: CoverPreview]
}>()

const input = ref<HTMLInputElement | null>(null)
const selected = ref<SelectedCover | null>(null)
const dragging = ref(false)
const checking = ref(false)
const fileError = ref('')
const uploading = ref(false)
const progress = ref(0)
const uploadError = ref('')
const uploadCancelled = ref(false)
const message = ref('')
const removeOpen = ref(false)
const removing = ref(false)
const removeError = ref('')
const ownerUrl = ref<string | null>(null)
const ownerError = ref('')
const ownerLoading = ref(false)

let uploadController: AbortController | null = null
let ownerController: AbortController | null = null
let checkToken = 0

const busy = computed(() => props.disabled || uploading.value || removing.value)

watch(
  () => ({
    url: selected.value?.url ?? ownerUrl.value ?? null,
    chosen: Boolean(selected.value),
    loading: !selected.value && ownerLoading.value
  }),
  (preview) => emit('preview', preview),
  { immediate: true }
)

function resetMessages (): void {
  fileError.value = ''
  uploadError.value = ''
  uploadCancelled.value = false
  message.value = ''
}

function releaseSelection (): void {
  if (selected.value) {
    URL.revokeObjectURL(selected.value.url)
    selected.value = null
  }
}

async function choose (file: File | undefined): Promise<void> {
  if (!file || busy.value) {
    return
  }

  resetMessages()
  const token = ++checkToken
  const typeOrSize = validateCoverFile(file)

  if (typeOrSize) {
    // Supersedes any check still decoding; its result is ignored.
    checking.value = false
    fileError.value = typeOrSize
    return
  }

  const url = URL.createObjectURL(file)
  checking.value = true

  try {
    const { width, height } = await readImageSize(url)

    if (token !== checkToken) {
      URL.revokeObjectURL(url)
      return
    }

    const sizeError = validateCoverDimensions(width, height)

    if (sizeError) {
      URL.revokeObjectURL(url)
      fileError.value = sizeError
      return
    }

    releaseSelection()
    selected.value = { file, url, width, height }

    if (props.novelId === undefined) {
      emit('file', file)
    }
  } catch {
    URL.revokeObjectURL(url)

    if (token === checkToken) {
      fileError.value = 'This image could not be read. It may be damaged, or saved in a format other than its name suggests.'
    }
  } finally {
    if (token === checkToken) {
      checking.value = false
    }
  }
}

function onPick (event: Event): void {
  const target = event.target as HTMLInputElement
  choose(target.files?.[0])
  // Allow choosing the same file again after discarding it.
  target.value = ''
}

function onDrop (event: DragEvent): void {
  dragging.value = false
  choose(event.dataTransfer?.files?.[0])
}

function clearSelection (): void {
  releaseSelection()
  resetMessages()

  if (props.novelId === undefined) {
    emit('file', null)
  }
}

async function upload (): Promise<void> {
  if (!selected.value || props.novelId === undefined || uploading.value) {
    return
  }

  resetMessages()
  uploading.value = true
  progress.value = 0
  uploadController = new AbortController()

  try {
    const novel = await uploadManuscriptCover(props.novelId, selected.value.file, {
      signal: uploadController.signal,
      onProgress: (value) => { progress.value = value }
    })
    releaseSelection()
    message.value = 'Cover uploaded.'
    emit('uploaded', novel)
  } catch (error) {
    uploadCancelled.value = isCancelledRequest(error)
    uploadError.value = translate(getCoverApiError(error))
  } finally {
    uploading.value = false
    uploadController = null
  }
}

function cancelUpload (): void {
  uploadController?.abort()
}

function openRemove (): void {
  removeError.value = ''
  removeOpen.value = true
}

async function remove (): Promise<void> {
  if (props.novelId === undefined || removing.value) {
    return
  }

  removing.value = true
  removeError.value = ''

  try {
    await deleteManuscriptCover(props.novelId)
    removeOpen.value = false
    resetMessages()
    message.value = 'Uploaded cover removed.'
    emit('removed')
  } catch (error) {
    removeError.value = translate(getCoverApiError(error, 'Could not remove the cover.'))
  } finally {
    removing.value = false
  }
}

function releaseOwner (): void {
  ownerController?.abort()
  ownerController = null

  if (ownerUrl.value) {
    URL.revokeObjectURL(ownerUrl.value)
    ownerUrl.value = null
  }
}

watch(() => [props.novelId, props.coverImageUrl] as const, async ([novelId, coverImageUrl]) => {
  releaseOwner()
  ownerError.value = ''
  ownerLoading.value = false

  if (novelId === undefined || !coverImageUrl) {
    return
  }

  const controller = new AbortController()
  ownerController = controller
  ownerLoading.value = true
  const failed = 'The uploaded cover could not be loaded for the preview.'

  try {
    const blob = await getManuscriptCover(novelId, controller.signal)

    if (controller.signal.aborted) {
      return
    }

    if (blob) {
      ownerUrl.value = URL.createObjectURL(blob)
    } else {
      ownerError.value = failed
    }
  } catch (error) {
    if (!controller.signal.aborted && !isCancelledRequest(error)) {
      ownerError.value = failed
    }
  } finally {
    if (ownerController === controller) {
      ownerLoading.value = false
    }
  }
}, { immediate: true })

onBeforeUnmount(() => {
  checkToken++
  uploadController?.abort()
  releaseSelection()
  releaseOwner()
})
</script>
