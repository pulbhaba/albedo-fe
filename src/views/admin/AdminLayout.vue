<template>
  <div class="space-y-6">
    <nav :aria-label="$t('admin.sections')" class="-mx-4 overflow-x-auto border-b border-black-4 px-4 sm:mx-0 sm:px-0">
      <ul class="flex gap-1">
        <li v-for="item in ADMIN_SECTIONS" :key="item.to">
          <router-link
            :to="item.to"
            class="-mb-px inline-flex whitespace-nowrap border-b-2 px-3 py-3 text-sm font-medium transition"
            :class="isActive(item.to) ? 'border-blue-2 text-blue-3' : 'border-transparent text-gray-2 hover:text-gray-1'"
            :aria-current="isActive(item.to) ? 'page' : undefined"
          >
            {{ $t(item.labelKey) }}
          </router-link>
        </li>
      </ul>
    </nav>

    <router-view />
  </div>
</template>

<script setup lang="ts">
import { useRoute } from 'vue-router'

const ADMIN_SECTIONS = [
  { labelKey: 'routes.adminUsers', to: '/admin/users' },
  { labelKey: 'routes.adminRequests', to: '/admin/requests' },
  { labelKey: 'routes.adminNovels', to: '/admin/novels' },
  { labelKey: 'routes.adminGenres', to: '/admin/genres' }
] as const

const route = useRoute()

function isActive (path: string): boolean {
  return route.path === path || route.path.startsWith(`${path}/`)
}
</script>
