<template>
  <div :class="isAuthenticated ? '' : 'flex min-h-screen items-center justify-center px-4'">
    <AppCard class="w-full px-6 py-10 text-center" :class="isAuthenticated ? '' : 'max-w-lg'">
      <p class="text-sm font-medium uppercase tracking-wide text-blue-3">404</p>
      <h1 class="mt-2 text-2xl font-semibold tracking-normal text-gray-1 sm:text-3xl">{{ $t('notFound.title') }}</h1>
      <i18n-t keypath="notFound.description" tag="p" class="mx-auto mt-3 max-w-xl text-gray-2">
        <template #path>
          <code class="break-all rounded bg-black-3 px-1.5 py-0.5 text-gray-1">{{ route.path }}</code>
        </template>
      </i18n-t>
      <AppButton class="mt-6" :to="isAuthenticated ? homePath : { name: 'Login' }">
        {{ isAuthenticated ? $t('common.goHome') : $t('login.loginBtn') }}
      </AppButton>
    </AppCard>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { storeToRefs } from 'pinia'
import { useRoute } from 'vue-router'

import AppButton from '@/components/AppButton.vue'
import AppCard from '@/components/AppCard.vue'
import { homeRouteFor } from '@/router/access'
import { useAuthStore } from '@/store/auth'

const route = useRoute()
const { isAuthenticated, roles } = storeToRefs(useAuthStore())
const homePath = computed(() => homeRouteFor(roles.value))
</script>
