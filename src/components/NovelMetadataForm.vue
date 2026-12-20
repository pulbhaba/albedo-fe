<template>
  <form class="grid gap-6 lg:grid-cols-[minmax(0,1fr)_14rem]" novalidate @submit.prevent="submit">
    <div class="space-y-5">
      <FormField
        id="novel-title"
        v-model="form.title"
        label="Title"
        :maxlength="MAX_TITLE_LENGTH"
        :error="errors.title"
        required
      />

      <div>
        <div class="flex items-baseline justify-between gap-3">
          <label for="novel-synopsis" class="block text-sm font-medium text-gray-2">
            Synopsis <span class="font-normal text-gray-2/80">(optional)</span>
          </label>
          <span
            id="novel-synopsis-count"
            class="text-xs"
            :class="form.synopsis.length > MAX_SYNOPSIS_LENGTH ? 'text-red-1' : 'text-gray-2'"
          >
            {{ form.synopsis.length.toLocaleString() }} / {{ MAX_SYNOPSIS_LENGTH.toLocaleString() }}
          </span>
        </div>
        <textarea
          id="novel-synopsis"
          v-model="form.synopsis"
          rows="6"
          class="mt-2 w-full rounded-md border bg-black-3 px-3 py-2 text-gray-1 placeholder:text-gray-2/70"
          :class="errors.synopsis ? 'border-red-1' : 'border-black-4'"
          placeholder="What is the story about? Readers see this on the novel page."
          :aria-invalid="errors.synopsis ? 'true' : undefined"
          :aria-describedby="errors.synopsis ? 'novel-synopsis-count novel-synopsis-error' : 'novel-synopsis-count'"
        />
        <p v-if="errors.synopsis" id="novel-synopsis-error" class="mt-1 text-sm text-red-1">{{ errors.synopsis }}</p>
      </div>

      <fieldset class="space-y-4">
        <legend class="text-sm font-medium text-gray-2">Cover <span class="font-normal text-gray-2/80">(optional)</span></legend>
        <p class="text-xs text-gray-2">
          Upload an image, or link to one. An uploaded image is shown instead of the image URL;
          remove the upload to use the URL again. Without either, readers see a generated cover.
        </p>
        <CoverUploadField
          :novel-id="coverNovelId"
          :cover-image-url="coverImageUrl"
          :has-cover-url="Boolean(previewUrl)"
          :disabled="busy"
          @uploaded="emit('coverUploaded', $event)"
          @removed="emit('coverRemoved')"
          @file="onCoverFile"
          @preview="uploadPreview = $event"
        />
        <FormField
          id="novel-cover"
          v-model="form.coverUrl"
          type="url"
          label="Cover image URL"
          placeholder="https://…"
          :hint="coverImageUrl || coverFile ? 'Not shown while an uploaded image is set.' : 'A full http:// or https:// address of an image hosted elsewhere.'"
          :maxlength="MAX_COVER_URL_LENGTH"
          :error="errors.coverUrl"
          optional
        />
      </fieldset>

      <fieldset ref="genreField" tabindex="-1" class="focus:outline-none">
        <legend class="text-sm font-medium text-gray-2">
          Genres <span class="font-normal text-gray-2/80">(up to {{ MAX_GENRES }})</span>
        </legend>
        <p v-if="genreState === 'loading'" class="mt-2 text-sm text-gray-2" role="status">Loading genres…</p>
        <div v-else-if="genreState === 'failed'" class="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-amber-1">
          <p>Genres could not be loaded. You can add them later in the novel settings.</p>
          <AppButton variant="ghost" size="sm" @click="retryGenres">Try again</AppButton>
        </div>
        <p v-else-if="genreState === 'empty'" class="mt-2 text-sm text-gray-2">
          No genres are available yet. An administrator adds them; you can choose genres later in the novel settings.
        </p>
        <div v-else class="mt-2 flex flex-wrap gap-2" :aria-describedby="errors.genres ? 'novel-genres-error' : undefined">
          <button
            v-for="genre in genresStore.items"
            :key="genre.slug"
            type="button"
            class="rounded-full border px-3 py-1 text-sm transition disabled:cursor-not-allowed disabled:opacity-50"
            :class="form.genres.includes(genre.slug) ? 'border-blue-2 bg-blue-2/15 text-blue-3' : 'border-black-4 text-gray-2 hover:border-gray-2 hover:text-gray-1'"
            :aria-pressed="form.genres.includes(genre.slug) ? 'true' : 'false'"
            :disabled="!form.genres.includes(genre.slug) && form.genres.length >= MAX_GENRES"
            @click="toggleGenre(genre.slug)"
          >
            {{ genre.name }}
          </button>
        </div>
        <p v-if="errors.genres" id="novel-genres-error" class="mt-1 text-sm text-red-1">{{ errors.genres }}</p>
      </fieldset>

      <div>
        <label for="novel-tags" class="block text-sm font-medium text-gray-2">
          Tags <span class="font-normal text-gray-2/80">({{ form.tags.length }} / {{ MAX_TAGS }})</span>
        </label>
        <div
          class="mt-2 flex flex-wrap items-center gap-2 rounded-md border bg-black-3 px-2 py-2"
          :class="errors.tags ? 'border-red-1' : 'border-black-4'"
        >
          <span
            v-for="tag in form.tags"
            :key="tag"
            class="inline-flex items-center gap-1 rounded-full bg-black-4 py-0.5 pl-3 pr-1 text-sm text-gray-1"
          >
            {{ tag }}
            <button
              type="button"
              class="inline-flex h-6 w-6 items-center justify-center rounded-full text-gray-2 hover:bg-black-2 hover:text-gray-1"
              @click="removeTag(tag)"
            >
              <span class="sr-only">Remove tag {{ tag }}</span>
              <span aria-hidden="true">×</span>
            </button>
          </span>
          <input
            id="novel-tags"
            v-model="tagInput"
            class="min-w-[8rem] flex-1 bg-transparent px-1 py-1 text-gray-1 placeholder:text-gray-2/70 focus:outline-none"
            :placeholder="form.tags.length >= MAX_TAGS ? 'Tag limit reached' : 'Type a tag and press Enter'"
            :disabled="form.tags.length >= MAX_TAGS"
            :maxlength="MAX_TAG_LENGTH"
            aria-describedby="novel-tags-hint"
            @keydown.enter.prevent="commitTags"
            @keydown="onTagKey"
            @blur="commitTags"
          >
        </div>
        <p id="novel-tags-hint" class="mt-1 text-xs text-gray-2">
          Readers can search by tag. Separate tags with Enter or a comma; each up to {{ MAX_TAG_LENGTH }} characters.
        </p>
        <p v-if="errors.tags" class="mt-1 text-sm text-red-1">{{ errors.tags }}</p>
      </div>

      <div>
        <label for="novel-completion" class="block text-sm font-medium text-gray-2">Completion status</label>
        <select
          id="novel-completion"
          v-model="form.completionStatus"
          class="mt-2 w-full rounded-md border border-black-4 bg-black-3 px-3 py-2 text-gray-1 sm:w-64"
        >
          <option v-for="status in COMPLETION_STATUSES" :key="status" :value="status">
            {{ completionStatusLabel(status) }}
          </option>
        </select>
        <p v-if="errors.completionStatus" class="mt-1 text-sm text-red-1">{{ errors.completionStatus }}</p>
      </div>

      <details class="rounded-md border border-black-4 bg-black-2" :open="Boolean(form.isbn || errors.isbn)">
        <summary class="cursor-pointer select-none px-3 py-2 text-sm font-medium text-gray-2 hover:text-gray-1">More</summary>
        <div class="border-t border-black-4 p-3">
          <FormField
            id="novel-isbn"
            v-model="form.isbn"
            label="ISBN"
            hint="Only if the novel also has a print or ebook edition."
            :maxlength="MAX_ISBN_LENGTH"
            :error="errors.isbn"
            optional
          />
        </div>
      </details>

      <AppAlert v-if="generalError" tone="error">{{ generalError }}</AppAlert>

      <div class="flex flex-wrap gap-2">
        <AppButton type="submit" :loading="busy" :disabled="busy || (requireChanges && !changed)">
          {{ busy ? busyLabel : submitLabel }}
        </AppButton>
        <slot name="secondary" :changed="changed" :reset="reset" />
      </div>
    </div>

    <aside class="order-first lg:order-none" aria-label="Cover preview">
      <p class="mb-2 text-sm font-medium text-gray-2">Cover preview</p>
      <div class="w-36 lg:w-full">
        <div
          v-if="uploadPreview.loading"
          class="aspect-[2/3] w-full animate-pulse rounded-md bg-black-3"
          role="img"
          aria-label="Loading the uploaded cover"
          data-testid="cover-preview-loading"
        />
        <NovelCover
          v-else
          :novel="{ id: previewId, title: form.title.trim() || 'Untitled novel' }"
          :src="previewImage"
          :decorative="false"
        />
      </div>
      <p v-if="previewSource" class="mt-2 text-xs text-gray-2">{{ previewSource }}</p>
    </aside>
  </form>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'

import type { Novel } from '@/api/novels'
import AppAlert from '@/components/AppAlert.vue'
import AppButton from '@/components/AppButton.vue'
import CoverUploadField from '@/components/CoverUploadField.vue'
import FormField from '@/components/FormField.vue'
import NovelCover from '@/components/NovelCover.vue'
import {
  addTags,
  COMPLETION_STATUSES,
  MAX_COVER_URL_LENGTH,
  MAX_GENRES,
  MAX_ISBN_LENGTH,
  MAX_SYNOPSIS_LENGTH,
  MAX_TAG_LENGTH,
  MAX_TAGS,
  MAX_TITLE_LENGTH,
  NovelForm,
  NovelFormErrors,
  updateNovelPayload,
  validateNovelForm
} from '@/domain/manuscripts'
import type { CoverPreview } from '@/domain/covers'
import { genreChoiceState } from '@/domain/listState'
import { completionStatusLabel, safeCoverUrl } from '@/domain/novelFormat'
import { useGenresStore } from '@/store/genres'

/**
 * Novel metadata for create and edit. Checks the service rules before
 * emitting `submit`; `serverErrors` places service validation errors on
 * their fields.
 */
const props = withDefaults(defineProps<{
  initial: NovelForm
  submitLabel: string
  busyLabel?: string
  busy?: boolean
  serverErrors?: NovelFormErrors
  generalError?: string
  /** Disable submit until something changed (edit mode). */
  requireChanges?: boolean
  previewId?: string | number
  /**
   * The saved novel's id: uploads and removals then happen at once. Leave it
   * out while creating; a chosen file is emitted as `coverFile` instead.
   */
  coverNovelId?: string | number
  /** The novel's current uploaded cover path, if any. */
  coverImageUrl?: string | null
}>(), {
  busyLabel: 'Saving…',
  busy: false,
  serverErrors: () => ({}),
  generalError: '',
  requireChanges: false,
  previewId: 'new',
  coverNovelId: undefined,
  coverImageUrl: null
})

const emit = defineEmits<{
  submit: [form: NovelForm]
  dirty: [dirty: boolean]
  coverUploaded: [novel: Novel]
  coverRemoved: []
  coverFile: [file: File | null]
}>()

const genresStore = useGenresStore()
const genreState = computed(() => genreChoiceState(genresStore))
const genreField = ref<HTMLElement | null>(null)

/** Loads the genres again, keeping focus on the genre field. */
function retryGenres (): void {
  genreField.value?.focus()
  genresStore.load()
}

function copy (value: NovelForm): NovelForm {
  return { ...value, genres: [...value.genres], tags: [...value.tags] }
}

const form = reactive<NovelForm>(copy(props.initial))
const tagInput = ref('')
const clientErrors = ref<NovelFormErrors>({})

const errors = computed<NovelFormErrors>(() => ({ ...props.serverErrors, ...clientErrors.value }))
const previewUrl = computed(() => safeCoverUrl(form.coverUrl.trim()))
const coverFile = ref<File | null>(null)
const uploadPreview = ref<CoverPreview>({ url: null, chosen: false, loading: false })

/**
 * An uploaded cover wins over the URL, so while one exists the preview never
 * shows `coverUrl`: the owner's copy, or the generated cover if it fails.
 */
const previewImage = computed(() => (uploadPreview.value.url || props.coverImageUrl
  ? uploadPreview.value.url
  : previewUrl.value))
const changed = computed(() => Object.keys(updateNovelPayload(form, props.initial)).length > 0 ||
  tagInput.value.trim() !== '' || coverFile.value !== null)

const previewSource = computed(() => {
  if (uploadPreview.value.chosen) {
    return props.coverNovelId === undefined
      ? 'Showing the chosen image. It is uploaded when you create the novel.'
      : 'Showing the chosen image. Upload it to use it.'
  }

  if (uploadPreview.value.loading) {
    return 'Loading the uploaded cover…'
  }

  if (uploadPreview.value.url) {
    return 'Showing the uploaded cover.'
  }

  if (props.coverImageUrl) {
    return 'The uploaded cover could not be loaded, so the generated cover is shown.'
  }

  if (form.coverUrl.trim() && !previewUrl.value) {
    return 'Showing the generated cover until the address is a valid image URL.'
  }

  return previewUrl.value ? 'Showing the image from the URL.' : ''
})

function onCoverFile (file: File | null): void {
  coverFile.value = file
  emit('coverFile', file)
}

watch(changed, (value) => emit('dirty', value), { immediate: true })

watch(() => props.initial, (value) => {
  Object.assign(form, copy(value))
  tagInput.value = ''
  clientErrors.value = {}
})

function reset (): void {
  Object.assign(form, copy(props.initial))
  tagInput.value = ''
  clientErrors.value = {}
}

function toggleGenre (slug: string): void {
  form.genres = form.genres.includes(slug)
    ? form.genres.filter((value) => value !== slug)
    : form.genres.length < MAX_GENRES ? [...form.genres, slug] : form.genres
}

function commitTags (): void {
  if (!tagInput.value.trim()) {
    return
  }

  form.tags = addTags(form.tags, tagInput.value).slice(0, MAX_TAGS)
  tagInput.value = ''
}

function onTagKey (event: KeyboardEvent): void {
  if (event.key === ',') {
    event.preventDefault()
    commitTags()
  } else if (event.key === 'Backspace' && !tagInput.value && form.tags.length) {
    form.tags = form.tags.slice(0, -1)
  }
}

function removeTag (tag: string): void {
  form.tags = form.tags.filter((value) => value !== tag)
}

function submit (): void {
  commitTags()
  clientErrors.value = validateNovelForm(form)

  if (Object.keys(clientErrors.value).length) {
    const first = Object.keys(clientErrors.value)[0]
    document.getElementById(first === 'completionStatus' ? 'novel-completion' : `novel-${first === 'coverUrl' ? 'cover' : first}`)?.focus()
    return
  }

  emit('submit', copy(form))
}

// Clear a field's client error as soon as it is edited.
watch(form, () => {
  if (Object.keys(clientErrors.value).length) {
    clientErrors.value = validateNovelForm(form)
  }
}, { deep: true })

onMounted(() => {
  genresStore.load()
})
</script>
