import { describe, expect, it } from 'vitest'

import type { Chapter } from '@/api/novels'
import {
  chapterPosition,
  DEFAULT_READER_SETTINGS,
  getLastRead,
  isTypingTarget,
  KeyValueStorage,
  lastReadKey,
  loadReaderSettings,
  numberChapters,
  READER_SETTINGS_KEY,
  readerShortcut,
  readingTarget,
  sanitizeReaderSettings,
  saveReaderSettings,
  setLastRead,
  splitParagraphs,
  stepFontSize
} from './reader'

function memoryStorage (initial: Record<string, string> = {}): KeyValueStorage & { data: Record<string, string> } {
  const data = { ...initial }
  return {
    data,
    getItem: (key) => (key in data ? data[key] : null),
    setItem: (key, value) => { data[key] = value }
  }
}

function chapter (chapterId: string, displayOrder: number, status: Chapter['status'] = 'published'): Chapter {
  return { novelId: 'n1', chapterId, title: `Title ${chapterId}`, displayOrder, status }
}

describe('chapter numbering and navigation', () => {
  const chapters = numberChapters([chapter('c', 7), chapter('a', 2), chapter('draft', 3, 'draft'), chapter('b', 5)])

  it('numbers published chapters from 1 in display order, skipping gaps and drafts', () => {
    expect(chapters.map((item) => [item.chapterId, item.number])).toEqual([['a', 1], ['b', 2], ['c', 3]])
  })

  it('finds the previous and next chapters', () => {
    const middle = chapterPosition(chapters, 'b')

    expect(middle?.previous?.chapterId).toBe('a')
    expect(middle?.next?.chapterId).toBe('c')
    expect(middle?.isLatest).toBe(false)
  })

  it('marks the first and latest chapters', () => {
    expect(chapterPosition(chapters, 'a')?.previous).toBeNull()
    const latest = chapterPosition(chapters, 'c')
    expect(latest?.next).toBeNull()
    expect(latest?.isLatest).toBe(true)
  })

  it('returns null for a chapter that is not published', () => {
    expect(chapterPosition(chapters, 'draft')).toBeNull()
  })
})

describe('paragraph splitting', () => {
  it('splits on blank lines and keeps single line breaks inside a paragraph', () => {
    expect(splitParagraphs('One.\nStill one.\n\n  \nTwo.\r\n\r\nThree.\n')).toEqual([
      'One.\nStill one.',
      'Two.',
      'Three.'
    ])
  })

  it('returns no paragraphs for an empty body', () => {
    expect(splitParagraphs('')).toEqual([])
    expect(splitParagraphs('\n\n  \n')).toEqual([])
    expect(splitParagraphs(undefined)).toEqual([])
  })

  it('keeps markup as text', () => {
    expect(splitParagraphs('<script>alert(1)</script>')).toEqual(['<script>alert(1)</script>'])
  })
})

describe('reader settings', () => {
  it('uses defaults when nothing is stored or the value is corrupt', () => {
    expect(loadReaderSettings(memoryStorage())).toEqual(DEFAULT_READER_SETTINGS)
    expect(loadReaderSettings(memoryStorage({ [READER_SETTINGS_KEY]: '{not json' }))).toEqual(DEFAULT_READER_SETTINGS)
  })

  it('round-trips saved settings', () => {
    const storage = memoryStorage()
    const settings = { fontSize: 24, fontFamily: 'sans', lineSpacing: 'relaxed', width: 'narrow', theme: 'sepia' } as const

    saveReaderSettings(settings, storage)

    expect(loadReaderSettings(storage)).toEqual(settings)
  })

  it('replaces invalid fields with defaults', () => {
    expect(sanitizeReaderSettings({ fontSize: 99, theme: 'neon', width: 'wide', fontFamily: 'toString' })).toEqual({
      ...DEFAULT_READER_SETTINGS,
      width: 'wide'
    })
  })

  it('steps font size within the scale', () => {
    expect(stepFontSize(20, 1)).toBe(22)
    expect(stepFontSize(16, -1)).toBe(16)
    expect(stepFontSize(26, 1)).toBe(26)
  })

  it('survives storage that throws', () => {
    const broken: KeyValueStorage = {
      getItem: () => { throw new Error('denied') },
      setItem: () => { throw new Error('full') }
    }

    expect(loadReaderSettings(broken)).toEqual(DEFAULT_READER_SETTINGS)
    expect(() => saveReaderSettings(DEFAULT_READER_SETTINGS, broken)).not.toThrow()
  })
})

describe('last-read chapter', () => {
  const chapters = numberChapters([chapter('a', 1), chapter('b', 2)])

  it('stores the last-read chapter per user and novel', () => {
    const storage = memoryStorage()

    setLastRead('reader one', 'n/1', chapters[1], storage, new Date('2026-12-20T10:00:00Z'))

    expect(Object.keys(storage.data)).toEqual([lastReadKey('reader one', 'n/1')])
    expect(lastReadKey('reader one', 'n/1')).toBe('albedo.reader.lastRead:reader%20one:n%2F1')
    expect(getLastRead('reader one', 'n/1', storage)).toEqual({
      chapterId: 'b',
      chapterNumber: 2,
      chapterTitle: 'Title b',
      readAt: '2026-12-20T10:00:00.000Z'
    })
    expect(getLastRead('someone else', 'n/1', storage)).toBeNull()
    expect(getLastRead(null, 'n/1', storage)).toBeNull()
  })

  it('starts at chapter 1 without progress, and resumes a published last-read chapter', () => {
    expect(readingTarget(chapters, null)).toEqual({ chapter: chapters[0], resume: false })
    expect(readingTarget(chapters, { chapterId: 'b', readAt: '' })).toEqual({ chapter: chapters[1], resume: true })
  })

  it('starts over when the last-read chapter is no longer published', () => {
    expect(readingTarget(chapters, { chapterId: 'gone', readAt: '' })).toEqual({ chapter: chapters[0], resume: false })
  })

  it('has no target when nothing is published', () => {
    expect(readingTarget([], null)).toBeNull()
  })
})

describe('keyboard shortcuts', () => {
  const key = (keyName: string, target: unknown = { tagName: 'BODY' }, extra = {}) => ({
    key: keyName,
    target: target as EventTarget,
    altKey: false,
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
    defaultPrevented: false,
    ...extra
  })

  it('maps the arrow keys to previous and next', () => {
    expect(readerShortcut(key('ArrowLeft'))).toBe('previous')
    expect(readerShortcut(key('ArrowRight'))).toBe('next')
    expect(readerShortcut(key('a'))).toBeNull()
  })

  it('ignores keys typed into fields or pressed with modifiers', () => {
    expect(readerShortcut(key('ArrowLeft', { tagName: 'INPUT' }))).toBeNull()
    expect(readerShortcut(key('ArrowLeft', { tagName: 'DIV', isContentEditable: true }))).toBeNull()
    expect(readerShortcut(key('ArrowRight', { tagName: 'BODY' }, { altKey: true }))).toBeNull()
    expect(isTypingTarget({ tagName: 'SELECT' } as unknown as EventTarget)).toBe(true)
    expect(isTypingTarget(null)).toBe(false)
  })
})
