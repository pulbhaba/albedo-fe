<template>
  <div class="reader" :style="themeVars" :data-reader-theme="settings.theme">
    <!-- Fills the page behind the app header with the reading theme. -->
    <div class="fixed inset-0 z-0" :style="{ background: 'var(--reader-bg)' }" aria-hidden="true" />

    <div class="relative z-10 -mx-4 -mt-6 sm:-mt-8" :style="{ color: 'var(--reader-text)' }" :inert="Boolean(drawer)">
      <div
        class="sticky top-16 z-20 border-b px-4"
        :style="{ background: 'var(--reader-bg)', borderColor: 'var(--reader-border)' }"
      >
        <div class="mx-auto flex h-12 max-w-5xl items-center gap-2">
          <router-link
            :to="{ name: 'Novel', params: { novelId } }"
            class="min-w-0 flex-1 truncate rounded text-sm font-medium hover:underline"
          >
            <span aria-hidden="true">← </span>{{ novel?.title || 'Back to novel' }}
          </router-link>
          <button type="button" :class="toolbarButton" :aria-expanded="drawer === 'toc' ? 'true' : 'false'" aria-controls="reader-drawer" @click="openDrawer('toc')">
            <svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path stroke-linecap="round" d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" /></svg>
            <span class="hidden sm:inline">Contents</span><span class="sr-only sm:hidden">Contents</span>
          </button>
          <button type="button" :class="toolbarButton" :aria-expanded="drawer === 'settings' ? 'true' : 'false'" aria-controls="reader-drawer" @click="openDrawer('settings')">
            <span class="font-serif text-base leading-none" aria-hidden="true">Aa</span>
            <span class="hidden sm:inline">Reader settings</span><span class="sr-only sm:hidden">Reader settings</span>
          </button>
        </div>
      </div>

      <div class="px-4 pb-16 pt-8">
        <div v-if="novelLoading || (chapterLoading && !content)" class="mx-auto animate-pulse space-y-4" :style="{ maxWidth: columnWidth }" aria-busy="true">
          <span class="sr-only" role="status">Loading chapter…</span>
          <div class="h-4 w-24 rounded" :style="{ background: 'var(--reader-surface)' }" />
          <div class="h-8 w-2/3 rounded" :style="{ background: 'var(--reader-surface)' }" />
          <div v-for="line in 8" :key="line" class="h-4 rounded" :style="{ background: 'var(--reader-surface)', width: `${70 + (line * 37) % 30}%` }" />
        </div>

        <div v-else-if="notFound" class="mx-auto max-w-xl space-y-4 py-10 text-center">
          <h1 class="text-2xl font-semibold">Chapter not available</h1>
          <p :style="{ color: 'var(--reader-muted)' }">
            This chapter does not exist or is not published. It may have been unpublished by its author.
          </p>
          <div class="flex flex-wrap justify-center gap-2">
            <AppButton v-if="novel" :to="{ name: 'Novel', params: { novelId } }">Open the table of contents</AppButton>
            <AppButton v-else :to="{ name: 'Novels' }">Browse novels</AppButton>
          </div>
        </div>

        <div v-else-if="errorMessage" class="mx-auto" :style="{ maxWidth: columnWidth }">
          <AppAlert tone="error" title="Unable to load this chapter">
            {{ errorMessage }}
            <template #actions>
              <AppButton variant="danger" size="sm" @click="retry">Try again</AppButton>
            </template>
          </AppAlert>
        </div>

        <article
          v-else-if="content && position"
          class="mx-auto"
          :style="{ maxWidth: columnWidth }"
          :aria-busy="chapterLoading ? 'true' : 'false'"
        >
          <header class="mb-8">
            <p class="text-sm font-medium uppercase tracking-wider" :style="{ color: 'var(--reader-muted)' }">
              Chapter {{ position.current.number }}
            </p>
            <h1 ref="heading" tabindex="-1" class="mt-1 text-2xl font-semibold leading-tight outline-none sm:text-3xl" :style="{ fontFamily: fontCss }">
              {{ chapterTitle }}
            </h1>
          </header>

          <ChapterNav class="mb-10" :novel-id="novelId" :position="position" label="Chapter navigation, top" />

          <div
            class="chapter-body"
            :style="{ fontFamily: fontCss, fontSize: `${settings.fontSize}px`, lineHeight: String(lineHeight) }"
          >
            <p v-for="(paragraph, index) in paragraphs" :key="index" class="mb-[1em] whitespace-pre-line">{{ paragraph }}</p>
            <p v-if="!paragraphs.length" :style="{ color: 'var(--reader-muted)' }">This chapter has no text.</p>
          </div>

          <div
            v-if="position.isLatest"
            class="mt-12 rounded-lg border px-5 py-6 text-center"
            :style="{ borderColor: 'var(--reader-border)', background: 'var(--reader-surface)' }"
            role="status"
          >
            <p class="font-semibold">End of published chapters — check back soon</p>
            <p class="mt-1 text-sm" :style="{ color: 'var(--reader-muted)' }">
              You are caught up with chapter {{ position.current.number }}.
              <template v-if="novel?.completionStatus === 'completed'">This novel is complete.</template>
            </p>
          </div>

          <ChapterNav class="mt-10" :novel-id="novelId" :position="position" label="Chapter navigation, bottom" />

          <p class="mt-6 hidden text-center text-xs sm:block" :style="{ color: 'var(--reader-muted)' }">
            Tip: use the ← and → keys to move between chapters.
          </p>
        </article>
      </div>
    </div>

    <div v-if="drawer" class="fixed inset-0 z-40 bg-black-5/60" aria-hidden="true" @click="closeDrawer" />
    <aside
      v-if="drawer"
      id="reader-drawer"
      ref="drawerElement"
      class="fixed inset-y-0 right-0 z-50 flex w-full max-w-sm flex-col border-l shadow-card"
      :style="{ ...themeVars, background: 'var(--reader-bg)', color: 'var(--reader-text)', borderColor: 'var(--reader-border)' }"
      role="dialog"
      aria-modal="true"
      :aria-label="drawer === 'toc' ? 'Table of contents' : 'Reader settings'"
      tabindex="-1"
      @keydown.esc.stop="closeDrawer"
      @keydown.tab="keepFocusInDrawer"
    >
      <div class="flex items-center justify-between border-b px-4 py-3" :style="{ borderColor: 'var(--reader-border)' }">
        <h2 class="font-semibold">{{ drawer === 'toc' ? 'Table of contents' : 'Reader settings' }}</h2>
        <button type="button" :class="toolbarButton" @click="closeDrawer">
          <span class="sr-only">Close</span>
          <svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path stroke-linecap="round" d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
      </div>
      <div class="flex-1 overflow-y-auto p-3">
        <ChapterList
          v-if="drawer === 'toc'"
          :chapters="chapters"
          :novel-id="novelId"
          :current-chapter-id="chapterId"
          divider-class="divide-[color:var(--reader-border)]"
          active-class="bg-blue-2/15 font-semibold"
          hover-class="hover:bg-[color:var(--reader-surface)]"
          @navigate="closeDrawer"
        />
        <ReaderSettingsPanel v-else v-model="settings" class="p-1" />
      </div>
    </aside>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import {
  ChapterContent,
  getNovel,
  getNovelApiError,
  getNovelChapterApiError,
  getNovelChapterContent,
  isNovelNotFoundError,
  listNovelChapters,
  Novel
} from '@/api/novels'
import AppAlert from '@/components/AppAlert.vue'
import AppButton from '@/components/AppButton.vue'
import ChapterList from '@/components/ChapterList.vue'
import ChapterNav from '@/components/ChapterNav.vue'
import ReaderSettingsPanel from '@/components/ReaderSettingsPanel.vue'
import {
  chapterPosition,
  loadReaderSettings,
  numberChapters,
  READER_FONTS,
  READER_LINE_SPACING,
  READER_WIDTHS,
  ReaderChapter,
  readerShortcut,
  readerThemeVars,
  ReaderSettings,
  saveReaderSettings,
  setLastRead,
  splitParagraphs
} from '@/domain/reader'
import { useAuthStore } from '@/store/auth'

type Drawer = 'toc' | 'settings' | null

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()

const novel = ref<Novel | null>(null)
const chapters = ref<ReaderChapter[]>([])
const content = ref<ChapterContent | null>(null)
const novelLoading = ref(true)
const chapterLoading = ref(false)
const notFound = ref(false)
const errorMessage = ref('')
const settings = ref<ReaderSettings>(loadReaderSettings())
const drawer = ref<Drawer>(null)
const heading = ref<HTMLElement | null>(null)
const drawerElement = ref<HTMLElement | null>(null)

let loadedNovelId: string | null = null
let novelRequest = 0
let chapterRequest = 0
let drawerOpener: HTMLElement | null = null

const novelId = computed(() => String(route.params.novelId || ''))
const chapterId = computed(() => String(route.params.chapterId || ''))
const position = computed(() => chapterPosition(chapters.value, content.value?.chapterId || chapterId.value))
const chapterTitle = computed(() => content.value?.title || position.value?.current.title || 'Untitled chapter')
const paragraphs = computed(() => splitParagraphs(content.value?.body))
const themeVars = computed(() => readerThemeVars(settings.value.theme))
const fontCss = computed(() => READER_FONTS[settings.value.fontFamily].css)
const lineHeight = computed(() => READER_LINE_SPACING[settings.value.lineSpacing].value)
const columnWidth = computed(() => READER_WIDTHS[settings.value.width].value)

const toolbarButton = 'inline-flex h-9 items-center gap-2 rounded-md px-2.5 text-sm font-medium hover:bg-[color:var(--reader-surface)]'

async function loadNovel (id: string): Promise<boolean> {
  const request = ++novelRequest
  novelLoading.value = true

  try {
    const [loadedNovel, chapterList] = await Promise.all([getNovel(id), listNovelChapters(id)])

    if (request !== novelRequest) {
      return false
    }

    novel.value = loadedNovel
    chapters.value = numberChapters(chapterList.items || [])
    loadedNovelId = id
    return true
  } catch (error) {
    if (request === novelRequest) {
      novel.value = null
      chapters.value = []
      notFound.value = isNovelNotFoundError(error)
      errorMessage.value = notFound.value ? '' : getNovelApiError(error)
    }

    return false
  } finally {
    if (request === novelRequest) {
      novelLoading.value = false
    }
  }
}

async function loadChapter (): Promise<void> {
  const id = novelId.value
  const chapter = chapterId.value
  const request = ++chapterRequest

  if (!id || !chapter) {
    return
  }

  notFound.value = false
  errorMessage.value = ''
  chapterLoading.value = true

  if (loadedNovelId !== id) {
    content.value = null
    const loaded = await loadNovel(id)

    if (!loaded || request !== chapterRequest) {
      if (request === chapterRequest) {
        chapterLoading.value = false
      }
      return
    }
  }

  try {
    const loadedContent = await getNovelChapterContent(id, chapter)

    // A later navigation owns the page now; drop this answer.
    if (request !== chapterRequest) {
      return
    }

    content.value = loadedContent
    const current = chapterPosition(chapters.value, loadedContent.chapterId || chapter)

    if (!current) {
      // Published after the list loaded: refresh the list once for numbering.
      await loadNovel(id)
      if (request !== chapterRequest) {
        return
      }
    }

    const placed = chapterPosition(chapters.value, loadedContent.chapterId || chapter)

    if (!placed) {
      content.value = null
      notFound.value = true
      return
    }

    setLastRead(auth.username, id, placed.current)
    document.title = `${loadedContent.title || placed.current.title} · ${novel.value?.title || 'Novel'} · Siththara`
    window.scrollTo({ top: 0 })
    await nextTick()
    heading.value?.focus({ preventScroll: true })
  } catch (error) {
    if (request !== chapterRequest) {
      return
    }

    content.value = null
    notFound.value = isNovelNotFoundError(error)
    errorMessage.value = notFound.value ? '' : getNovelChapterApiError(error)
  } finally {
    if (request === chapterRequest) {
      chapterLoading.value = false
    }
  }
}

function retry (): void {
  loadChapter()
}

function goTo (target: ReaderChapter | null | undefined): void {
  if (target) {
    router.push({ name: 'NovelChapter', params: { novelId: novelId.value, chapterId: target.chapterId } })
  }
}

function onKeydown (event: KeyboardEvent): void {
  if (drawer.value) {
    if (event.key === 'Escape') {
      closeDrawer()
    }
    return
  }

  const shortcut = readerShortcut(event)

  if (!shortcut || !position.value || chapterLoading.value) {
    return
  }

  const target = shortcut === 'previous' ? position.value.previous : position.value.next

  if (target) {
    event.preventDefault()
    goTo(target)
  }
}

async function openDrawer (kind: Exclude<Drawer, null>): Promise<void> {
  drawerOpener = document.activeElement as HTMLElement | null
  drawer.value = kind
  await nextTick()
  const active = drawerElement.value?.querySelector<HTMLElement>('[aria-current="page"]')
  active?.scrollIntoView({ block: 'center' })
  ;(active || drawerElement.value)?.focus()
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

/**
 * The drawer is a modal dialog: Tab and Shift+Tab wrap between its first and
 * last controls, so focus never reaches the app header or the page behind
 * (which is also `inert` while the drawer is open).
 */
function keepFocusInDrawer (event: KeyboardEvent): void {
  const root = drawerElement.value

  if (!root) {
    return
  }

  const focusable = Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE))

  if (!focusable.length) {
    event.preventDefault()
    root.focus()
    return
  }

  const first = focusable[0]
  const last = focusable[focusable.length - 1]
  const active = document.activeElement

  if (event.shiftKey && (active === first || active === root)) {
    event.preventDefault()
    last.focus()
  } else if (!event.shiftKey && active === last) {
    event.preventDefault()
    first.focus()
  }
}

function closeDrawer (): void {
  drawer.value = null
  drawerOpener?.focus()
  drawerOpener = null
}

watch(settings, (value) => saveReaderSettings(value), { deep: true })
watch([novelId, chapterId], () => {
  drawer.value = null
  loadChapter()
}, { immediate: true })

onMounted(() => window.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
</script>
