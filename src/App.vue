<template>
  <div>
    <a
      href="#main"
      class="sr-only z-50 rounded-md bg-blue-2 px-4 py-2 text-sm font-medium text-white focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
    >
      {{ $t('app.skipToContent') }}
    </a>

    <div v-if="bare" class="min-h-screen bg-black-1 text-gray-1">
      <main id="main" tabindex="-1">
        <router-view />
      </main>
    </div>

    <div v-else class="min-h-screen bg-black-1 text-gray-1">
      <header class="sticky top-0 z-30 border-b border-black-4 bg-black-2">
        <div class="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4">
          <router-link :to="homePath" class="flex shrink-0 items-center gap-2 rounded-md text-lg font-semibold tracking-normal text-gray-1">
            <img src="@/assets/logo.svg" alt="" class="h-8 w-8">
            {{ $t('app.name') }}
          </router-link>

          <nav :aria-label="$t('nav.main')" class="hidden flex-1 items-center gap-1 md:flex">
            <router-link
              v-for="item in navItems"
              :key="item.to"
              :to="item.to"
              class="rounded-md px-3 py-2 text-sm font-medium transition"
              :class="isActive(item.to) ? 'bg-blue-2/10 text-blue-3' : 'text-gray-2 hover:bg-black-3 hover:text-gray-1'"
              :aria-current="isActive(item.to) ? 'page' : undefined"
            >
              {{ $t(item.labelKey) }}
            </router-link>
          </nav>

          <div class="hidden items-center gap-3 md:flex">
            <LanguageSwitch id="language-switch-header" />
            <router-link
              :to="{ name: 'Account' }"
              class="max-w-[12rem] truncate rounded-md px-2 py-1 text-sm transition"
              :class="isActive('/account') ? 'bg-blue-2/10 text-blue-3' : 'text-gray-2 hover:bg-black-3 hover:text-gray-1'"
              :title="accountTitle"
              :aria-current="isActive('/account') ? 'page' : undefined"
            >
              <span class="sr-only">{{ $t('nav.yourAccountPrefix') }}</span>{{ displayName }}
            </router-link>
            <AppButton variant="secondary" size="sm" @click="handleLogout">{{ $t('nav.signOut') }}</AppButton>
          </div>

          <button
            type="button"
            class="inline-flex h-10 w-10 items-center justify-center rounded-md text-gray-1 hover:bg-black-3 md:hidden"
            aria-controls="mobile-menu"
            :aria-expanded="menuOpen ? 'true' : 'false'"
            @click="menuOpen = !menuOpen"
          >
            <span class="sr-only">{{ menuOpen ? $t('nav.closeMenu') : $t('nav.openMenu') }}</span>
            <svg v-if="!menuOpen" class="h-6 w-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
              <path stroke-linecap="round" d="M4 7h16M4 12h16M4 17h16" />
            </svg>
            <svg v-else class="h-6 w-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
              <path stroke-linecap="round" d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

        <div v-show="menuOpen" id="mobile-menu" class="border-t border-black-4 md:hidden">
          <nav :aria-label="$t('nav.main')" class="flex flex-col gap-1 px-4 py-3">
            <router-link
              v-for="item in navItems"
              :key="item.to"
              :to="item.to"
              class="rounded-md px-3 py-3 text-base font-medium"
              :class="isActive(item.to) ? 'bg-blue-2/10 text-blue-3' : 'text-gray-1 hover:bg-black-3'"
              :aria-current="isActive(item.to) ? 'page' : undefined"
            >
              {{ $t(item.labelKey) }}
            </router-link>
          </nav>
          <div class="border-t border-black-4 px-4 py-3">
            <LanguageSwitch id="language-switch-menu" />
          </div>
          <div class="flex items-center justify-between gap-3 border-t border-black-4 px-4 py-3">
            <router-link
              :to="{ name: 'Account' }"
              class="min-w-0 rounded-md text-sm"
              :aria-current="isActive('/account') ? 'page' : undefined"
            >
              <span class="block truncate text-gray-2">{{ $t('nav.signedInAs', { name: displayName }) }}</span>
              <span class="block font-medium text-blue-3">{{ $t('nav.yourAccount') }}</span>
            </router-link>
            <AppButton variant="secondary" size="sm" @click="handleLogout">{{ $t('nav.signOut') }}</AppButton>
          </div>
        </div>
      </header>

      <main id="main" tabindex="-1" class="mx-auto max-w-7xl px-4 py-6 sm:py-8">
        <router-view />
      </main>
    </div>

    <!-- Outside both layouts, so one-time recovery codes survive route changes and an ended session. -->
    <RecoveryCodesDialog />
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import AppButton from '@/components/AppButton.vue'
import LanguageSwitch from '@/components/LanguageSwitch.vue'
import RecoveryCodesDialog from '@/components/RecoveryCodesDialog.vue'
import { documentTitle, pageTitle } from '@/i18n'
import { homeRouteFor, navItemsFor } from '@/router/access'
import { useAuthStore } from '@/store/auth'

const authStore = useAuthStore()
const route = useRoute()
const router = useRouter()
const { t, locale } = useI18n()
const { isAuthenticated, username, displayName, roles } = storeToRefs(authStore)

const menuOpen = ref(false)

const bare = computed(() => !isAuthenticated.value || Boolean(route.meta.bare))
const navItems = computed(() => navItemsFor(roles.value))
const homePath = computed(() => homeRouteFor(roles.value))
const accountTitle = computed(() => {
  return displayName.value && displayName.value !== username.value
    ? t('nav.accountTitleWithUsername', { name: displayName.value, username: username.value })
    : t('nav.yourAccount')
})

function isActive (path: string): boolean {
  return route.path === path || route.path.startsWith(`${path}/`)
}

function closeOnEscape (event: KeyboardEvent): void {
  if (event.key === 'Escape') {
    menuOpen.value = false
  }
}

async function handleLogout (): Promise<void> {
  menuOpen.value = false
  await authStore.logout()
  await router.push({ name: 'Login' })
}

// The tab title follows the page and the language. A page that shows its own
// title (a novel, a chapter) sets `pageTitle`, which is kept on a switch.
watch([() => route.meta.title, pageTitle, locale], () => {
  document.title = documentTitle(route.meta.title, pageTitle.value)
}, { immediate: true })

watch(() => route.path, () => {
  pageTitle.value = null
})

watch(() => route.fullPath, () => {
  menuOpen.value = false
})

onMounted(() => window.addEventListener('keydown', closeOnEscape))
onBeforeUnmount(() => window.removeEventListener('keydown', closeOnEscape))
</script>
