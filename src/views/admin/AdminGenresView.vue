<template>
  <div class="space-y-6">
    <PageHeader
      :eyebrow="$t('nav.admin')"
      :title="$t('routes.adminGenres')"
      :description="$t('adminGenres.description')"
    />

    <!-- Create -->
    <AppCard>
      <h2 class="text-lg font-semibold text-gray-1">{{ $t('adminGenres.addTitle') }}</h2>
      <p class="mt-1 text-sm text-gray-2">{{ $t('adminGenres.addHint') }}</p>
      <form class="mt-4 grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-start" novalidate @submit.prevent="submitCreate">
        <FormField
          id="genre-name"
          v-model="createName"
          :label="$t('adminGenres.name')"
          :placeholder="$t('adminGenres.namePlaceholder')"
          :error="translate(createErrors.name)"
          @update:model-value="onNameInput"
        />
        <FormField
          id="genre-slug"
          v-model="createSlug"
          :label="$t('adminGenres.slug')"
          placeholder="slice-of-life"
          :maxlength="GENRE_SLUG_MAX + 10"
          :hint="$t('adminGenres.slugHint')"
          :error="translate(createErrors.slug)"
          @update:model-value="onSlugInput"
        />
        <div class="sm:pt-7">
          <AppButton type="submit" :loading="creating" block>{{ $t('adminGenres.add') }}</AppButton>
        </div>
      </form>
      <AppAlert v-if="createErrors.form" tone="error" class="mt-4">{{ translate(createErrors.form) }}</AppAlert>
    </AppCard>

    <AppAlert v-if="message" tone="success">{{ translate(message) }}</AppAlert>

    <LoadingState v-if="isLoading && !genres.length" :label="$t('novelForm.loadingGenres')" />
    <AppAlert v-else-if="loadError" tone="error" :title="$t('adminGenres.loadFailedTitle')">
      {{ translate(loadError) }}
      <template #actions>
        <AppButton variant="secondary" size="sm" @click="loadGenres">{{ $t('common.tryAgain') }}</AppButton>
      </template>
    </AppAlert>

    <EmptyState
      v-else-if="!genres.length"
      icon="tag"
      :title="$t('adminGenres.emptyTitle')"
      :description="$t('adminGenres.empty')"
    />

    <section v-else aria-labelledby="genre-list-title" class="overflow-hidden rounded-lg border border-black-4 bg-black-2 shadow-sm">
      <h2 id="genre-list-title" class="sr-only">{{ $t('catalog.allGenres') }}</h2>
      <div class="hidden grid-cols-[minmax(0,12rem)_minmax(0,1fr)_6rem_6rem] gap-4 bg-black-3 px-5 py-3 text-xs font-semibold uppercase tracking-wide text-gray-2 md:grid" aria-hidden="true">
        <span>{{ $t('adminGenres.slug') }}</span>
        <span>{{ $t('adminGenres.name') }}</span>
        <span class="text-right">{{ $t('nav.novels') }}</span>
        <span class="text-right">{{ $t('adminGenres.retired') }}</span>
      </div>
      <ul class="divide-y divide-black-4">
        <li
          v-for="genre in genres"
          :key="genre.slug"
          class="px-4 py-4 md:px-5"
          :class="genre.retired ? 'bg-black-3/40' : ''"
        >
          <div class="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 md:grid-cols-[minmax(0,12rem)_minmax(0,1fr)_6rem_6rem]">
            <code class="order-2 col-span-2 break-all text-xs text-gray-2 md:order-none md:col-span-1 md:text-sm">{{ genre.slug }}</code>

            <!-- Name, with inline rename -->
            <div class="order-1 min-w-0 md:order-none">
              <form v-if="renaming === genre.slug" class="flex flex-wrap items-center gap-2" novalidate @submit.prevent="submitRename(genre)">
                <label :for="`rename-${genre.slug}`" class="sr-only">{{ $t('adminGenres.newName', { slug: genre.slug }) }}</label>
                <input
                  :id="`rename-${genre.slug}`"
                  v-model="renameText"
                  type="text"
                  autocomplete="off"
                  class="min-w-0 flex-1 rounded-md border bg-black-3 px-3 py-1.5 text-sm text-gray-1"
                  :class="errors[genre.slug] ? 'border-red-1' : 'border-black-4'"
                  :aria-invalid="errors[genre.slug] ? 'true' : undefined"
                  :aria-describedby="errors[genre.slug] ? `genre-error-${genre.slug}` : undefined"
                  @keydown.esc.prevent="cancelRename(genre)"
                >
                <AppButton type="submit" size="sm" :loading="busy === genre.slug">{{ $t('adminGenres.save') }}</AppButton>
                <AppButton size="sm" variant="ghost" :disabled="busy === genre.slug" @click="cancelRename(genre)">{{ $t('common.cancel') }}</AppButton>
              </form>
              <div v-else class="flex flex-wrap items-center gap-2">
                <span :id="`genre-name-${genre.slug}`" class="font-medium" :class="genre.retired ? 'text-gray-2' : 'text-gray-1'">{{ genre.name }}</span>
                <span v-if="genre.retired" class="rounded-full bg-black-3 px-2 py-0.5 text-xs font-medium text-gray-2">{{ $t('adminGenres.retired') }}</span>
                <AppButton
                  :id="`rename-button-${genre.slug}`"
                  size="sm"
                  variant="ghost"
                  :disabled="Boolean(busy) || Boolean(renaming)"
                  @click="startRename(genre)"
                >
                  {{ $t('adminGenres.rename') }}<span class="sr-only"> {{ genre.name }}</span>
                </AppButton>
              </div>
            </div>

            <span class="order-3 text-sm tabular-nums text-gray-2 md:order-none md:text-right">
              <span class="md:hidden">{{ $t('adminGenres.usedBy') }} </span>{{ countLabel('novels', genre.novelCount) }}
            </span>

            <div class="order-1 flex items-center justify-end gap-2 md:order-none">
              <span :id="`retired-label-${genre.slug}`" class="text-sm text-gray-2 md:sr-only">{{ $t('adminGenres.retired') }}</span>
              <AppSwitch
                :id="`retired-${genre.slug}`"
                :model-value="genre.retired"
                :labelledby="`retired-label-${genre.slug} genre-name-${genre.slug}`"
                :loading="busy === genre.slug && renaming !== genre.slug"
                :disabled="Boolean(busy) || confirming === genre.slug"
                @toggle="(value) => requestRetired(genre, value)"
              />
            </div>
          </div>

          <AppAlert v-if="confirming === genre.slug" tone="warning" class="mt-3" :title="$t('adminGenres.retireTitle', { name: genre.name })">
            {{ $t('adminGenres.retireDescription', { count: formatNumber(genre.novelCount) }, genre.novelCount) }}
            <template #actions>
              <AppButton id="confirm-retire" variant="danger" size="sm" @click="confirmRetire(genre)">{{ $t('adminGenres.retire') }}</AppButton>
              <AppButton variant="ghost" size="sm" @click="cancelRetire(genre)">{{ $t('common.cancel') }}</AppButton>
            </template>
          </AppAlert>

          <p v-if="errors[genre.slug]" :id="`genre-error-${genre.slug}`" class="mt-2 text-sm text-red-1" role="alert">{{ translate(errors[genre.slug]) }}</p>
        </li>
      </ul>
    </section>
  </div>
</template>

<script setup lang="ts">
import { formatNumber } from '@/i18n/format'
import { msg, Text, translate } from '@/i18n/message'
import { nextTick, reactive, ref } from 'vue'

import AppAlert from '@/components/AppAlert.vue'
import AppButton from '@/components/AppButton.vue'
import AppCard from '@/components/AppCard.vue'
import AppSwitch from '@/components/AppSwitch.vue'
import EmptyState from '@/components/EmptyState.vue'
import FormField from '@/components/FormField.vue'
import LoadingState from '@/components/LoadingState.vue'
import PageHeader from '@/components/PageHeader.vue'
import { errorStatus } from '@/api/adminUsers'
import { AdminGenre, createGenre, listAdminGenres, updateGenre, UpdateGenreInput } from '@/api/moderation'
import { getFieldError } from '@/api/novels'
import { getApiErrorMessage } from '@/api/roleRequests'
import {
  GENRE_SLUG_MAX,
  genreNameError,
  genreSlugError,
  normalizeGenreName,
  suggestGenreSlug
} from '@/domain/moderation'
import { countLabel } from '@/domain/novelFormat'

const genres = ref<AdminGenre[]>([])
const isLoading = ref(false)
const loadError = ref<Text>('')
const message = ref<Text>('')

const busy = ref<string | null>(null)
const confirming = ref<string | null>(null)
const renaming = ref<string | null>(null)
const renameText = ref('')
const errors = reactive<Record<string, Text>>({})

const createName = ref('')
const createSlug = ref('')
const creating = ref(false)
const createErrors = reactive<{ name?: Text, slug?: Text, form?: Text }>({})
// The slug follows the name until the administrator edits it.
let slugEdited = false
let createSubmitted = false

async function focusElement (id: string): Promise<void> {
  await nextTick()
  document.getElementById(id)?.focus()
}

async function loadGenres (): Promise<void> {
  isLoading.value = true
  loadError.value = ''

  try {
    genres.value = (await listAdminGenres()).items || []
  } catch (error) {
    loadError.value = getApiErrorMessage(error, 'adminGenres.errors.load')
  } finally {
    isLoading.value = false
  }
}

function replaceGenre (updated: AdminGenre): void {
  genres.value = genres.value.map((genre) => genre.slug === updated.slug ? updated : genre)
}

/* Create */

function validateCreate (): boolean {
  createErrors.name = genreNameError(createName.value)
  createErrors.slug = genreSlugError(createSlug.value)
  return !createErrors.name && !createErrors.slug
}

function onNameInput (): void {
  if (!slugEdited) {
    createSlug.value = suggestGenreSlug(createName.value)
  }

  if (createSubmitted) {
    validateCreate()
  }
}

function onSlugInput (): void {
  slugEdited = createSlug.value !== ''

  if (createSubmitted) {
    validateCreate()
  }
}

async function submitCreate (): Promise<void> {
  createSubmitted = true
  createErrors.form = ''
  message.value = ''

  if (!validateCreate()) {
    focusElement(createErrors.name ? 'genre-name' : 'genre-slug')
    return
  }

  creating.value = true

  try {
    const genre = await createGenre({ slug: createSlug.value, name: normalizeGenreName(createName.value) })
    genres.value = [...genres.value.filter((item) => item.slug !== genre.slug), genre]
    message.value = msg('adminGenres.added', { name: genre.name })
    createName.value = ''
    createSlug.value = ''
    slugEdited = false
    createSubmitted = false
  } catch (error) {
    const field = getFieldError(error)

    if (errorStatus(error) === 409) {
      createErrors.slug = msg('adminGenres.errors.slugTaken', { slug: createSlug.value })
      focusElement('genre-slug')
    } else if (field && (field.field === 'slug' || field.field === 'name')) {
      createErrors[field.field] = field.message
      focusElement(`genre-${field.field}`)
    } else {
      createErrors.form = getApiErrorMessage(error, 'adminGenres.errors.add')
    }
  } finally {
    creating.value = false
  }
}

/* Rename and retire */

async function apply (genre: AdminGenre, input: UpdateGenreInput): Promise<boolean> {
  busy.value = genre.slug
  delete errors[genre.slug]
  message.value = ''

  try {
    replaceGenre(await updateGenre(genre.slug, input))
    return true
  } catch (error) {
    errors[genre.slug] = errorStatus(error) === 404
      ? msg('adminGenres.errors.gone')
      : getApiErrorMessage(error, 'admin.errors.save')
    return false
  } finally {
    busy.value = null
  }
}

function startRename (genre: AdminGenre): void {
  delete errors[genre.slug]
  confirming.value = null
  renaming.value = genre.slug
  renameText.value = genre.name
  focusElement(`rename-${genre.slug}`)
}

function cancelRename (genre: AdminGenre): void {
  renaming.value = null
  delete errors[genre.slug]
  focusElement(`rename-button-${genre.slug}`)
}

async function submitRename (genre: AdminGenre): Promise<void> {
  const error = genreNameError(renameText.value)

  if (error) {
    errors[genre.slug] = error
    return
  }

  const name = normalizeGenreName(renameText.value)

  if (name === genre.name) {
    cancelRename(genre)
    return
  }

  if (await apply(genre, { name })) {
    renaming.value = null
    focusElement(`rename-button-${genre.slug}`)
  }
}

function requestRetired (genre: AdminGenre, retired: boolean): void {
  if (retired && genre.novelCount > 0) {
    delete errors[genre.slug]
    confirming.value = genre.slug
    focusElement('confirm-retire')
    return
  }

  apply(genre, { retired })
}

function cancelRetire (genre: AdminGenre): void {
  confirming.value = null
  focusElement(`retired-${genre.slug}`)
}

function confirmRetire (genre: AdminGenre): void {
  confirming.value = null
  focusElement(`retired-${genre.slug}`)
  apply(genre, { retired: true })
}

loadGenres()
</script>
