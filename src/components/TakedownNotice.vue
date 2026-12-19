<template>
  <AppAlert tone="error" title="An administrator took this novel down" data-testid="takedown-notice">
    <p>Readers cannot open it right now. You can keep editing, but publishing is disabled until an administrator restores it.</p>
    <div v-if="moderation.reason" class="mt-2">
      <p class="font-medium">Reason</p>
      <p class="whitespace-pre-line break-words">{{ moderation.reason }}</p>
    </div>
    <p v-if="moderation.at" class="mt-2 text-xs opacity-80">
      Taken down <time :datetime="moderation.at">{{ formatDateTime(moderation.at) }}</time>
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
