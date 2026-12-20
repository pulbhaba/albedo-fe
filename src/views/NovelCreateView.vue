<template>
  <div class="mx-auto max-w-5xl space-y-6">
    <router-link :to="{ name: 'Writing' }" class="inline-flex rounded text-sm font-medium text-blue-3 hover:text-blue-2">
      ← {{ $t('nav.myNovels') }}
    </router-link>

    <PageHeader
      :eyebrow="$t('routes.newNovel')"
      :title="$t('novelCreate.title')"
      :description="$t('novelCreate.description')"
    />

    <AppCard>
      <NovelMetadataForm
        :initial="initial"
        :submit-label="$t('novelCreate.submit')"
        :busy-label="busyLabel"
        :busy="submitting"
        :server-errors="serverErrors"
        :general-error="generalError"
        @submit="create"
        @dirty="dirty = $event"
        @cover-file="coverFile = $event"
      >
        <template #secondary>
          <AppButton v-if="coverProgress !== null" variant="secondary" @click="cancelCoverUpload">{{ $t('novelCreate.cancelCoverUpload') }}</AppButton>
          <AppButton v-else variant="secondary" :to="{ name: 'Writing' }" :disabled="submitting">{{ $t('common.cancel') }}</AppButton>
        </template>
      </NovelMetadataForm>
    </AppCard>
  </div>
</template>

<script setup lang="ts">
import { msg, Text } from '@/i18n/message'
import { computed, onBeforeUnmount, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { onBeforeRouteLeave, useRouter } from 'vue-router'

import {
  createManuscript,
  getCoverApiError,
  getFieldError,
  isDuplicateIsbnError,
  getManuscriptApiError,
  isCancelledRequest,
  uploadManuscriptCover
} from '@/api/novels'
import AppButton from '@/components/AppButton.vue'
import AppCard from '@/components/AppCard.vue'
import NovelMetadataForm from '@/components/NovelMetadataForm.vue'
import PageHeader from '@/components/PageHeader.vue'
import {
  createNovelPayload,
  emptyNovelForm,
  NovelForm,
  NovelFormErrors,
  novelFormField
} from '@/domain/manuscripts'
import { formatNumber } from '@/i18n/format'

const router = useRouter()
const { t } = useI18n()
const initial = emptyNovelForm()
const submitting = ref(false)
const dirty = ref(false)
const serverErrors = ref<NovelFormErrors>({})
const generalError = ref<Text>('')
const coverFile = ref<File | null>(null)
const coverProgress = ref<number | null>(null)
let created = false
let coverUpload: AbortController | null = null
let leaving = false

const busyLabel = computed(() => (coverProgress.value === null
  ? t('novelCreate.creating')
  : t('novelCreate.uploadingCover', { percent: formatNumber(coverProgress.value, { style: 'percent' }) })))

/**
 * Uploads the chosen cover once the novel exists and returns why it failed,
 * or `''`. A failure or cancellation does not undo the novel.
 */
async function uploadCover (novelId: string | number, file: File): Promise<Text> {
  coverProgress.value = 0
  coverUpload = new AbortController()

  try {
    await uploadManuscriptCover(novelId, file, {
      signal: coverUpload.signal,
      onProgress: (value) => { coverProgress.value = value }
    })
    return ''
  } catch (error) {
    return isCancelledRequest(error) ? msg('novelCreate.uploadCancelled') : getCoverApiError(error)
  } finally {
    coverProgress.value = null
    coverUpload = null
  }
}

function cancelCoverUpload (): void {
  coverUpload?.abort()
}

async function create (form: NovelForm): Promise<void> {
  submitting.value = true
  serverErrors.value = {}
  generalError.value = ''

  try {
    const novel = await createManuscript(createNovelPayload(form))
    created = true
    const coverError = coverFile.value ? await uploadCover(novel.id, coverFile.value) : ''

    // The writer left during the upload (and was told the novel exists).
    if (leaving) {
      return
    }

    // A failed or cancelled upload opens the settings with the reason, to retry there.
    await router.push(coverError
      ? { name: 'WritingNovel', params: { novelId: String(novel.id) }, query: { tab: 'settings' }, state: { coverError } }
      : { name: 'WritingNovel', params: { novelId: String(novel.id) } })
  } catch (error) {
    const fieldError = getFieldError(error)
    const field = fieldError && novelFormField(fieldError.field)

    if (fieldError && field) {
      serverErrors.value = { [field]: fieldError.message }
    } else if (isDuplicateIsbnError(error)) {
      serverErrors.value = { isbn: msg('novelErrors.duplicateIsbn') }
    } else {
      generalError.value = getManuscriptApiError(error, 'novelCreate.errors.create')
    }
  } finally {
    submitting.value = false
  }
}

onBeforeRouteLeave(() => {
  if (coverUpload) {
    const leave = window.confirm(t('novelCreate.confirmLeaveUploading'))

    if (leave) {
      leaving = true
      coverUpload.abort()
    }

    return leave
  }

  if (created || !dirty.value) {
    return true
  }

  return window.confirm(t('novelCreate.confirmLeave'))
})

onBeforeUnmount(() => {
  leaving = true
  coverUpload?.abort()
})
</script>
