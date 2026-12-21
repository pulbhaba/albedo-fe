import type { LibraryItem } from '@/api/library'
import type { ChapterContent, PublishedChapter, ReadingProgress, SaveProgressInput, SaveProgressOptions } from '@/api/novels'
import { parseServiceTime } from './serviceTime'

/*
 * Reader helpers.
 *
 * Chapter numbers, previous/next chapters, and reading progress come from the
 * novels service. Only reader settings are kept in `localStorage`; an older
 * per-browser last-read entry is moved to the server once and then removed.
 */

/** A neighbouring chapter link in the reader. */
export interface ChapterLink {
  chapterId: string
  number: number
}

export interface ChapterNavigation {
  number: number
  total: number
  previous: ChapterLink | null
  next: ChapterLink | null
  /** True for the latest published chapter. */
  isLatest: boolean
}

/**
 * Previous and next links from the chapter content. Published chapters are
 * numbered without gaps, so the neighbours are one number away.
 */
export function chapterNavigation (
  content: Pick<ChapterContent, 'number' | 'totalPublishedChapters' | 'previousChapterId' | 'nextChapterId'>
): ChapterNavigation {
  return {
    number: content.number,
    total: content.totalPublishedChapters,
    previous: content.previousChapterId ? { chapterId: content.previousChapterId, number: content.number - 1 } : null,
    next: content.nextChapterId ? { chapterId: content.nextChapterId, number: content.number + 1 } : null,
    isLatest: !content.nextChapterId
  }
}

/**
 * Splits a plain-text chapter body into paragraphs at blank lines. Single line
 * breaks stay inside their paragraph; the text is never parsed as HTML.
 */
export function splitParagraphs (body: string | null | undefined): string[] {
  if (!body) {
    return []
  }

  return body
    .replace(/\r\n?/g, '\n')
    .split(/\n(?:[ \t]*\n)+/)
    .map((paragraph) => paragraph.trim())
    .filter((paragraph) => paragraph.length > 0)
}

/* Storage */

/** The part of `Storage` the reader uses, so tests can pass a fake. */
export interface KeyValueStorage {
  getItem: (key: string) => string | null
  setItem: (key: string, value: string) => void
  removeItem: (key: string) => void
}

function browserStorage (): KeyValueStorage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null
  } catch {
    return null
  }
}

function readJson (storage: KeyValueStorage | null, key: string): unknown {
  try {
    const raw = storage?.getItem(key)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

function writeJson (storage: KeyValueStorage | null, key: string, value: unknown): void {
  try {
    storage?.setItem(key, JSON.stringify(value))
  } catch {
    // Storage may be full or disabled; reading still works without it.
  }
}

/* Reader settings */

export type ReaderTheme = 'dark' | 'light' | 'sepia'
export type ReaderFontFamily = 'serif' | 'sans'
export type ReaderLineSpacing = 'compact' | 'normal' | 'relaxed'
export type ReaderWidth = 'narrow' | 'medium' | 'wide'

export interface ReaderSettings {
  /** Body text size in pixels. */
  fontSize: number
  fontFamily: ReaderFontFamily
  lineSpacing: ReaderLineSpacing
  width: ReaderWidth
  theme: ReaderTheme
}

export const READER_SETTINGS_KEY = 'albedo.reader.settings'

export const FONT_SIZES = [16, 18, 20, 22, 24, 26] as const

export const DEFAULT_READER_SETTINGS: ReaderSettings = {
  fontSize: 20,
  fontFamily: 'serif',
  lineSpacing: 'normal',
  width: 'medium',
  theme: 'dark'
}

export interface ReaderThemeColors {
  background: string
  text: string
  muted: string
  border: string
  /** Raised surfaces: menus, drawers, hovered rows. */
  surface: string
}

export const READER_THEMES: Record<ReaderTheme, ReaderThemeColors> = {
  dark: { background: '#1A1A1C', text: '#E5E7EB', muted: '#9CA3AF', border: '#2E2E33', surface: '#222224' },
  light: { background: '#FBFBF9', text: '#1F2328', muted: '#5B6169', border: '#E2E2DE', surface: '#F1F1EE' },
  sepia: { background: '#F4ECD8', text: '#3B2F1E', muted: '#6E5C43', border: '#DCCDAA', surface: '#EBE0C5' }
}

/** CSS custom properties for a theme, used by the reader and its panels. */
export function readerThemeVars (theme: ReaderTheme): Record<string, string> {
  const colors = READER_THEMES[theme]
  return {
    '--reader-bg': colors.background,
    '--reader-text': colors.text,
    '--reader-muted': colors.muted,
    '--reader-border': colors.border,
    '--reader-surface': colors.surface
  }
}

/**
 * Reader fonts: the bundled Literata (serif) and Inter (sans) stacks, with Noto
 * Sinhala fallbacks. The stacks are defined once in `tailwind.config.js` and
 * exposed as CSS variables in `tailwind.css`; the keys are stored settings.
 */
export const READER_FONTS: Record<ReaderFontFamily, { css: string }> = {
  serif: { css: 'var(--font-serif)' },
  sans: { css: 'var(--font-sans)' }
}

export const READER_LINE_SPACING: Record<ReaderLineSpacing, { value: number }> = {
  compact: { value: 1.5 },
  normal: { value: 1.75 },
  relaxed: { value: 2 }
}

/** Text column widths; all within a comfortable 60–80 characters per line. */
export const READER_WIDTHS: Record<ReaderWidth, { value: string }> = {
  narrow: { value: '60ch' },
  medium: { value: '70ch' },
  wide: { value: '80ch' }
}

function oneOf<T extends string> (value: unknown, options: Record<T, unknown>, fallback: T): T {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(options, value) ? value as T : fallback
}

/** Settings from untrusted input (storage), with defaults for anything invalid. */
export function sanitizeReaderSettings (value: unknown): ReaderSettings {
  const input = (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>
  const fontSize = typeof input.fontSize === 'number' && (FONT_SIZES as readonly number[]).includes(input.fontSize)
    ? input.fontSize
    : DEFAULT_READER_SETTINGS.fontSize

  return {
    fontSize,
    fontFamily: oneOf(input.fontFamily, READER_FONTS, DEFAULT_READER_SETTINGS.fontFamily),
    lineSpacing: oneOf(input.lineSpacing, READER_LINE_SPACING, DEFAULT_READER_SETTINGS.lineSpacing),
    width: oneOf(input.width, READER_WIDTHS, DEFAULT_READER_SETTINGS.width),
    theme: oneOf(input.theme, READER_THEMES, DEFAULT_READER_SETTINGS.theme)
  }
}

export function loadReaderSettings (storage: KeyValueStorage | null = browserStorage()): ReaderSettings {
  return sanitizeReaderSettings(readJson(storage, READER_SETTINGS_KEY))
}

export function saveReaderSettings (settings: ReaderSettings, storage: KeyValueStorage | null = browserStorage()): void {
  writeJson(storage, READER_SETTINGS_KEY, sanitizeReaderSettings(settings))
}

/** One step up or down the font size scale, clamped to its ends. */
export function stepFontSize (current: number, direction: 1 | -1): number {
  const sizes = FONT_SIZES as readonly number[]
  const index = sizes.indexOf(current)
  const start = index < 0 ? sizes.indexOf(DEFAULT_READER_SETTINGS.fontSize) : index
  return sizes[Math.min(Math.max(start + direction, 0), sizes.length - 1)]
}

/* Fonts */

/** The part of `document.fonts` (`FontFaceSet`) the reader uses, so tests can pass a fake. */
export interface FontLoader {
  load: (font: string, text?: string) => Promise<unknown>
  /** Settles once every font the page has started loading is done. */
  ready?: Promise<unknown>
}

export const FONT_WAIT_TIMEOUT_MS = 1500

/** Characters sent to `fonts.load` so it picks the faces (subsets) the chapter needs. */
const FONT_SAMPLE_LENGTH = 400

export interface WaitForFontsOptions {
  timeoutMs?: number
  setTimer?: (callback: () => void, ms: number) => unknown
  clearTimer?: (timer: unknown) => void
}

/**
 * Waits until the faces for `font` (a CSS `font` shorthand such as
 * `20px "Literata Variable", serif`) that `text` needs have loaded, and then
 * for any other font the page is loading, so a restored scroll position is
 * measured on the final layout. Never rejects and never waits longer than the
 * timeout; without the Font Loading API (tests, old browsers) it resolves at
 * once. Resolves true when the fonts loaded.
 */
export function waitForFonts (
  fonts: FontLoader | null | undefined,
  font: string,
  text: string,
  options: WaitForFontsOptions = {}
): Promise<boolean> {
  if (!fonts || typeof fonts.load !== 'function' || !font) {
    return Promise.resolve(false)
  }

  const setTimer = options.setTimer ?? ((callback, ms) => setTimeout(callback, ms))
  const clearTimer = options.clearTimer ?? ((timer) => clearTimeout(timer as ReturnType<typeof setTimeout>))
  const sample = text.slice(0, FONT_SAMPLE_LENGTH) || undefined

  return new Promise<boolean>((resolve) => {
    const timer = setTimer(() => resolve(false), options.timeoutMs ?? FONT_WAIT_TIMEOUT_MS)
    const done = (loaded: boolean) => {
      clearTimer(timer)
      resolve(loaded)
    }

    try {
      // The chapter font, then any other font the page is loading (the header).
      fonts.load(font, sample)
        .then(() => fonts.ready)
        .then(() => done(true), () => done(false))
    } catch {
      done(false)
    }
  })
}

/* Reading progress */

export interface ReadingTarget {
  chapter: PublishedChapter
  /** True when resuming the progress chapter, false when starting at chapter 1. */
  resume: boolean
}

/**
 * The chapter the primary action opens: the progress chapter while it is
 * still in the list, otherwise chapter 1. Null when nothing is published.
 */
export function readingTarget (
  chapters: readonly PublishedChapter[],
  progress: Pick<ReadingProgress, 'chapterId'> | null | undefined
): ReadingTarget | null {
  if (!chapters.length) {
    return null
  }

  const resumed = progress && chapters.find((chapter) => chapter.chapterId === progress.chapterId)
  return resumed ? { chapter: resumed, resume: true } : { chapter: chapters[0], resume: false }
}

/** How far down the page the reader is, from 0 (top) to 1 (bottom). */
export function scrollFraction (scrollTop: number, scrollHeight: number, viewportHeight: number): number {
  const range = scrollHeight - viewportHeight

  if (!(range > 0) || !Number.isFinite(scrollTop)) {
    return 0
  }

  return Math.min(Math.max(scrollTop / range, 0), 1)
}

/** The scroll offset for a saved fraction on a page of the given size. */
export function scrollTopFor (fraction: number | null | undefined, scrollHeight: number, viewportHeight: number): number {
  if (typeof fraction !== 'number' || !Number.isFinite(fraction)) {
    return 0
  }

  const range = Math.max(scrollHeight - viewportHeight, 0)
  return Math.round(Math.min(Math.max(fraction, 0), 1) * range)
}

/** What the reader knows about saved progress when a chapter opens. */
export type SavedProgress =
  | { known: true, progress: ReadingProgress | null }
  /** Loading the progress failed (not a `404`): it may exist. */
  | { known: false }

export interface OpeningPlan {
  /** Scroll fraction to restore, or null to start at the top. */
  restore: number | null
  /** Whether opening the chapter saves progress at once (position 0). */
  save: boolean
}

/**
 * How a chapter opens given the saved progress. Opening the saved chapter
 * restores its position and sends nothing, so a reload, Back, or a plain link
 * never resets the saved place; only the reader's own scrolling saves. Opening
 * another chapter saves it at the top. When the progress could not be loaded,
 * nothing is saved on open, so an error never replaces real progress.
 */
export function openingPlan (saved: SavedProgress, chapterId: string): OpeningPlan {
  if (!saved.known) {
    return { restore: null, save: false }
  }

  if (saved.progress && saved.progress.chapterId === chapterId) {
    return { restore: saved.progress.position ?? 0, save: false }
  }

  return { restore: null, save: true }
}

/** Positions are sent with four decimals; finer changes are not worth a request. */
function roundPosition (position: number): number {
  return Math.round(Math.min(Math.max(position, 0), 1) * 10000) / 10000
}

export type SaveProgress = (
  novelId: string,
  input: SaveProgressInput,
  options: SaveProgressOptions
) => Promise<unknown>

export interface ProgressSaverOptions {
  /** Shortest time between two saves while scrolling. */
  intervalMs?: number
  now?: () => number
  setTimer?: (callback: () => void, ms: number) => unknown
  clearTimer?: (timer: unknown) => void
}

export const PROGRESS_SAVE_INTERVAL_MS = 15000

/**
 * Saves the reader's place to the server without flooding it:
 *
 * - `open` saves at once when a chapter opens;
 * - `scrolled` records the position and saves it at most once per interval;
 * - `flush` saves a position that has not been sent yet, for example when the
 *   reader moves to another chapter, leaves, or hides the tab (`keepalive`).
 *
 * Saves are sent in order so an older position never lands after a newer one.
 * Failures are ignored: progress is best effort and the next save repeats it.
 */
export class ProgressSaver {
  private readonly save: SaveProgress
  private readonly intervalMs: number
  private readonly now: () => number
  private readonly setTimer: (callback: () => void, ms: number) => unknown
  private readonly clearTimer: (timer: unknown) => void
  private novelId = ''
  private chapterId = ''
  private position: number | null = null
  private savedPosition: number | null = null
  private lastSaveAt = -Infinity
  private timer: unknown = null
  private queue: Promise<void> = Promise.resolve()

  constructor (save: SaveProgress, options: ProgressSaverOptions = {}) {
    this.save = save
    this.intervalMs = options.intervalMs ?? PROGRESS_SAVE_INTERVAL_MS
    this.now = options.now ?? (() => Date.now())
    this.setTimer = options.setTimer ?? ((callback, ms) => setTimeout(callback, ms))
    this.clearTimer = options.clearTimer ?? ((timer) => clearTimeout(timer as ReturnType<typeof setTimeout>))
  }

  /**
   * The reader opened a chapter: sends anything pending for the last one, then
   * follows this one. With `save` false nothing is sent until the reader
   * scrolls to a different position (see `openingPlan`).
   */
  open (novelId: string, chapterId: string, position: number | null = 0, save = true): Promise<void> {
    this.flush()
    this.novelId = novelId
    this.chapterId = chapterId
    this.position = position === null ? null : roundPosition(position)

    if (!save) {
      this.savedPosition = this.position
      return this.queue
    }

    return this.send(false)
  }

  /** The reader scrolled the open chapter. */
  scrolled (position: number): void {
    if (!this.chapterId) {
      return
    }

    this.position = roundPosition(position)

    if (this.timer !== null || this.position === this.savedPosition) {
      return
    }

    const wait = Math.max(this.lastSaveAt + this.intervalMs - this.now(), 0)
    this.timer = this.setTimer(() => {
      this.timer = null
      if (this.position !== this.savedPosition) {
        this.send(false)
      }
    }, wait)
  }

  /** Saves a position that has not been sent yet. */
  flush (keepalive = false): Promise<void> {
    this.cancelTimer()

    if (!this.chapterId || this.position === this.savedPosition) {
      return this.queue
    }

    return this.send(keepalive)
  }

  /** Stops saving for the current chapter (after a final `flush`). */
  close (): void {
    this.cancelTimer()
    this.novelId = ''
    this.chapterId = ''
    this.position = null
    this.savedPosition = null
  }

  private cancelTimer (): void {
    if (this.timer !== null) {
      this.clearTimer(this.timer)
      this.timer = null
    }
  }

  private send (keepalive: boolean): Promise<void> {
    const novelId = this.novelId
    const input: SaveProgressInput = { chapterId: this.chapterId, position: this.position }
    this.savedPosition = this.position
    this.lastSaveAt = this.now()

    const request = () => this.save(novelId, input, { keepalive }).then(() => undefined, () => undefined)

    // A final save must start before the page goes away, so it does not wait
    // for an earlier request.
    this.queue = keepalive ? request() : this.queue.then(request)
    return this.queue
  }
}

/* Older per-browser last-read chapter */

const LEGACY_LAST_READ_PREFIX = 'albedo.reader.lastRead'

/** Storage key the reader used for one user's last-read chapter of one novel. */
export function legacyLastReadKey (username: string, novelId: string | number): string {
  return `${LEGACY_LAST_READ_PREFIX}:${encodeURIComponent(username)}:${encodeURIComponent(String(novelId))}`
}

/** The chapter ID stored by the older reader, or null. */
export function getLegacyLastRead (
  username: string | null | undefined,
  novelId: string | number,
  storage: KeyValueStorage | null = browserStorage()
): string | null {
  if (!username) {
    return null
  }

  const value = readJson(storage, legacyLastReadKey(username, novelId)) as { chapterId?: unknown } | null
  return value && typeof value.chapterId === 'string' && value.chapterId ? value.chapterId : null
}

function removeKey (storage: KeyValueStorage | null, key: string): void {
  try {
    storage?.removeItem(key)
  } catch {
    // Nothing else to do; the entry is ignored once the server has progress.
  }
}

export type MigrateSave = (novelId: string, input: SaveProgressInput) => Promise<ReadingProgress>

/**
 * Moves a last-read chapter stored in this browser by the older reader to the
 * server, once. The server's progress wins when it has some; a chapter that is
 * gone (`404`) is dropped.
 *
 * Known edge case: the service reports progress on an unpublished chapter as
 * none (it keeps the row so republishing restores it). The client cannot tell
 * that apart from no progress, so an older browser entry is moved over it.
 * Accepted: it needs an unpublished progress chapter and a browser entry from
 * before server progress existed, and the entry is then deleted. The browser entry is removed in both cases and kept
 * only when the save fails for another reason, so a later visit tries again.
 *
 * Returns the progress to show: the server's, the migrated one, or null.
 */
export async function migrateLegacyLastRead (
  username: string | null | undefined,
  novelId: string | number,
  serverProgress: ReadingProgress | null | undefined,
  save: MigrateSave,
  storage: KeyValueStorage | null = browserStorage()
): Promise<ReadingProgress | null> {
  const chapterId = getLegacyLastRead(username, novelId, storage)

  if (!username || !chapterId) {
    return serverProgress ?? null
  }

  const key = legacyLastReadKey(username, novelId)

  if (serverProgress) {
    removeKey(storage, key)
    return serverProgress
  }

  try {
    const migrated = await save(String(novelId), { chapterId, position: null })
    removeKey(storage, key)
    return migrated
  } catch (error) {
    if ((error as { response?: { status?: number } } | undefined)?.response?.status === 404) {
      removeKey(storage, key)
    }
    return null
  }
}

/* Library */

export interface LegacyMigration {
  novelId: string | number
  /** The server's progress; when present it wins and the browser entry is only deleted. */
  progress: ReadingProgress | null
}

/**
 * The library novels that still have an older browser last-read entry, each
 * with its server progress, so the entry is moved (no server progress) or
 * deleted (server progress wins).
 */
export function legacyMigrations (
  username: string | null | undefined,
  items: readonly Pick<LibraryItem, 'novel' | 'progress'>[],
  storage: KeyValueStorage | null = browserStorage()
): LegacyMigration[] {
  return items
    .filter((item) => getLegacyLastRead(username, item.novel.id, storage))
    .map((item) => ({ novelId: item.novel.id, progress: item.progress ?? null }))
}

export interface LibraryReading {
  /** `unstarted`: no progress; `caught-up`: nothing unread; `reading`: chapters left. */
  state: 'unstarted' | 'reading' | 'caught-up'
  unread: number
  /** A chapter was published after the reader last saved progress, and it is unread. */
  hasNewChapter: boolean
}

/** Milliseconds since the epoch, or NaN for a missing or invalid time (NaN never compares greater). */
function time (value: string | null | undefined): number {
  return parseServiceTime(value)?.getTime() ?? NaN
}

/** What the library card says about the reader's place in a novel. */
export function libraryReading (item: Pick<LibraryItem, 'progress' | 'latestChapter' | 'unreadChapterCount'>): LibraryReading {
  const unread = Math.max(0, Math.floor(item.unreadChapterCount || 0))

  if (!item.progress) {
    return { state: 'unstarted', unread, hasNewChapter: false }
  }

  const published = time(item.latestChapter?.publishedAt)
  const saved = time(item.progress.updatedAt)

  return {
    state: unread > 0 ? 'reading' : 'caught-up',
    unread,
    hasNewChapter: unread > 0 && published > saved
  }
}

/* Keyboard */

/** True when a key press belongs to a text field, so reader shortcuts must ignore it. */
export function isTypingTarget (target: EventTarget | null): boolean {
  const element = target as (HTMLElement & { isContentEditable?: boolean }) | null

  if (!element || typeof element.tagName !== 'string') {
    return false
  }

  const tag = element.tagName.toLowerCase()
  return tag === 'input' || tag === 'textarea' || tag === 'select' || Boolean(element.isContentEditable)
}

export type ReaderShortcut = 'previous' | 'next' | null

export function readerShortcut (event: Pick<KeyboardEvent, 'key' | 'target' | 'altKey' | 'ctrlKey' | 'metaKey' | 'shiftKey' | 'defaultPrevented'>): ReaderShortcut {
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || isTypingTarget(event.target)) {
    return null
  }

  if (event.key === 'ArrowLeft') {
    return 'previous'
  }

  return event.key === 'ArrowRight' ? 'next' : null
}
