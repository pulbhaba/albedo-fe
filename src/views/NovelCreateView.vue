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
        busy-label="Creating…"
        :busy="submitting"
        :server-errors="serverErrors"
        :general-error="generalError"
        @submit="create"
        @dirty="dirty = $event"
      >
        <template #secondary>
          <AppButton variant="secondary" :to="{ name: 'Writing' }" :disabled="submitting">Cancel</AppButton>
        </template>
      </NovelMetadataForm>
    </AppCard>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { onBeforeRouteLeave, useRouter } from 'vue-router'

import { createManuscript, getFieldError, getManuscriptApiError } from '@/api/novels'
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
let created = false

async function create (form: NovelForm): Promise<void> {
  submitting.value = true
  serverErrors.value = {}
  generalError.value = ''

  try {
    const novel = await createManuscript(createNovelPayload(form))
    created = true
    await router.push({ name: 'WritingNovel', params: { novelId: String(novel.id) } })
  } catch (error) {
    const fieldError = getFieldError(error)
    const field = fieldError && novelFormField(fieldError.field)

    if (fieldError && field) {
      serverErrors.value = { [field]: fieldError.message }
    } else {
      generalError.value = getManuscriptApiError(error, 'Could not create this novel.')
    }
  } finally {
    submitting.value = false
  }
}

onBeforeRouteLeave(() => {
  if (created || !dirty.value) {
    return true
  }

  return window.confirm('Leave without creating this novel? What you entered will be lost.')
})
</script>
