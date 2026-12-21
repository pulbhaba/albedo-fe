import type {
  CompletionStatus,
  CreateNovelInput,
  ManuscriptChapter,
  Novel,
  UpdateNovelInput
} from '@/api/novels'

import { intlLocale, t } from '../i18n'
import { Message, msg, Text } from '../i18n/message'
import { hasAllRoles, WRITER_ROLES } from '../router/access'
import { parseServiceTime } from './serviceTime'

/** Writing needs `ROLE_EDITOR`; administration does not include writing. */
export function canManageManuscripts (roles: readonly string[]): boolean {
  return hasAllRoles(roles, WRITER_ROLES)
}

/* Status labels */

export function isPublishedNovel (novel: Pick<Novel, 'status'>): boolean {
  return String(novel.status || '').toLowerCase() === 'published'
}

/** Readers see a novel once one of its chapters is published. */
export function novelStatusLabel (novel: Pick<Novel, 'status'>): string {
  return isPublishedNovel(novel) ? t('chapterState.published') : t('chapterState.draft')
}

/** What readers see of a chapter, from the author's point of view. */
export type ChapterState = 'draft' | 'published' | 'changes'

export function chapterState (chapter: Pick<ManuscriptChapter, 'status' | 'hasUnpublishedChanges'>): ChapterState {
  if (chapter.status !== 'published') {
    return 'draft'
  }

  return chapter.hasUnpublishedChanges ? 'changes' : 'published'
}

export function chapterStateLabel (state: ChapterState): string {
  return t(`chapterState.${state}`)
}

/** Kept for callers that only know the stored status. */
export function chapterStatusLabel (status: ManuscriptChapter['status']): string {
  return status === 'published' ? t('chapterState.published') : t('chapterState.draft')
}

/** The publish action that applies, or `null` when nothing is pending. */
export function publishActionLabel (chapter: Pick<ManuscriptChapter, 'status' | 'hasUnpublishedChanges'>): string | null {
  const state = chapterState(chapter)

  if (state === 'draft') {
    return t('chapterActions.publish')
  }

  return state === 'changes' ? t('chapterActions.publishChanges') : null
}

/* Words */

// Each Han, Hiragana, Katakana, or Hangul character is one word, as in the
// novels service; other scripts count whitespace-separated words.
// Supplementary-plane CJK (U+20000–U+3134F) is matched as surrogate pairs.
const CHARACTER_WORD = /[\u1100-\u11ff\u3040-\u309f\u30a0-\u30ff\u3130-\u318f\u31f0-\u31ff\u3400-\u4dbf\u4e00-\u9fff\ua960-\ua97f\uac00-\ud7af\ud7b0-\ud7ff\uf900-\ufaff\uff66-\uff9f\uffa0-\uffdc]|[\ud840-\ud883][\udc00-\udfff]|\ud884[\udc00-\udf4f]/g

export function countWords (text: string | null | undefined): number {
  if (!text) {
    return 0
  }

  const characters = (text.match(CHARACTER_WORD) || []).length
  const words = text.replace(CHARACTER_WORD, ' ').split(/\s+/).filter(Boolean).length
  return characters + words
}

/* Chapter order */

export function sortByDisplayOrder<T extends Pick<ManuscriptChapter, 'displayOrder'>> (chapters: readonly T[]): T[] {
  return [...chapters].sort((a, b) => a.displayOrder - b.displayOrder)
}

/** Moves one item; out-of-range positions return an unchanged copy. */
export function moveItem<T> (items: readonly T[], from: number, to: number): T[] {
  const copy = [...items]

  if (from === to || from < 0 || to < 0 || from >= copy.length || to >= copy.length) {
    return copy
  }

  const [item] = copy.splice(from, 1)
  copy.splice(to, 0, item)
  return copy
}

/** Display orders contiguous from 1 in list order, as the service stores them. */
export function renumberChapters<T extends Pick<ManuscriptChapter, 'displayOrder'>> (chapters: readonly T[]): T[] {
  return chapters.map((chapter, index) => ({ ...chapter, displayOrder: index + 1 }))
}

/**
 * The chapter list after a reorder was saved: the service's list when it
 * returned every chapter, otherwise the order that was sent. A reply without
 * a full list never empties the dashboard.
 */
export function chaptersAfterReorder<T extends Pick<ManuscriptChapter, 'chapterId' | 'displayOrder'>> (
  reply: { items?: unknown } | null | undefined,
  sent: readonly T[]
): T[] {
  const items = reply?.items

  if (Array.isArray(items) && items.length === sent.length) {
    return sortByDisplayOrder(items as T[])
  }

  return [...sent]
}

/** True when `ids` lists every id in `reference` exactly once. */
export function isPermutation (ids: readonly string[], reference: readonly string[]): boolean {
  if (ids.length !== reference.length || new Set(ids).size !== ids.length) {
    return false
  }

  const known = new Set(reference)
  return ids.every((id) => known.has(id))
}

export interface ChapterNeighbours<T> {
  previous: T | null
  next: T | null
  /** 1-based position, or 0 when the chapter is not in the list. */
  number: number
}

export function chapterNeighbours<T extends Pick<ManuscriptChapter, 'chapterId' | 'displayOrder'>> (
  chapters: readonly T[],
  chapterId: string
): ChapterNeighbours<T> {
  const ordered = sortByDisplayOrder(chapters)
  const index = ordered.findIndex((chapter) => chapter.chapterId === chapterId)

  if (index < 0) {
    return { previous: null, next: null, number: 0 }
  }

  return {
    previous: ordered[index - 1] || null,
    next: ordered[index + 1] || null,
    number: index + 1
  }
}

/* Novel metadata */

export const MAX_TITLE_LENGTH = 255
export const MAX_SYNOPSIS_LENGTH = 5000
export const MAX_COVER_URL_LENGTH = 500
export const MAX_ISBN_LENGTH = 32
export const MAX_GENRES = 3
export const MAX_TAGS = 10
export const MAX_TAG_LENGTH = 30

export const COMPLETION_STATUSES: readonly CompletionStatus[] = ['ongoing', 'completed', 'hiatus']

/** The editable fields of the novel form, as strings and lists. */
export interface NovelForm {
  title: string
  synopsis: string
  coverUrl: string
  genres: string[]
  tags: string[]
  completionStatus: CompletionStatus
  isbn: string
}

export type NovelFormField = keyof NovelForm
export type NovelFormErrors = Partial<Record<NovelFormField, Message>>

export function emptyNovelForm (): NovelForm {
  return { title: '', synopsis: '', coverUrl: '', genres: [], tags: [], completionStatus: 'ongoing', isbn: '' }
}

export function novelFormFrom (novel: Novel): NovelForm {
  return {
    title: novel.title || '',
    synopsis: novel.synopsis || '',
    coverUrl: novel.coverUrl || '',
    genres: [...(novel.genres || [])],
    tags: [...(novel.tags || [])],
    completionStatus: COMPLETION_STATUSES.includes(novel.completionStatus as CompletionStatus)
      ? novel.completionStatus as CompletionStatus
      : 'ongoing',
    isbn: novel.isbn || ''
  }
}

/** Collapses whitespace in a tag; "" when nothing is left. */
export function normalizeTag (value: string): string {
  return value.replace(/\s+/g, ' ').trim()
}

/**
 * Adds tags typed as one string (comma-separated) to `tags`, skipping blanks
 * and case-insensitive duplicates.
 */
export function addTags (tags: readonly string[], input: string): string[] {
  const result = [...tags]

  for (const part of input.split(',')) {
    const tag = normalizeTag(part)

    if (tag && !result.some((existing) => existing.toLowerCase() === tag.toLowerCase())) {
      result.push(tag)
    }
  }

  return result
}

function isHttpUrl (value: string): boolean {
  try {
    const url = new URL(value)
    return url.protocol === 'http:' || url.protocol === 'https:'
  } catch {
    return false
  }
}

/** Checks the rules the novels service enforces, so most errors show before saving. */
export function validateNovelForm (form: NovelForm): NovelFormErrors {
  const errors: NovelFormErrors = {}
  const title = form.title.trim()
  const coverUrl = form.coverUrl.trim()

  if (!title) {
    errors.title = msg('novelForm.errors.titleRequired')
  } else if (title.length > MAX_TITLE_LENGTH) {
    errors.title = msg('validation.maxLength', { max: MAX_TITLE_LENGTH })
  }

  if (form.synopsis.trim().length > MAX_SYNOPSIS_LENGTH) {
    errors.synopsis = msg('validation.maxLength', { max: MAX_SYNOPSIS_LENGTH })
  }

  if (coverUrl && !isHttpUrl(coverUrl)) {
    errors.coverUrl = msg('novelForm.errors.coverUrlInvalid')
  } else if (coverUrl.length > MAX_COVER_URL_LENGTH) {
    errors.coverUrl = msg('validation.maxLength', { max: MAX_COVER_URL_LENGTH })
  }

  if (form.genres.length > MAX_GENRES) {
    errors.genres = msg('validation.tooManyGenres', { max: MAX_GENRES })
  }

  if (form.tags.length > MAX_TAGS) {
    errors.tags = msg('validation.tooManyTags', { max: MAX_TAGS })
  } else if (form.tags.some((tag) => tag.length > MAX_TAG_LENGTH)) {
    errors.tags = msg('novelForm.errors.tagTooLong', { max: MAX_TAG_LENGTH })
  }

  if (form.isbn.trim().length > MAX_ISBN_LENGTH) {
    errors.isbn = msg('validation.maxLength', { max: MAX_ISBN_LENGTH })
  }

  return errors
}

/** The `POST /manuscripts` body; empty optional values are left out. */
export function createNovelPayload (form: NovelForm): CreateNovelInput {
  const payload: CreateNovelInput = {
    title: form.title.trim(),
    genres: [...form.genres],
    tags: form.tags.map(normalizeTag).filter(Boolean),
    completionStatus: form.completionStatus
  }
  const synopsis = form.synopsis.trim()
  const coverUrl = form.coverUrl.trim()
  const isbn = form.isbn.trim()

  if (synopsis) payload.synopsis = synopsis
  if (coverUrl) payload.coverUrl = coverUrl
  if (isbn) payload.isbn = isbn

  return payload
}

function sameList (a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((value, index) => value === b[index])
}

/**
 * The `PATCH /manuscripts/{id}` body: only changed fields. Clearing synopsis,
 * cover, or ISBN sends `null`. Empty when nothing changed.
 */
export function updateNovelPayload (form: NovelForm, original: NovelForm): UpdateNovelInput {
  const payload: UpdateNovelInput = {}
  const trimmed = (value: string) => value.trim()
  const tags = form.tags.map(normalizeTag).filter(Boolean)

  if (trimmed(form.title) !== trimmed(original.title)) payload.title = trimmed(form.title)
  if (trimmed(form.synopsis) !== trimmed(original.synopsis)) payload.synopsis = trimmed(form.synopsis) || null
  if (trimmed(form.coverUrl) !== trimmed(original.coverUrl)) payload.coverUrl = trimmed(form.coverUrl) || null
  if (trimmed(form.isbn) !== trimmed(original.isbn)) payload.isbn = trimmed(form.isbn) || null
  if (!sameList(form.genres, original.genres)) payload.genres = [...form.genres]
  if (!sameList(tags, original.tags)) payload.tags = tags
  if (form.completionStatus !== original.completionStatus) payload.completionStatus = form.completionStatus

  return payload
}

const NOVEL_FORM_FIELDS: readonly NovelFormField[] = ['title', 'synopsis', 'coverUrl', 'genres', 'tags', 'completionStatus', 'isbn']

/** The form field a service validation error belongs to, if any. */
export function novelFormField (field: string): NovelFormField | null {
  return NOVEL_FORM_FIELDS.includes(field as NovelFormField) ? field as NovelFormField : null
}

/* Autosave */

export type AutosaveStatus = 'idle' | 'saving' | 'saved' | 'offline' | 'conflict' | 'error'

export interface AutosaveState {
  status: AutosaveStatus
  /** Text changed since the last save started. */
  dirty: boolean
  /** When the last save succeeded (ISO string). */
  savedAt: string | null
  /** Failed attempts in a row while offline. */
  attempts: number
  /** Error text for `error`. */
  message: Text
}

export type AutosaveEvent =
  | { type: 'edit' }
  | { type: 'start' }
  | { type: 'saved', at: string }
  | { type: 'offline' }
  | { type: 'conflict' }
  | { type: 'error', message: Text }
  /** The draft was replaced by the server version. */
  | { type: 'reset', at?: string | null }

export function initialAutosave (savedAt: string | null = null): AutosaveState {
  return { status: 'idle', dirty: false, savedAt, attempts: 0, message: '' }
}

export function autosaveReducer (state: AutosaveState, event: AutosaveEvent): AutosaveState {
  switch (event.type) {
  case 'edit':
    return { ...state, dirty: true }
  case 'start':
    // The text being sent is the latest; edits made while saving set dirty again.
    return { ...state, status: 'saving', dirty: false, message: '' }
  case 'saved':
    return { ...state, status: 'saved', savedAt: event.at, attempts: 0, message: '' }
  case 'offline':
    // The text that failed is still unsaved.
    return { ...state, status: 'offline', dirty: true, attempts: state.attempts + 1 }
  case 'conflict':
    return { ...state, status: 'conflict', dirty: true, attempts: 0 }
  case 'error':
    return { ...state, status: 'error', dirty: true, attempts: 0, message: event.message }
  case 'reset':
    return initialAutosave(event.at ?? state.savedAt)
  default:
    return state
  }
}

/** Autosave runs only when nothing needs the writer's decision. */
export function canAutosave (state: AutosaveState): boolean {
  return state.dirty && state.status !== 'saving' && state.status !== 'conflict'
}

/** Leaving now would lose text that is not on the server. */
export function hasUnsavedWork (state: AutosaveState): boolean {
  return state.dirty || state.status === 'saving'
}

/** Wait before the next offline retry: 2 s doubling up to 30 s. */
export function retryDelay (attempts: number): number {
  return Math.min(30000, 2000 * 2 ** Math.max(0, attempts - 1))
}

export function formatClock (value: string, locale = intlLocale()): string {
  const date = parseServiceTime(value)
  return date
    ? date.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })
    : ''
}

/** Short status line for the editor. */
export function autosaveLabel (state: AutosaveState, clock: (value: string) => string = formatClock): string {
  switch (state.status) {
  case 'saving':
    return t('autosave.saving')
  case 'offline':
    return t('autosave.offline')
  case 'conflict':
    return t('autosave.conflict')
  case 'error':
    return t('autosave.error')
  default:
    if (state.dirty) {
      return t('autosave.unsaved')
    }

    return state.savedAt && state.status === 'saved' ? t('autosave.savedAt', { time: clock(state.savedAt) }) : t('autosave.allSaved')
  }
}

/* Local copies of unsaved text */

/** The part of `Storage` used here, so tests can pass a fake. */
export interface DraftStorage {
  getItem: (key: string) => string | null
  setItem: (key: string, value: string) => void
  removeItem: (key: string) => void
}

export interface LocalDraft {
  title: string
  body: string
  /** `updatedAt` of the server draft this text was based on. */
  baseUpdatedAt: string | null
  /** When the copy was written (ISO string). */
  storedAt: string
}

export function localDraftKey (username: string, novelId: string | number, chapterId: string): string {
  return `albedo.writer.draft.${username}.${novelId}.${chapterId}`
}

export function browserDraftStorage (): DraftStorage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null
  } catch {
    return null
  }
}

export function saveLocalDraft (storage: DraftStorage | null, key: string, draft: LocalDraft): void {
  try {
    storage?.setItem(key, JSON.stringify(draft))
  } catch {
    // Storage may be full or disabled; the editor keeps the text in memory.
  }
}

export function readLocalDraft (storage: DraftStorage | null, key: string): LocalDraft | null {
  try {
    const raw = storage?.getItem(key)
    const value = raw ? JSON.parse(raw) : null

    if (!value || typeof value.body !== 'string' || typeof value.title !== 'string') {
      return null
    }

    return {
      title: value.title,
      body: value.body,
      baseUpdatedAt: typeof value.baseUpdatedAt === 'string' ? value.baseUpdatedAt : null,
      storedAt: typeof value.storedAt === 'string' ? value.storedAt : ''
    }
  } catch {
    return null
  }
}

export function clearLocalDraft (storage: DraftStorage | null, key: string): void {
  try {
    storage?.removeItem(key)
  } catch {
    // Nothing to clear.
  }
}

/** A stored copy worth offering: it differs from what the server has. */
export function shouldOfferLocalDraft (local: LocalDraft | null, server: { title: string, body: string }): boolean {
  return Boolean(local) && (local!.body !== server.body || (local!.title.trim() !== '' && local!.title !== server.title))
}

/* Keyboard */

/** Ctrl+S or Cmd+S. */
export function isSaveShortcut (event: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey'>): boolean {
  return (event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === 's'
}
