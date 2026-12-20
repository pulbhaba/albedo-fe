<template>
  <div class="mx-auto max-w-5xl space-y-6">
    <router-link :to="{ name: 'Writing' }" class="inline-flex rounded text-sm font-medium text-blue-3 hover:text-blue-2">
      ← My novels
    </router-link>

    <PageHeader
      eyebrow="New novel"
      title="Set up your novel"
      description="Only the title is required. Readers see the novel after you publish its first chapter, and you can change everything here later."
    />

    <AppCard>
      <NovelMetadataForm
        :initial="initial"
        submit-label="Create novel"
        :busy-label="busyLabel"
        :busy="submitting"
        :server-errors="serverErrors"
        :general-error="generalError"
        @submit="create"
        @dirty="dirty = $event"
        @cover-file="coverFile = $event"
      >
        <template #secondary>
          <AppButton v-if="coverProgress !== null" variant="secondary" @click="cancelCoverUpload">Cancel cover upload</AppButton>
          <AppButton v-else variant="secondary" :to="{ name: 'Writing' }" :disabled="submitting">Cancel</AppButton>
        </template>
      </NovelMetadataForm>
    </AppCard>
  </div>
</template>

<script setup lang="ts">
import { translate } from '@/i18n/message'
import { computed, onBeforeUnmount, ref } from 'vue'
import { onBeforeRouteLeave, useRouter } from 'vue-router'

import {
  createManuscript,
  getCoverApiError,
  getFieldError,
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

const router = useRouter()
const initial = emptyNovelForm()
const submitting = ref(false)
const dirty = ref(false)
const serverErrors = ref<NovelFormErrors>({})
const generalError = ref('')
const coverFile = ref<File | null>(null)
const coverProgress = ref<number | null>(null)
let created = false
let coverUpload: AbortController | null = null
let leaving = false

const busyLabel = computed(() => (coverProgress.value === null
  ? 'Creating…'
  : `Uploading cover… ${Math.round(coverProgress.value * 100)}%`))

/**
 * Uploads the chosen cover once the novel exists and returns why it failed,
 * or `''`. A failure or cancellation does not undo the novel.
 */
async function uploadCover (novelId: string | number, file: File): Promise<string> {
  coverProgress.value = 0
  coverUpload = new AbortController()

  try {
    await uploadManuscriptCover(novelId, file, {
      signal: coverUpload.signal,
      onProgress: (value) => { coverProgress.value = value }
    })
    return ''
  } catch (error) {
    return isCancelledRequest(error) ? 'You cancelled the upload.' : translate(getCoverApiError(error))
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
      serverErrors.value = { [field]: translate(fieldError.message) }
    } else {
      generalError.value = translate(getManuscriptApiError(error, 'Could not create this novel.'))
    }
  } finally {
    submitting.value = false
  }
}

onBeforeRouteLeave(() => {
  if (coverUpload) {
    const leave = window.confirm(
      'Your novel is created, but its cover is still uploading. Leave and stop the upload? ' +
      'You can upload the cover again from the novel\'s settings.'
    )

    if (leave) {
      leaving = true
      coverUpload.abort()
    }

    return leave
  }

  if (created || !dirty.value) {
    return true
  }

  return window.confirm('Leave without creating this novel? What you entered will be lost.')
})

onBeforeUnmount(() => {
  leaving = true
  coverUpload?.abort()
})
</script>
