import { describe, expect, it, vi } from 'vitest'

import type { PublishedChapter, ReadingProgress } from '@/api/novels'
import {
  chapterNavigation,
  DEFAULT_READER_SETTINGS,
  getLegacyLastRead,
  isTypingTarget,
  KeyValueStorage,
  legacyLastReadKey,
  legacyMigrations,
  libraryReading,
  loadReaderSettings,
  migrateLegacyLastRead,
  openingPlan,
  ProgressSaver,
  READER_FONTS,
  READER_SETTINGS_KEY,
  readerShortcut,
  readingTarget,
  sanitizeReaderSettings,
  saveReaderSettings,
  scrollFraction,
  scrollTopFor,
  splitParagraphs,
  stepFontSize,
  waitForFonts
} from './reader'

function memoryStorage (initial: Record<string, string> = {}): KeyValueStorage & { data: Record<string, string> } {
  const data = { ...initial }
  return {
    data,
    getItem: (key) => (key in data ? data[key] : null),
    setItem: (key, value) => { data[key] = value },
    removeItem: (key) => { delete data[key] }
  }
}

function chapter (chapterId: string, number: number): PublishedChapter {
  return {
    novelId: 'n1',
    chapterId,
    title: `Title ${chapterId}`,
    displayOrder: number * 10,
    status: 'published',
    number,
    publishedAt: '2026-12-01T00:00:00Z',
    lastPublishedAt: '2026-12-01T00:00:00Z',
    wordCount: 100
  }
}

function progress (chapterId: string, extra: Partial<ReadingProgress> = {}): ReadingProgress {
  return { novelId: 'n1', chapterId, chapterNumber: 1, position: null, updatedAt: '2026-12-10T00:00:00Z', ...extra }
}

describe('chapter navigation from the server', () => {
  it('links the neighbouring chapters with their numbers', () => {
    expect(chapterNavigation({ number: 2, totalPublishedChapters: 3, previousChapterId: 'a', nextChapterId: 'c' })).toEqual({
      number: 2,
      total: 3,
      previous: { chapterId: 'a', number: 1 },
      next: { chapterId: 'c', number: 3 },
      isLatest: false
    })
  })

  it('marks the first and latest chapters', () => {
    const only = chapterNavigation({ number: 1, totalPublishedChapters: 1, previousChapterId: null, nextChapterId: null })

    expect(only.previous).toBeNull()
    expect(only.next).toBeNull()
    expect(only.isLatest).toBe(true)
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

  it('keeps the stored font keys and uses the bundled font stacks', () => {
    expect(Object.keys(READER_FONTS)).toEqual(['serif', 'sans'])
    expect(DEFAULT_READER_SETTINGS.fontFamily).toBe('serif')
    expect(READER_FONTS.serif.css).toBe('var(--font-serif)')
    expect(READER_FONTS.sans.css).toBe('var(--font-sans)')
    expect(loadReaderSettings(memoryStorage({ [READER_SETTINGS_KEY]: JSON.stringify({ fontFamily: 'sans' }) })).fontFamily).toBe('sans')
  })

  it('steps font size within the scale', () => {
    expect(stepFontSize(20, 1)).toBe(22)
    expect(stepFontSize(16, -1)).toBe(16)
    expect(stepFontSize(26, 1)).toBe(26)
  })

  it('survives storage that throws', () => {
    const broken: KeyValueStorage = {
      getItem: () => { throw new Error('denied') },
      setItem: () => { throw new Error('full') },
      removeItem: () => { throw new Error('denied') }
    }

    expect(loadReaderSettings(broken)).toEqual(DEFAULT_READER_SETTINGS)
    expect(() => saveReaderSettings(DEFAULT_READER_SETTINGS, broken)).not.toThrow()
  })
})

describe('reading target', () => {
  const chapters = [chapter('a', 1), chapter('b', 2)]

  it('starts at chapter 1 without progress, and resumes the progress chapter', () => {
    expect(readingTarget(chapters, null)).toEqual({ chapter: chapters[0], resume: false })
    expect(readingTarget(chapters, progress('b'))).toEqual({ chapter: chapters[1], resume: true })
  })

  it('starts over when the progress chapter is not in the list', () => {
    expect(readingTarget(chapters, progress('gone'))).toEqual({ chapter: chapters[0], resume: false })
  })

  it('has no target when nothing is published', () => {
    expect(readingTarget([], null)).toBeNull()
  })
})

describe('opening a chapter', () => {
  it('restores the saved chapter without saving, so reloads and links never reset it', () => {
    expect(openingPlan({ known: true, progress: progress('c2', { position: 0.6 }) }, 'c2')).toEqual({ restore: 0.6, save: false })
    expect(openingPlan({ known: true, progress: progress('c2', { position: null }) }, 'c2')).toEqual({ restore: 0, save: false })
  })

  it('saves another chapter at the top', () => {
    expect(openingPlan({ known: true, progress: progress('c1', { position: 0.6 }) }, 'c2')).toEqual({ restore: null, save: true })
    expect(openingPlan({ known: true, progress: null }, 'c2')).toEqual({ restore: null, save: true })
  })

  it('saves nothing when the progress could not be loaded', () => {
    expect(openingPlan({ known: false }, 'c2')).toEqual({ restore: null, save: false })
  })
})

describe('scroll position', () => {
  it('measures how far down the page the reader is', () => {
    expect(scrollFraction(0, 3000, 1000)).toBe(0)
    expect(scrollFraction(1000, 3000, 1000)).toBe(0.5)
    expect(scrollFraction(2500, 3000, 1000)).toBe(1)
    expect(scrollFraction(-20, 3000, 1000)).toBe(0)
  })

  it('treats a page without scrolling as the top', () => {
    expect(scrollFraction(0, 800, 1000)).toBe(0)
  })

  it('turns a saved fraction back into a scroll offset', () => {
    expect(scrollTopFor(0.5, 3000, 1000)).toBe(1000)
    expect(scrollTopFor(2, 3000, 1000)).toBe(2000)
    expect(scrollTopFor(null, 3000, 1000)).toBe(0)
    expect(scrollTopFor(0.5, 800, 1000)).toBe(0)
  })
})

describe('progress saver', () => {
  function setup () {
    let now = 0
    const timers: { callback: () => void, at: number }[] = []
    const save = vi.fn((..._args: unknown[]) => Promise.resolve())
    const saver = new ProgressSaver(save, {
      intervalMs: 15000,
      now: () => now,
      setTimer: (callback, ms) => {
        const timer = { callback, at: now + ms }
        timers.push(timer)
        return timer
      },
      clearTimer: (timer) => {
        timers.splice(timers.indexOf(timer as typeof timers[number]), 1)
      }
    })
    const advance = async (ms: number) => {
      now += ms
      for (const timer of timers.slice()) {
        if (timer.at <= now) {
          timers.splice(timers.indexOf(timer), 1)
          timer.callback()
        }
      }
      await Promise.resolve()
      await Promise.resolve()
    }
    const settle = () => new Promise((resolve) => setTimeout(resolve))
    return { saver, save, advance, settle, timers }
  }

  it('saves when a chapter opens', async () => {
    const { saver, save } = setup()

    await saver.open('n1', 'c1', 0.3)

    expect(save).toHaveBeenCalledWith('n1', { chapterId: 'c1', position: 0.3 }, { keepalive: false })
  })

  it('saves at most once per interval while scrolling, with the latest position', async () => {
    const { saver, save, advance, settle } = setup()
    await saver.open('n1', 'c1', 0)

    saver.scrolled(0.1)
    saver.scrolled(0.2)
    await advance(14000)
    expect(save).toHaveBeenCalledTimes(1)

    saver.scrolled(0.25)
    await advance(1000)
    await settle()
    expect(save).toHaveBeenCalledTimes(2)
    expect(save).toHaveBeenLastCalledWith('n1', { chapterId: 'c1', position: 0.25 }, { keepalive: false })
  })

  it('follows a chapter without saving when asked, until the reader scrolls elsewhere', async () => {
    const { saver, save, advance, settle } = setup()

    await saver.open('n1', 'c1', 0.6, false)
    saver.scrolled(0.6)
    await saver.flush(true)
    expect(save).not.toHaveBeenCalled()

    saver.scrolled(0.7)
    await advance(0)
    await settle()
    expect(save).toHaveBeenCalledWith('n1', { chapterId: 'c1', position: 0.7 }, { keepalive: false })
  })

  it('does not save a position that was already sent', async () => {
    const { saver, save, timers } = setup()
    await saver.open('n1', 'c1', 0.5)

    saver.scrolled(0.50001)

    expect(timers).toHaveLength(0)
    await saver.flush()
    expect(save).toHaveBeenCalledTimes(1)
  })

  it('flushes the old chapter before saving the next one', async () => {
    const { saver, save, settle } = setup()
    await saver.open('n1', 'c1', 0)
    saver.scrolled(0.8)

    saver.open('n1', 'c2', 0)
    await settle()

    expect(save.mock.calls.map((call) => call[1])).toEqual([
      { chapterId: 'c1', position: 0 },
      { chapterId: 'c1', position: 0.8 },
      { chapterId: 'c2', position: 0 }
    ])
  })

  it('sends the final position with keepalive at once', async () => {
    const { saver, save } = setup()
    await saver.open('n1', 'c1', 0)
    saver.scrolled(0.9)

    saver.flush(true)

    expect(save).toHaveBeenLastCalledWith('n1', { chapterId: 'c1', position: 0.9 }, { keepalive: true })
  })

  it('ignores failed saves and stops after close', async () => {
    const { saver, save, timers } = setup()
    save.mockRejectedValueOnce(new Error('offline'))

    await expect(saver.open('n1', 'c1', 0)).resolves.toBeUndefined()
    saver.close()
    saver.scrolled(0.4)

    expect(timers).toHaveLength(0)
    await saver.flush()
    expect(save).toHaveBeenCalledTimes(1)
  })
})

describe('older per-browser last-read chapter', () => {
  const key = legacyLastReadKey('reader one', 'n/1')

  it('reads the entry the older reader stored per user and novel', () => {
    const storage = memoryStorage({ [key]: JSON.stringify({ chapterId: 'b', chapterNumber: 2, readAt: 'x' }) })

    expect(key).toBe('albedo.reader.lastRead:reader%20one:n%2F1')
    expect(getLegacyLastRead('reader one', 'n/1', storage)).toBe('b')
    expect(getLegacyLastRead('someone else', 'n/1', storage)).toBeNull()
    expect(getLegacyLastRead(null, 'n/1', storage)).toBeNull()
  })

  it('moves the entry to the server once when the server has no progress', async () => {
    const storage = memoryStorage({ [key]: JSON.stringify({ chapterId: 'b' }) })
    const saved = progress('b', { chapterNumber: 2 })
    const save = vi.fn().mockResolvedValue(saved)

    await expect(migrateLegacyLastRead('reader one', 'n/1', null, save, storage)).resolves.toBe(saved)
    expect(save).toHaveBeenCalledWith('n/1', { chapterId: 'b', position: null })
    expect(storage.data).toEqual({})

    await expect(migrateLegacyLastRead('reader one', 'n/1', null, save, storage)).resolves.toBeNull()
    expect(save).toHaveBeenCalledTimes(1)
  })

  it('keeps the server progress and drops the browser entry', async () => {
    const storage = memoryStorage({ [key]: JSON.stringify({ chapterId: 'b' }) })
    const server = progress('c')
    const save = vi.fn()

    await expect(migrateLegacyLastRead('reader one', 'n/1', server, save, storage)).resolves.toBe(server)
    expect(save).not.toHaveBeenCalled()
    expect(storage.data).toEqual({})
  })

  it('drops an entry whose chapter is gone, and keeps it after other failures', async () => {
    const storage = memoryStorage({ [key]: JSON.stringify({ chapterId: 'b' }) })

    await expect(migrateLegacyLastRead('reader one', 'n/1', null, vi.fn().mockRejectedValue({ response: { status: 500 } }), storage)).resolves.toBeNull()
    expect(storage.data[key]).toBeTruthy()

    await expect(migrateLegacyLastRead('reader one', 'n/1', null, vi.fn().mockRejectedValue({ response: { status: 404 } }), storage)).resolves.toBeNull()
    expect(storage.data).toEqual({})
  })
})

describe('library migration selection', () => {
  it('selects every novel with a browser entry, with its server progress', () => {
    const storage = memoryStorage({
      [legacyLastReadKey('dora', 'n1')]: JSON.stringify({ chapterId: 'a' }),
      [legacyLastReadKey('dora', 'n2')]: JSON.stringify({ chapterId: 'b' })
    })
    const server = progress('c')
    const items = [
      { novel: { id: 'n1', title: 'One', status: 'published' }, progress: null },
      { novel: { id: 'n2', title: 'Two', status: 'published' }, progress: server },
      { novel: { id: 'n3', title: 'Three', status: 'published' }, progress: null }
    ]

    expect(legacyMigrations('dora', items, storage)).toEqual([
      { novelId: 'n1', progress: null },
      { novelId: 'n2', progress: server }
    ])
    expect(legacyMigrations(null, items, storage)).toEqual([])
  })
})

describe('library reading state', () => {
  const latest = { chapterId: 'c5', number: 5, title: 'Five', publishedAt: '2026-12-12T00:00:00Z' }

  it('is unstarted without progress, with every chapter unread and no new badge', () => {
    expect(libraryReading({ progress: null, latestChapter: latest, unreadChapterCount: 5 })).toEqual({
      state: 'unstarted', unread: 5, hasNewChapter: false
    })
  })

  it('flags a chapter published after the last saved progress', () => {
    expect(libraryReading({ progress: progress('c4', { updatedAt: '2026-12-10T00:00:00Z' }), latestChapter: latest, unreadChapterCount: 1 })).toEqual({
      state: 'reading', unread: 1, hasNewChapter: true
    })
  })

  it('does not flag chapters that were already out when the reader last read', () => {
    expect(libraryReading({ progress: progress('c2', { updatedAt: '2026-12-15T00:00:00Z' }), latestChapter: latest, unreadChapterCount: 3 }).hasNewChapter).toBe(false)
  })

  it('is caught up with nothing unread', () => {
    expect(libraryReading({ progress: progress('c5', { updatedAt: '2026-12-01T00:00:00Z' }), latestChapter: latest, unreadChapterCount: 0 })).toEqual({
      state: 'caught-up', unread: 0, hasNewChapter: false
    })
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

describe('waitForFonts', () => {
  it('resolves at once without the Font Loading API or a font', async () => {
    await expect(waitForFonts(undefined, '20px serif', 'text')).resolves.toBe(false)
    await expect(waitForFonts(null, '20px serif', 'text')).resolves.toBe(false)
    await expect(waitForFonts({} as never, '20px serif', 'text')).resolves.toBe(false)
    const load = vi.fn(() => Promise.resolve([]))
    await expect(waitForFonts({ load }, '', 'text')).resolves.toBe(false)
    expect(load).not.toHaveBeenCalled()
  })

  it('loads the font for a sample of the text and clears the timer', async () => {
    const load = vi.fn(() => Promise.resolve([]))
    const clearTimer = vi.fn()

    await expect(waitForFonts({ load }, '20px "Literata Variable", serif', 'අ'.repeat(1000), { setTimer: () => 'timer', clearTimer })).resolves.toBe(true)

    expect(load).toHaveBeenCalledWith('20px "Literata Variable", serif', 'අ'.repeat(400))
    expect(clearTimer).toHaveBeenCalledWith('timer')
  })

  it('also waits for the other fonts the page is loading', async () => {
    let finish: () => void = () => {}
    const ready = new Promise<void>((resolve) => { finish = resolve })
    let settled = false
    const result = waitForFonts({ load: () => Promise.resolve([]), ready }, '20px serif', 'text').then((loaded) => {
      settled = true
      return loaded
    })

    await Promise.resolve()
    await Promise.resolve()
    expect(settled).toBe(false)
    finish()
    await expect(result).resolves.toBe(true)
  })

  it('stops waiting after the timeout', async () => {
    vi.useFakeTimers()
    try {
      const result = waitForFonts({ load: () => new Promise(() => {}) }, '20px serif', 'text', { timeoutMs: 1500 })
      vi.advanceTimersByTime(1500)
      await expect(result).resolves.toBe(false)
    } finally {
      vi.useRealTimers()
    }
  })

  it('never rejects when loading fails', async () => {
    await expect(waitForFonts({ load: () => Promise.reject(new Error('bad font')) }, '20px serif', 'text')).resolves.toBe(false)
    await expect(waitForFonts({ load: () => { throw new SyntaxError('bad shorthand') } }, '20px serif', 'text')).resolves.toBe(false)
  })
})
