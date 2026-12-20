import { describe, expect, it } from 'vitest'

import type { ManuscriptChapter, Novel } from '@/api/novels'
import {
  addTags,
  autosaveLabel,
  autosaveReducer,
  canAutosave,
  canManageManuscripts,
  chapterNeighbours,
  chaptersAfterReorder,
  chapterState,
  chapterStateLabel,
  chapterStatusLabel,
  clearLocalDraft,
  countWords,
  createNovelPayload,
  DraftStorage,
  emptyNovelForm,
  hasUnsavedWork,
  initialAutosave,
  isPermutation,
  isSaveShortcut,
  localDraftKey,
  moveItem,
  novelFormField,
  novelFormFrom,
  novelStatusLabel,
  publishActionLabel,
  readLocalDraft,
  renumberChapters,
  retryDelay,
  saveLocalDraft,
  shouldOfferLocalDraft,
  updateNovelPayload,
  validateNovelForm
} from './manuscripts'
import { isMessage, translate } from '@/i18n/message'

/** Messages as the user sees them, in the current language. */
function shown (value: unknown): unknown {
  if (isMessage(value)) return translate(value)
  if (value && typeof value === 'object') {
    const result: Record<string, unknown> = {}
    Object.entries(value).forEach(([key, item]) => { result[key] = isMessage(item) ? translate(item) : item })
    return result
  }
  return value
}

function chapter (id: string, order: number, extra: Partial<ManuscriptChapter> = {}): ManuscriptChapter {
  return {
    novelId: 'n1',
    chapterId: id,
    title: `Chapter ${id}`,
    displayOrder: order,
    status: 'draft',
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
    publishedAt: null,
    lastPublishedAt: null,
    wordCount: 0,
    hasUnpublishedChanges: false,
    publishedVersion: null,
    latestVersion: 0,
    ...extra
  }
}

class MemoryStorage implements DraftStorage {
  values = new Map<string, string>()
  getItem (key: string) { return this.values.get(key) ?? null }
  setItem (key: string, value: string) { this.values.set(key, value) }
  removeItem (key: string) { this.values.delete(key) }
}

describe('writer access', () => {
  it('requires ROLE_EDITOR and nothing else', () => {
    expect(canManageManuscripts(['ROLE_USER'])).toBe(false)
    expect(canManageManuscripts(['ROLE_EDITOR'])).toBe(true)
    expect(canManageManuscripts(['ROLE_ADMIN'])).toBe(false)
    expect(canManageManuscripts(['ROLE_USER', 'ROLE_EDITOR', 'ROLE_ADMIN'])).toBe(true)
  })
})

describe('status labels', () => {
  it('labels novels by whether readers can see them', () => {
    expect(novelStatusLabel({ status: 'published' } as Novel)).toBe('Published')
    expect(novelStatusLabel({ status: 'PUBLISHED' } as Novel)).toBe('Published')
    expect(novelStatusLabel({ status: 'draft' } as Novel)).toBe('Draft')
  })

  it('distinguishes published chapters with pending changes', () => {
    expect(chapterState(chapter('a', 1))).toBe('draft')
    expect(chapterState(chapter('a', 1, { status: 'published' }))).toBe('published')
    expect(chapterState(chapter('a', 1, { status: 'published', hasUnpublishedChanges: true }))).toBe('changes')
    expect(chapterStateLabel('changes')).toBe('Changes not published')
    expect(chapterStatusLabel('draft')).toBe('Draft')
  })

  it('offers the publish action that applies', () => {
    expect(publishActionLabel(chapter('a', 1))).toBe('Publish')
    expect(publishActionLabel(chapter('a', 1, { status: 'published', hasUnpublishedChanges: true }))).toBe('Publish changes')
    expect(publishActionLabel(chapter('a', 1, { status: 'published' }))).toBeNull()
  })
})

describe('countWords', () => {
  it('counts whitespace-separated words', () => {
    expect(countWords('')).toBe(0)
    expect(countWords(null)).toBe(0)
    expect(countWords('  The lantern\nwent   out. ')).toBe(4)
  })

  it('counts each CJK character as a word, like the novels service', () => {
    expect(countWords('灯台 light')).toBe(3)
    expect(countWords('안녕하세요')).toBe(5)
    expect(countWords('\u{20000}\u{2A6D6}')).toBe(2)
  })

  it('counts Sinhala words by whitespace', () => {
    expect(countWords('සිත්තර කතාව')).toBe(2)
  })
})

describe('chapter order', () => {
  it('moves an item and leaves out-of-range moves unchanged', () => {
    expect(moveItem(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a'])
    expect(moveItem(['a', 'b', 'c'], 2, 1)).toEqual(['a', 'c', 'b'])
    expect(moveItem(['a', 'b', 'c'], 0, -1)).toEqual(['a', 'b', 'c'])
    expect(moveItem(['a', 'b', 'c'], 2, 3)).toEqual(['a', 'b', 'c'])
  })

  it('renumbers display orders from 1', () => {
    const list = renumberChapters([chapter('b', 2), chapter('a', 1)])
    expect(list.map((item) => [item.chapterId, item.displayOrder])).toEqual([['b', 1], ['a', 2]])
  })

  it('keeps the chapters after a reorder whose reply has no full list', () => {
    const sent = renumberChapters([chapter('b', 2), chapter('a', 1)])
    for (const reply of [undefined, null, {}, { items: null }, { items: [] }, { items: [chapter('b', 1)] }]) {
      expect(chaptersAfterReorder(reply, sent).map((item) => item.chapterId)).toEqual(['b', 'a'])
    }
  })

  it('takes the order from a reorder reply that lists every chapter', () => {
    const sent = renumberChapters([chapter('b', 2), chapter('a', 1)])
    const reply = { items: [chapter('a', 2), chapter('b', 1)] }
    expect(chaptersAfterReorder(reply, sent).map((item) => item.chapterId)).toEqual(['b', 'a'])
  })

  it('accepts only an exact permutation of chapter ids', () => {
    expect(isPermutation(['b', 'a'], ['a', 'b'])).toBe(true)
    expect(isPermutation(['a'], ['a', 'b'])).toBe(false)
    expect(isPermutation(['a', 'a'], ['a', 'b'])).toBe(false)
    expect(isPermutation(['a', 'c'], ['a', 'b'])).toBe(false)
  })

  it('finds the previous and next chapters by display order', () => {
    const list = [chapter('c', 3), chapter('a', 1), chapter('b', 2)]
    const middle = chapterNeighbours(list, 'b')
    expect(middle.previous?.chapterId).toBe('a')
    expect(middle.next?.chapterId).toBe('c')
    expect(middle.number).toBe(2)
    expect(chapterNeighbours(list, 'a').previous).toBeNull()
    expect(chapterNeighbours(list, 'zzz')).toEqual({ previous: null, next: null, number: 0 })
  })
})

describe('novel form', () => {
  it('requires a title and checks service limits', () => {
    const form = { ...emptyNovelForm(), coverUrl: 'javascript:alert(1)', genres: ['a', 'b', 'c', 'd'], tags: ['x'.repeat(31)] }
    const errors = shown(validateNovelForm(form))
    expect(errors.title).toBe('Enter a title.')
    expect(errors.coverUrl).toMatch(/http/)
    expect(errors.genres).toBe('Choose up to 3 genres.')
    expect(errors.tags).toMatch(/30 characters/)
    expect(shown(validateNovelForm({ ...emptyNovelForm(), title: 'Fine', synopsis: 'x'.repeat(5001) })).synopsis).toBe('Use at most 5,000 characters.')
    expect(shown(validateNovelForm({ ...emptyNovelForm(), title: 'Fine', tags: Array.from({ length: 11 }, (_, i) => `t${i}`) })).tags).toBe('Use up to 10 tags.')
    expect(shown(validateNovelForm({ ...emptyNovelForm(), title: 'Fine', coverUrl: 'https://img.test/a.png' }))).toEqual({})
  })

  it('adds comma-separated tags without blanks or duplicates', () => {
    expect(addTags(['Magic'], ' magic, found   family ,, dragons')).toEqual(['Magic', 'found family', 'dragons'])
  })

  it('builds the create body without empty optional fields', () => {
    expect(createNovelPayload({ ...emptyNovelForm(), title: '  Vell  ', tags: ['sea'] })).toEqual({
      title: 'Vell',
      genres: [],
      tags: ['sea'],
      completionStatus: 'ongoing'
    })
    expect(createNovelPayload({ ...emptyNovelForm(), title: 'Vell', synopsis: ' S ', coverUrl: 'https://c.test/a.png', isbn: '978' }))
      .toMatchObject({ synopsis: 'S', coverUrl: 'https://c.test/a.png', isbn: '978' })
  })

  it('sends only changed fields on update, with null to clear', () => {
    const original = novelFormFrom({
      id: 'n1',
      title: 'Vell',
      status: 'draft',
      synopsis: 'Old',
      coverUrl: 'https://c.test/a.png',
      genres: ['fantasy'],
      tags: ['sea'],
      completionStatus: 'ongoing',
      isbn: '978'
    })
    expect(updateNovelPayload(original, original)).toEqual({})
    expect(updateNovelPayload({ ...original, synopsis: '', coverUrl: ' ', isbn: '', genres: ['fantasy', 'horror'], completionStatus: 'hiatus' }, original)).toEqual({
      synopsis: null,
      coverUrl: null,
      isbn: null,
      genres: ['fantasy', 'horror'],
      completionStatus: 'hiatus'
    })
  })

  it('maps service fields to form fields', () => {
    expect(novelFormField('coverUrl')).toBe('coverUrl')
    expect(novelFormField('status')).toBeNull()
  })
})

describe('autosave state', () => {
  const at = '2026-12-20T10:42:00Z'
  const clock = () => '10:42'

  it('goes from unsaved to saving to saved', () => {
    let state = autosaveReducer(initialAutosave(), { type: 'edit' })
    expect(autosaveLabel(state, clock)).toBe('Unsaved changes')
    expect(canAutosave(state)).toBe(true)
    state = autosaveReducer(state, { type: 'start' })
    expect(autosaveLabel(state, clock)).toBe('Saving…')
    expect(hasUnsavedWork(state)).toBe(true)
    expect(canAutosave(state)).toBe(false)
    state = autosaveReducer(state, { type: 'saved', at })
    expect(autosaveLabel(state, clock)).toBe('Saved 10:42')
    expect(hasUnsavedWork(state)).toBe(false)
  })

  it('stays unsaved when the writer types during a save', () => {
    let state = autosaveReducer(initialAutosave(), { type: 'start' })
    state = autosaveReducer(state, { type: 'edit' })
    state = autosaveReducer(state, { type: 'saved', at })
    expect(state.dirty).toBe(true)
    expect(autosaveLabel(state, clock)).toBe('Unsaved changes')
  })

  it('retries while offline with growing delays', () => {
    let state = autosaveReducer(initialAutosave(), { type: 'start' })
    state = autosaveReducer(state, { type: 'offline' })
    state = autosaveReducer(autosaveReducer(state, { type: 'start' }), { type: 'offline' })
    expect(state.attempts).toBe(2)
    expect(autosaveLabel(state)).toBe('Offline – retrying')
    expect(hasUnsavedWork(state)).toBe(true)
    expect(canAutosave(state)).toBe(true)
    expect([retryDelay(1), retryDelay(2), retryDelay(3), retryDelay(10)]).toEqual([2000, 4000, 8000, 30000])
    expect(autosaveReducer(state, { type: 'saved', at }).attempts).toBe(0)
  })

  it('stops autosaving on a conflict until the writer decides', () => {
    let state = autosaveReducer(autosaveReducer(initialAutosave(), { type: 'start' }), { type: 'conflict' })
    expect(autosaveLabel(state)).toBe('Conflict')
    expect(canAutosave(state)).toBe(false)
    state = autosaveReducer(state, { type: 'reset', at })
    expect(state).toEqual(initialAutosave(at))
  })

  it('reports validation failures as not saved', () => {
    const state = autosaveReducer(initialAutosave(), { type: 'error', message: 'Too long' })
    expect(autosaveLabel(state)).toBe('Not saved')
    expect(state.message).toBe('Too long')
    expect(hasUnsavedWork(state)).toBe(true)
  })
})

describe('local draft copies', () => {
  it('stores copies per user and chapter, and clears them', () => {
    const storage = new MemoryStorage()
    const key = localDraftKey('dora', 'n1', 'c1')
    expect(key).not.toBe(localDraftKey('eli', 'n1', 'c1'))
    saveLocalDraft(storage, key, { title: 'T', body: 'B', baseUpdatedAt: 'u1', storedAt: 's' })
    expect(readLocalDraft(storage, key)).toEqual({ title: 'T', body: 'B', baseUpdatedAt: 'u1', storedAt: 's' })
    clearLocalDraft(storage, key)
    expect(readLocalDraft(storage, key)).toBeNull()
  })

  it('ignores broken copies and missing storage', () => {
    const storage = new MemoryStorage()
    storage.setItem('k', '{not json')
    expect(readLocalDraft(storage, 'k')).toBeNull()
    storage.setItem('k', JSON.stringify({ body: 1 }))
    expect(readLocalDraft(storage, 'k')).toBeNull()
    expect(readLocalDraft(null, 'k')).toBeNull()
  })

  it('offers a copy only when it differs from the server draft', () => {
    const local = { title: 'T', body: 'B', baseUpdatedAt: null, storedAt: '' }
    expect(shouldOfferLocalDraft(local, { title: 'T', body: 'B' })).toBe(false)
    expect(shouldOfferLocalDraft(local, { title: 'T', body: 'Other' })).toBe(true)
    expect(shouldOfferLocalDraft(local, { title: 'Renamed', body: 'B' })).toBe(true)
    expect(shouldOfferLocalDraft(null, { title: 'T', body: 'B' })).toBe(false)
  })
})

describe('save shortcut', () => {
  it('accepts Ctrl+S and Cmd+S only', () => {
    const base = { key: 's', ctrlKey: false, metaKey: false, altKey: false, shiftKey: false }
    expect(isSaveShortcut({ ...base, ctrlKey: true })).toBe(true)
    expect(isSaveShortcut({ ...base, metaKey: true, key: 'S' })).toBe(true)
    expect(isSaveShortcut(base)).toBe(false)
    expect(isSaveShortcut({ ...base, ctrlKey: true, shiftKey: true })).toBe(false)
  })
})
