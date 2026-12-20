<template>
  <AppAlert tone="error" :title="$t('takedown.title')" data-testid="takedown-notice">
    <p>{{ $t('takedown.description') }}</p>
    <div v-if="moderation.reason" class="mt-2">
      <p class="font-medium">{{ $t('takedown.reason') }}</p>
      <p class="whitespace-pre-line break-words">{{ moderation.reason }}</p>
    </div>
    <p v-if="moderation.at" class="mt-2 text-xs opacity-80">
      <i18n-t keypath="takedown.takenDownAt">
        <template #time>
          <time :datetime="moderation.at">{{ formatDateTime(moderation.at) }}</time>
        </template>
      </i18n-t>
    </p>
  </AppAlert>
</template>

<script setup lang="ts">
import type { ManuscriptModeration } from '@/api/novels'
import { formatDateTime } from '@/domain/moderation'
import AppAlert from './AppAlert.vue'

/** Shown to the author while their novel is taken down. */
defineProps<{ moderation: ManuscriptModeration }>()
</script>
