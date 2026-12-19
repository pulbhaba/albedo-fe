import type { Chapter } from '@/api/novels'

/*
 * Reader helpers.
 *
 * Chapter numbers, previous/next chapters, and reading progress are derived
 * on the client for now: numbers and navigation from the published chapter
 * list ordered by `displayOrder`, progress from `localStorage`. When the
 * novels service returns chapter numbers, neighbour IDs, and reading progress,
 * only this module needs to switch to those fields.
 */

/** A published chapter with its 1-based reading number. */
export interface ReaderChapter extends Chapter {
  number: number
}

export interface ChapterPosition {
  current: ReaderChapter
  previous: ReaderChapter | null
  next: ReaderChapter | null
  /** True for the latest published chapter. */
  isLatest: boolean
}

/** Published chapters in reading order, numbered from 1. */
export function numberChapters (chapters: readonly Chapter[]): ReaderChapter[] {
  return chapters
    .filter((chapter) => !chapter.status || chapter.status === 'published')
    .slice()
    .sort((a, b) => a.displayOrder - b.displayOrder)
    .map((chapter, index) => ({ ...chapter, number: index + 1 }))
}

/** Where a chapter sits among the published chapters, or null when it is not one of them. */
export function chapterPosition (chapters: readonly ReaderChapter[], chapterId: string): ChapterPosition | null {
  const index = chapters.findIndex((chapter) => chapter.chapterId === chapterId)

  if (index < 0) {
    return null
  }

  return {
    current: chapters[index],
    previous: chapters[index - 1] || null,
    next: chapters[index + 1] || null,
    isLatest: index === chapters.length - 1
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
  label: string
  background: string
  text: string
  muted: string
  border: string
  /** Raised surfaces: menus, drawers, hovered rows. */
  surface: string
}

export const READER_THEMES: Record<ReaderTheme, ReaderThemeColors> = {
  dark: { label: 'Dark', background: '#1A1A1C', text: '#E5E7EB', muted: '#9CA3AF', border: '#2E2E33', surface: '#222224' },
  light: { label: 'Light', background: '#FBFBF9', text: '#1F2328', muted: '#5B6169', border: '#E2E2DE', surface: '#F1F1EE' },
  sepia: { label: 'Sepia', background: '#F4ECD8', text: '#3B2F1E', muted: '#6E5C43', border: '#DCCDAA', surface: '#EBE0C5' }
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

export const READER_FONTS: Record<ReaderFontFamily, { label: string, css: string }> = {
  serif: { label: 'Serif', css: 'Georgia, Cambria, "Times New Roman", Times, serif' },
  sans: { label: 'Sans', css: 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif' }
}

export const READER_LINE_SPACING: Record<ReaderLineSpacing, { label: string, value: number }> = {
  compact: { label: 'Compact', value: 1.5 },
  normal: { label: 'Normal', value: 1.75 },
  relaxed: { label: 'Relaxed', value: 2 }
}

/** Text column widths; all within a comfortable 60–80 characters per line. */
export const READER_WIDTHS: Record<ReaderWidth, { label: string, value: string }> = {
  narrow: { label: 'Narrow', value: '60ch' },
  medium: { label: 'Medium', value: '70ch' },
  wide: { label: 'Wide', value: '80ch' }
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

/* Last-read chapter */

export interface LastRead {
  chapterId: string
  /** Chapter number and title when it was read, for display only. */
  chapterNumber?: number
  chapterTitle?: string
  readAt: string
}

const LAST_READ_PREFIX = 'albedo.reader.lastRead'

/** Storage key for one user's last-read chapter of one novel. */
export function lastReadKey (username: string, novelId: string | number): string {
  return `${LAST_READ_PREFIX}:${encodeURIComponent(username)}:${encodeURIComponent(String(novelId))}`
}

export function getLastRead (
  username: string | null | undefined,
  novelId: string | number,
  storage: KeyValueStorage | null = browserStorage()
): LastRead | null {
  if (!username) {
    return null
  }

  const value = readJson(storage, lastReadKey(username, novelId)) as Partial<LastRead> | null

  if (!value || typeof value.chapterId !== 'string' || !value.chapterId) {
    return null
  }

  return {
    chapterId: value.chapterId,
    chapterNumber: typeof value.chapterNumber === 'number' ? value.chapterNumber : undefined,
    chapterTitle: typeof value.chapterTitle === 'string' ? value.chapterTitle : undefined,
    readAt: typeof value.readAt === 'string' ? value.readAt : ''
  }
}

export function setLastRead (
  username: string | null | undefined,
  novelId: string | number,
  chapter: Pick<ReaderChapter, 'chapterId' | 'number' | 'title'>,
  storage: KeyValueStorage | null = browserStorage(),
  now: Date = new Date()
): void {
  if (!username) {
    return
  }

  const value: LastRead = {
    chapterId: chapter.chapterId,
    chapterNumber: chapter.number,
    chapterTitle: chapter.title,
    readAt: now.toISOString()
  }
  writeJson(storage, lastReadKey(username, novelId), value)
}

export interface ReadingTarget {
  chapter: ReaderChapter
  /** True when resuming a stored chapter, false when starting at chapter 1. */
  resume: boolean
}

/**
 * The chapter the primary action opens: the last-read chapter while it is
 * still published, otherwise chapter 1. Null when nothing is published.
 */
export function readingTarget (chapters: readonly ReaderChapter[], lastRead: LastRead | null): ReadingTarget | null {
  if (!chapters.length) {
    return null
  }

  const resumed = lastRead && chapters.find((chapter) => chapter.chapterId === lastRead.chapterId)
  return resumed ? { chapter: resumed, resume: true } : { chapter: chapters[0], resume: false }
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
