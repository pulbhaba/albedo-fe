<template>
  <AppCard class="px-6 py-10 text-center">
    <p class="text-sm font-medium uppercase tracking-wide text-red-1">Access denied</p>
    <h1 class="mt-2 text-2xl font-semibold tracking-normal text-gray-1 sm:text-3xl">This page needs a different role</h1>
    <p class="mx-auto mt-3 max-w-xl text-gray-2">
      Reading, writing, and administration are separate permissions. Ask an administrator if you need access.
    </p>
    <AppButton v-if="homePath" class="mt-6" :to="homePath">Go to your home page</AppButton>
  </AppCard>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { storeToRefs } from 'pinia'

import AppButton from '@/components/AppButton.vue'
import AppCard from '@/components/AppCard.vue'
import { homeRouteFor } from '@/router/access'
import { useAuthStore } from '@/store/auth'

const { roles } = storeToRefs(useAuthStore())
// A user without any role has no home page to offer.
const homePath = computed(() => {
  const home = homeRouteFor(roles.value)
  return home === '/forbidden' ? '' : home
})
</script>
