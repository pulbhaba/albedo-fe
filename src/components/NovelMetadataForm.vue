<template>
  <form class="grid gap-6 lg:grid-cols-[minmax(0,1fr)_14rem]" novalidate @submit.prevent="submit">
    <div class="space-y-5">
      <FormField
        id="novel-title"
        v-model="form.title"
        :label="$t('novelForm.title')"
        :maxlength="MAX_TITLE_LENGTH"
        :error="translate(errors.title)"
        required
      />

      <div>
        <div class="flex items-baseline justify-between gap-3">
          <label for="novel-synopsis" class="block text-sm font-medium text-gray-2">
            {{ $t('novelPage.synopsis') }} <span class="font-normal text-gray-2/80">{{ $t('common.optional') }}</span>
          </label>
          <span
            id="novel-synopsis-count"
            class="text-xs"
            :class="form.synopsis.length > MAX_SYNOPSIS_LENGTH ? 'text-red-1' : 'text-gray-2'"
          >
            {{ $t('novelForm.characterCount', { count: formatNumber(form.synopsis.length), max: formatNumber(MAX_SYNOPSIS_LENGTH) }) }}
          </span>
        </div>
        <textarea
          id="novel-synopsis"
          v-model="form.synopsis"
          rows="6"
          class="mt-2 w-full rounded-md border bg-black-3 px-3 py-2 text-gray-1 placeholder:text-gray-2/70"
          :class="errors.synopsis ? 'border-red-1' : 'border-black-4'"
          :placeholder="$t('novelForm.synopsisPlaceholder')"
          :aria-invalid="errors.synopsis ? 'true' : undefined"
          :aria-describedby="errors.synopsis ? 'novel-synopsis-count novel-synopsis-error' : 'novel-synopsis-count'"
        />
        <p v-if="errors.synopsis" id="novel-synopsis-error" class="mt-1 text-sm text-red-1">{{ translate(errors.synopsis) }}</p>
      </div>

      <fieldset class="space-y-4">
        <legend class="text-sm font-medium text-gray-2">{{ $t('novelForm.cover') }} <span class="font-normal text-gray-2/80">{{ $t('common.optional') }}</span></legend>
        <p class="text-xs text-gray-2">
          {{ $t('novelForm.coverHelp') }}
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
          :label="$t('novelForm.coverUrl')"
          placeholder="https://…"
          :hint="coverImageUrl || coverFile ? $t('novelForm.coverUrlHidden') : $t('novelForm.coverUrlHint')"
          :maxlength="MAX_COVER_URL_LENGTH"
          :error="translate(errors.coverUrl)"
          optional
        />
      </fieldset>

      <fieldset ref="genreField" tabindex="-1" class="focus:outline-none">
        <legend class="text-sm font-medium text-gray-2">
          {{ $t('novelForm.genres') }} <span class="font-normal text-gray-2/80">{{ $t('novelForm.upTo', { max: MAX_GENRES }) }}</span>
        </legend>
        <p v-if="genreState === 'loading'" class="mt-2 text-sm text-gray-2" role="status">{{ $t('novelForm.loadingGenres') }}</p>
        <div v-else-if="genreState === 'failed'" class="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-amber-1">
          <p>{{ $t('novelForm.genresFailed') }}</p>
          <AppButton variant="ghost" size="sm" @click="retryGenres">{{ $t('common.tryAgain') }}</AppButton>
        </div>
        <p v-else-if="genreState === 'empty'" class="mt-2 text-sm text-gray-2">
          {{ $t('novelForm.noGenres') }}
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
        <p v-if="errors.genres" id="novel-genres-error" class="mt-1 text-sm text-red-1">{{ translate(errors.genres) }}</p>
      </fieldset>

      <div>
        <label for="novel-tags" class="block text-sm font-medium text-gray-2">
          {{ $t('novelPage.tags') }} <span class="font-normal text-gray-2/80">{{ $t('novelForm.tagCount', { count: form.tags.length, max: MAX_TAGS }) }}</span>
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
              <span class="sr-only">{{ $t('novelForm.removeTag', { tag }) }}</span>
              <span aria-hidden="true">×</span>
            </button>
          </span>
          <input
            id="novel-tags"
            v-model="tagInput"
            class="min-w-[8rem] flex-1 bg-transparent px-1 py-1 text-gray-1 placeholder:text-gray-2/70 focus:outline-none"
            :placeholder="form.tags.length >= MAX_TAGS ? $t('novelForm.tagLimit') : $t('novelForm.tagPlaceholder')"
            :disabled="form.tags.length >= MAX_TAGS"
            :maxlength="MAX_TAG_LENGTH"
            aria-describedby="novel-tags-hint"
            @keydown.enter.prevent="commitTags"
            @keydown="onTagKey"
            @blur="commitTags"
          >
        </div>
        <p id="novel-tags-hint" class="mt-1 text-xs text-gray-2">
          {{ $t('novelForm.tagHint', { max: MAX_TAG_LENGTH }) }}
        </p>
        <p v-if="errors.tags" class="mt-1 text-sm text-red-1">{{ translate(errors.tags) }}</p>
      </div>

      <div>
        <label for="novel-completion" class="block text-sm font-medium text-gray-2">{{ $t('novelForm.completionStatus') }}</label>
        <select
          id="novel-completion"
          v-model="form.completionStatus"
          class="mt-2 w-full rounded-md border border-black-4 bg-black-3 px-3 py-2 text-gray-1 sm:w-64"
        >
          <option v-for="status in COMPLETION_STATUSES" :key="status" :value="status">
            {{ completionStatusLabel(status) }}
          </option>
        </select>
        <p v-if="errors.completionStatus" class="mt-1 text-sm text-red-1">{{ translate(errors.completionStatus) }}</p>
      </div>

      <details class="rounded-md border border-black-4 bg-black-2" :open="Boolean(form.isbn || errors.isbn)">
        <summary class="cursor-pointer select-none px-3 py-2 text-sm font-medium text-gray-2 hover:text-gray-1">{{ $t('novelForm.more') }}</summary>
        <div class="border-t border-black-4 p-3">
          <FormField
            id="novel-isbn"
            v-model="form.isbn"
            :label="$t('novelForm.isbn')"
            :hint="$t('novelForm.isbnHint')"
            :maxlength="MAX_ISBN_LENGTH"
            :error="translate(errors.isbn)"
            optional
          />
        </div>
      </details>

      <AppAlert v-if="generalError" tone="error">{{ translate(generalError) }}</AppAlert>

      <div class="flex flex-wrap gap-2">
        <AppButton type="submit" :loading="busy" :disabled="busy || (requireChanges && !changed)">
          {{ busy ? (busyLabel || $t('common.saving')) : submitLabel }}
        </AppButton>
        <slot name="secondary" :changed="changed" :reset="reset" />
      </div>
    </div>

    <aside class="order-first lg:order-none" :aria-label="$t('novelForm.coverPreview')">
      <p class="mb-2 text-sm font-medium text-gray-2">{{ $t('novelForm.coverPreview') }}</p>
      <div class="w-36 lg:w-full">
        <div
          v-if="uploadPreview.loading"
          class="aspect-[2/3] w-full animate-pulse rounded-md bg-black-3"
          role="img"
          :aria-label="$t('novelForm.loadingUploadedCover')"
          data-testid="cover-preview-loading"
        />
        <NovelCover
          v-else
          :novel="{ id: previewId, title: form.title.trim() || $t('novelForm.untitled') }"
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
import { t } from '@/i18n'
import { Text, translate } from '@/i18n/message'
import { formatNumber } from '@/i18n/format'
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
  generalError?: Text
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
  busyLabel: '',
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
      ? t('novelForm.preview.chosenOnCreate')
      : t('novelForm.preview.chosen')
  }

  if (uploadPreview.value.loading) {
    return t('novelForm.preview.loading')
  }

  if (uploadPreview.value.url) {
    return t('novelForm.preview.uploaded')
  }

  if (props.coverImageUrl) {
    return t('novelForm.preview.uploadFailed')
  }

  if (form.coverUrl.trim() && !previewUrl.value) {
    return t('novelForm.preview.invalidUrl')
  }

  return previewUrl.value ? t('novelForm.preview.url') : ''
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
