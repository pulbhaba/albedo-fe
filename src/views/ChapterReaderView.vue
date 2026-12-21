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
            <span aria-hidden="true">← </span>{{ novel?.title || content?.novelTitle || $t('reader.backToNovel') }}
          </router-link>
          <button type="button" :class="toolbarButton" :aria-expanded="drawer === 'toc' ? 'true' : 'false'" aria-controls="reader-drawer" @click="openDrawer('toc')">
            <svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path stroke-linecap="round" d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" /></svg>
            <span class="hidden sm:inline">{{ $t('reader.contents') }}</span><span class="sr-only sm:hidden">{{ $t('reader.contents') }}</span>
          </button>
          <button type="button" :class="toolbarButton" :aria-expanded="drawer === 'settings' ? 'true' : 'false'" aria-controls="reader-drawer" @click="openDrawer('settings')">
            <span class="font-serif text-base leading-none" aria-hidden="true">{{ $t('reader.settingsIcon') }}</span>
            <span class="hidden sm:inline">{{ $t('reader.settings') }}</span><span class="sr-only sm:hidden">{{ $t('reader.settings') }}</span>
          </button>
        </div>
      </div>

      <div class="px-4 pb-16 pt-8">
        <div v-if="chapterLoading && !content" class="mx-auto animate-pulse space-y-4" :style="{ maxWidth: columnWidth }" aria-busy="true">
          <span class="sr-only" role="status">{{ $t('reader.loadingChapter') }}</span>
          <div class="h-4 w-24 rounded" :style="{ background: 'var(--reader-surface)' }" />
          <div class="h-8 w-2/3 rounded" :style="{ background: 'var(--reader-surface)' }" />
          <div v-for="line in 8" :key="line" class="h-4 rounded" :style="{ background: 'var(--reader-surface)', width: `${70 + (line * 37) % 30}%` }" />
        </div>

        <div v-else-if="notFound" class="mx-auto max-w-xl space-y-4 py-10 text-center">
          <h1 class="text-2xl font-semibold">{{ $t('reader.notFoundTitle') }}</h1>
          <p :style="{ color: 'var(--reader-muted)' }">
            {{ $t('reader.notFoundDescription') }}
          </p>
          <div class="flex flex-wrap justify-center gap-2">
            <AppButton v-if="novel" :to="{ name: 'Novel', params: { novelId } }">{{ $t('reader.openContents') }}</AppButton>
            <AppButton v-else :to="{ name: 'Novels' }">{{ $t('common.browseNovels') }}</AppButton>
          </div>
        </div>

        <div v-else-if="errorMessage" class="mx-auto" :style="{ maxWidth: columnWidth }">
          <AppAlert tone="error" :title="$t('reader.loadFailedTitle')">
            {{ translate(errorMessage) }}
            <template #actions>
              <AppButton variant="danger" size="sm" @click="retry">{{ $t('common.tryAgain') }}</AppButton>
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
              {{ $t('reader.chapterOf', { number: position.number, total: position.total }) }}
            </p>
            <h1 ref="heading" tabindex="-1" class="mt-1 text-2xl font-semibold leading-tight outline-none sm:text-3xl" :style="{ fontFamily: fontCss }">
              {{ chapterTitle }}
            </h1>
          </header>

          <ChapterNav class="mb-10" :novel-id="novelId" :position="position" :label="$t('reader.navTop')" />

          <div
            ref="chapterBody"
            class="chapter-body"
            :style="{ fontFamily: fontCss, fontSize: `${settings.fontSize}px`, lineHeight: String(lineHeight) }"
          >
            <p v-for="(paragraph, index) in paragraphs" :key="index" class="mb-[1em] whitespace-pre-line">{{ paragraph }}</p>
            <p v-if="!paragraphs.length" :style="{ color: 'var(--reader-muted)' }">{{ $t('reader.noText') }}</p>
          </div>

          <div
            v-if="position.isLatest"
            class="mt-12 rounded-lg border px-5 py-6 text-center"
            :style="{ borderColor: 'var(--reader-border)', background: 'var(--reader-surface)' }"
            role="status"
          >
            <p class="font-semibold">{{ $t('reader.endTitle') }}</p>
            <p class="mt-1 text-sm" :style="{ color: 'var(--reader-muted)' }">
              {{ $t('reader.caughtUp', { number: position.number }) }}
              <template v-if="novel?.completionStatus === 'completed'">{{ $t('reader.complete') }}</template>
            </p>
          </div>

          <ChapterNav class="mt-10" :novel-id="novelId" :position="position" :label="$t('reader.navBottom')" />

          <p class="mt-6 hidden text-center text-xs sm:block" :style="{ color: 'var(--reader-muted)' }">
            {{ $t('reader.keyboardTip') }}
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
      :aria-label="drawer === 'toc' ? $t('novelPage.tableOfContents') : $t('reader.settings')"
      tabindex="-1"
      @keydown.esc.stop="closeDrawer"
      @keydown.tab="keepFocusInDrawer"
    >
      <div class="flex items-center justify-between border-b px-4 py-3" :style="{ borderColor: 'var(--reader-border)' }">
        <h2 class="font-semibold">{{ drawer === 'toc' ? $t('novelPage.tableOfContents') : $t('reader.settings') }}</h2>
        <button type="button" :class="toolbarButton" @click="closeDrawer">
          <span class="sr-only">{{ $t('common.close') }}</span>
          <svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path stroke-linecap="round" d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
      </div>
      <div class="flex-1 overflow-y-auto p-3">
        <div v-if="drawer === 'toc' && !chapters.length" ref="tocStatus" tabindex="-1" class="px-3 py-2 text-sm focus:outline-none" :style="{ color: 'var(--reader-muted)' }">
          <p v-if="novelLoading" role="status">{{ $t('reader.loadingContents') }}</p>
          <template v-else-if="tocFailed">
            <p role="alert">{{ $t('reader.contentsFailed') }}</p>
            <button type="button" class="mt-3 rounded-md border px-3 py-1.5 font-medium hover:bg-[color:var(--reader-surface)]" :style="{ borderColor: 'var(--reader-border)', color: 'var(--reader-text)' }" @click="retryContents">
              {{ $t('common.tryAgain') }}
            </button>
          </template>
          <p v-else>{{ $t('reader.noChapters') }}</p>
        </div>
        <ChapterList
          v-else-if="drawer === 'toc'"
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
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import {
  ChapterContent,
  getNovel,
  getNovelChapterApiError,
  getNovelChapterContent,
  getReadingProgress,
  isNovelNotFoundError,
  listNovelChapters,
  Novel,
  PublishedChapter,
  saveReadingProgress
} from '@/api/novels'
import AppAlert from '@/components/AppAlert.vue'
import { Message, msg, translate } from '@/i18n/message'
import AppButton from '@/components/AppButton.vue'
import ChapterList from '@/components/ChapterList.vue'
import ChapterNav from '@/components/ChapterNav.vue'
import ReaderSettingsPanel from '@/components/ReaderSettingsPanel.vue'
import {
  ChapterLink,
  chapterNavigation,
  FontLoader,
  loadReaderSettings,
  ProgressSaver,
  READER_FONTS,
  READER_LINE_SPACING,
  READER_WIDTHS,
  readerShortcut,
  readerThemeVars,
  ReaderSettings,
  openingPlan,
  saveReaderSettings,
  SavedProgress,
  scrollFraction,
  scrollTopFor,
  splitParagraphs,
  waitForFonts
} from '@/domain/reader'
import { pageTitle } from '@/i18n'

type Drawer = 'toc' | 'settings' | null

const route = useRoute()
const router = useRouter()
const { t } = useI18n()

const novel = ref<Novel | null>(null)
const chapters = ref<PublishedChapter[]>([])
const content = ref<ChapterContent | null>(null)
const novelLoading = ref(false)
const tocFailed = ref(false)
const tocStatus = ref<HTMLElement | null>(null)
const chapterLoading = ref(false)
const notFound = ref(false)
const errorMessage = ref<Message | null>(null)
const settings = ref<ReaderSettings>(loadReaderSettings())
const drawer = ref<Drawer>(null)
const heading = ref<HTMLElement | null>(null)
const chapterBody = ref<HTMLElement | null>(null)
const drawerElement = ref<HTMLElement | null>(null)

const progress = new ProgressSaver((id, input, options) => saveReadingProgress(id, input, options))

let loadedNovelId: string | null = null
let novelRequest = 0
let chapterRequest = 0
let drawerOpener: HTMLElement | null = null
/** True while the shown chapter is the one being read. */
let tracking = false
/**
 * True once the reader has used the page (wheel, touch, key, pointer) since
 * the chapter opened, so only their own scrolling is saved, never the
 * programmatic scroll to the top or to the restored position.
 */
let userActive = false

const novelId = computed(() => String(route.params.novelId || ''))
const chapterId = computed(() => String(route.params.chapterId || ''))
const position = computed(() => content.value ? chapterNavigation(content.value) : null)
const chapterTitle = computed(() => content.value?.title || t('reader.untitledChapter'))
const paragraphs = computed(() => splitParagraphs(content.value?.body))
const themeVars = computed(() => readerThemeVars(settings.value.theme))
const fontCss = computed(() => READER_FONTS[settings.value.fontFamily].css)
const lineHeight = computed(() => READER_LINE_SPACING[settings.value.lineSpacing].value)
const columnWidth = computed(() => READER_WIDTHS[settings.value.width].value)

const toolbarButton = 'inline-flex h-9 items-center gap-2 rounded-md px-2.5 text-sm font-medium hover:bg-[color:var(--reader-surface)]'

/**
 * Loads the novel (completion status) and its table of contents. The chapter
 * itself does not depend on them, so a failure only leaves the drawer empty.
 */
async function loadNovel (id: string): Promise<void> {
  const request = ++novelRequest
  loadedNovelId = id
  novel.value = null
  chapters.value = []
  novelLoading.value = true
  tocFailed.value = false

  try {
    const [loadedNovel, chapterList] = await Promise.all([getNovel(id), listNovelChapters(id)])

    if (request === novelRequest) {
      novel.value = loadedNovel
      chapters.value = chapterList.items || []
    }
  } catch {
    if (request === novelRequest) {
      // Try again with the next chapter, or from the drawer.
      loadedNovelId = null
      tocFailed.value = true
    }
  } finally {
    if (request === novelRequest) {
      novelLoading.value = false
    }
  }
}

/** Loads the table of contents again, keeping focus in the drawer. */
function retryContents (): void {
  tocStatus.value?.focus()
  loadNovel(novelId.value)
}

function pageScrollFraction (): number {
  return scrollFraction(window.scrollY, document.documentElement.scrollHeight, window.innerHeight)
}

/** The saved progress; an error other than `404` leaves it unknown. */
async function loadSavedProgress (id: string): Promise<SavedProgress> {
  try {
    return { known: true, progress: await getReadingProgress(id) }
  } catch {
    return { known: false }
  }
}

async function loadChapter (): Promise<void> {
  const id = novelId.value
  const chapter = chapterId.value
  const request = ++chapterRequest

  if (!id || !chapter) {
    return
  }

  // Keep the place in the chapter being left before the next one loads.
  tracking = false
  userActive = false
  progress.flush()

  notFound.value = false
  errorMessage.value = null
  chapterLoading.value = true

  if (loadedNovelId !== id) {
    content.value = null
    loadNovel(id)
  }

  try {
    const [loadedContent, saved] = await Promise.all([getNovelChapterContent(id, chapter), loadSavedProgress(id)])

    // A later navigation owns the page now; drop this answer.
    if (request !== chapterRequest) {
      return
    }

    content.value = loadedContent
    // A message, so the fallback words follow a language switch.
    pageTitle.value = msg('reader.pageTitle', {
      chapter: loadedContent.title || msg('reader.untitledChapter'),
      novel: loadedContent.novelTitle || msg('routes.novel')
    })
    const plan = openingPlan(saved, loadedContent.chapterId)

    await nextTick()
    if (request !== chapterRequest) {
      return
    }

    // The bundled fonts swap in when they arrive and change the page height,
    // so a saved place is measured only once they have loaded (or timed out).
    if (plan.restore) {
      await waitForReaderFonts(loadedContent)
      if (request !== chapterRequest) {
        return
      }
    }

    window.scrollTo({ top: scrollTopFor(plan.restore, document.documentElement.scrollHeight, window.innerHeight) })
    heading.value?.focus({ preventScroll: true })

    progress.open(id, loadedContent.chapterId, plan.save ? 0 : plan.restore, plan.save)
    userActive = false
    tracking = true
  } catch (error) {
    if (request !== chapterRequest) {
      return
    }

    content.value = null
    notFound.value = isNovelNotFoundError(error)
    errorMessage.value = notFound.value ? null : getNovelChapterApiError(error)
  } finally {
    if (request === chapterRequest) {
      chapterLoading.value = false
    }
  }
}

/** Waits for the reader font, at the current size, for the chapter's text. */
function waitForReaderFonts (chapter: ChapterContent): Promise<boolean> {
  const body = chapterBody.value
  const family = body ? window.getComputedStyle(body).fontFamily : ''
  const fonts = typeof document !== 'undefined' ? (document as Document & { fonts?: FontLoader }).fonts : null
  return waitForFonts(fonts, family && `${settings.value.fontSize}px ${family}`, `${chapter.title} ${chapter.body}`)
}

function retry (): void {
  loadChapter()
}

function goTo (target: ChapterLink | null | undefined): void {
  if (target) {
    router.push({ name: 'NovelChapter', params: { novelId: novelId.value, chapterId: target.chapterId } })
  }
}

function onScroll (): void {
  if (tracking && userActive) {
    progress.scrolled(pageScrollFraction())
  }
}

function onUserInput (): void {
  userActive = true
}

/** The tab is hidden or the page is going away: send the last position now. */
function onPageHidden (): void {
  if (tracking) {
    progress.flush(true)
  }
}

function onVisibilityChange (): void {
  if (document.visibilityState === 'hidden') {
    onPageHidden()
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

const USER_INPUT_EVENTS = ['wheel', 'touchstart', 'keydown', 'pointerdown'] as const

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

onMounted(() => {
  window.addEventListener('keydown', onKeydown)
  window.addEventListener('scroll', onScroll, { passive: true })
  USER_INPUT_EVENTS.forEach((type) => window.addEventListener(type, onUserInput, { passive: true, capture: true }))
  window.addEventListener('pagehide', onPageHidden)
  document.addEventListener('visibilitychange', onVisibilityChange)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  window.removeEventListener('scroll', onScroll)
  USER_INPUT_EVENTS.forEach((type) => window.removeEventListener(type, onUserInput, { capture: true }))
  window.removeEventListener('pagehide', onPageHidden)
  document.removeEventListener('visibilitychange', onVisibilityChange)
  chapterRequest += 1
  if (tracking) {
    tracking = false
    progress.flush()
  }
  progress.close()
})
</script>
