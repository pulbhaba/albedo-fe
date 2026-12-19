<template>
  <div class="space-y-6">
    <PageHeader eyebrow="Library" title="Saved novels" description="Read and manage the novels you have saved." />

    <LoadingState v-if="loading" label="Loading your library…" />

    <AppAlert v-else-if="errorMessage" tone="error" title="Unable to load your library">
      {{ errorMessage }}
      <template #actions>
        <AppButton variant="danger" size="sm" @click="loadLibrary">Try again</AppButton>
      </template>
    </AppAlert>

    <EmptyState
      v-else-if="!items.length"
      title="Your library is empty"
      description="Save novels from the catalog to find them here."
    >
      <AppButton :to="{ name: 'Novels' }">Browse novels</AppButton>
    </EmptyState>

    <section v-else class="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
      <AppCard v-for="item in items" :key="item.novel.id" as="article" class="flex flex-col">
        <div class="flex-1">
          <p class="text-sm font-medium uppercase tracking-wide text-blue-3">{{ item.novel.status }}</p>
          <h2 class="mt-2 text-xl font-semibold text-gray-1">{{ item.novel.title }}</h2>
          <p class="mt-2 text-sm text-gray-2">By {{ authorName(item.novel) }}</p>
          <p v-if="item.novel.summary" class="mt-4 text-sm leading-6 text-gray-2">
            {{ item.novel.summary }}
          </p>
        </div>

        <div class="mt-5 flex flex-wrap gap-2">
          <AppButton size="sm" :to="{ name: 'Novel', params: { novelId: item.novel.id } }">Read novel</AppButton>
          <AppButton
            variant="secondary"
            size="sm"
            :loading="removingNovelId === item.novel.id"
            @click="removeFromLibrary(item.novel.id)"
          >
            {{ removingNovelId === item.novel.id ? 'Removing…' : 'Remove' }}
          </AppButton>
        </div>
      </AppCard>
    </section>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import {
  getLibraryApiError,
  getLibraryRemovalError,
  listLibrary,
  removeFavorite,
  LibraryItem
} from '@/api/library'
import AppAlert from '@/components/AppAlert.vue'
import AppButton from '@/components/AppButton.vue'
import AppCard from '@/components/AppCard.vue'
import EmptyState from '@/components/EmptyState.vue'
import LoadingState from '@/components/LoadingState.vue'
import PageHeader from '@/components/PageHeader.vue'

const items = ref<LibraryItem[]>([])
const loading = ref(true)
const errorMessage = ref('')
const removingNovelId = ref<string | number | null>(null)

async function loadLibrary () {
  loading.value = true
  errorMessage.value = ''

  try {
    const library = await listLibrary()
    items.value = library.items || []
  } catch (error) {
    items.value = []
    errorMessage.value = getLibraryApiError(error)
  } finally {
    loading.value = false
  }
}

async function removeFromLibrary (novelId: string | number): Promise<void> {
  if (removingNovelId.value) {
    return
  }

  removingNovelId.value = novelId
  errorMessage.value = ''

  try {
    await removeFavorite(novelId)
    items.value = items.value.filter((item) => item.novel.id !== novelId)
  } catch (error) {
    errorMessage.value = getLibraryRemovalError(error)
  } finally {
    removingNovelId.value = null
  }
}

function authorName (novel: LibraryItem['novel']): string {
  return novel.author?.displayName || 'Unknown author'
}

onMounted(() => {
  loadLibrary()
})
</script>
