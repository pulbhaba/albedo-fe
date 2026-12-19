import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { ChapterDraft, SaveChapterInput } from '@/api/novels'
import { ChapterSaver, ChapterSaverOptions, offeredDraftKey, SaveFailure, UnsavedChangesError } from './chapterSaver'
import { DraftStorage, readLocalDraft } from './manuscripts'

class MemoryStorage implements DraftStorage {
  values = new Map<string, string>()
  getItem (key: string) { return this.values.get(key) ?? null }
  setItem (key: string, value: string) { this.values.set(key, value) }
  removeItem (key: string) { this.values.delete(key) }
}

interface Deferred<T> {
  promise: Promise<T>
  resolve: (value: T) => void
  reject: (error: unknown) => void
}

function deferred<T> (): Deferred<T> {
  const handle = {} as Deferred<T>
  handle.promise = new Promise<T>((resolve, reject) => {
    handle.resolve = resolve
    handle.reject = reject
  })
  return handle
}

const KEY = 'albedo.writer.draft.dora.n1.c1'

function draft (body: string, updatedAt: string, title = 'One'): ChapterDraft {
  return {
    novelId: 'n1',
    chapterId: 'c1',
    title,
    displayOrder: 1,
    status: 'draft',
    createdAt: 't0',
    updatedAt,
    publishedAt: null,
    lastPublishedAt: null,
    wordCount: 0,
    hasUnpublishedChanges: false,
    publishedVersion: null,
    latestVersion: 1,
    version: 1,
    body
  }
}

/** A saver whose requests are answered by hand, in order. */
function setup (overrides: Partial<ChapterSaverOptions> = {}) {
  const text = { title: 'One', body: 'start' }
  const storage = new MemoryStorage()
  const sent: SaveChapterInput[] = []
  const answers: Deferred<ChapterDraft>[] = []
  const conflicts: number[] = []
  const saver = new ChapterSaver({
    send: (input) => {
      sent.push(input)
      const answer = deferred<ChapterDraft>()
      answers.push(answer)
      return answer.promise
    },
    text: () => text,
    storage,
    storageKey: KEY,
    classify: (error) => (error as { kind: SaveFailure }).kind,
    errorMessage: () => 'Not valid',
    onConflict: () => conflicts.push(1),
    now: () => '2026-12-20T10:42:00Z',
    ...overrides
  }, { title: 'One', body: 'start', updatedAt: 'u0' })
  return { saver, text, storage, sent, answers, conflicts }
}

/** Lets awaited promises inside the saver run. */
async function settle (): Promise<void> {
  for (let index = 0; index < 5; index += 1) {
    await Promise.resolve()
  }
}

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('ChapterSaver queue', () => {
  it('skips saving when the text is unchanged', async () => {
    const { saver, sent } = setup()
    expect(await saver.flush()).toBe(true)
    expect(sent).toHaveLength(0)
  })

  it('autosaves after the idle delay', async () => {
    const { saver, text, sent } = setup()
    text.body = 'typed'
    saver.edit()
    vi.advanceTimersByTime(1999)
    expect(sent).toHaveLength(0)
    vi.advanceTimersByTime(1)
    expect(sent).toEqual([{ body: 'typed', baseUpdatedAt: 'u0' }])
  })

  it('keeps one request in flight and chains the conflict check', async () => {
    const { saver, text, sent, answers, conflicts } = setup()
    text.body = 'first'
    const first = saver.flush()
    await settle()
    text.body = 'second'
    // Two more triggers while the first request is out (blur + publish, Ctrl+S twice).
    const second = saver.flush()
    const third = saver.request()
    await settle()
    expect(sent).toHaveLength(1)

    answers[0].resolve(draft('first', 'u1'))
    await settle()
    expect(sent).toHaveLength(2)
    expect(sent[1]).toEqual({ body: 'second', baseUpdatedAt: 'u1' })

    answers[1].resolve(draft('second', 'u2'))
    expect(await Promise.all([first, second, third])).toEqual([true, true, true])
    expect(sent).toHaveLength(2)
    expect(conflicts).toHaveLength(0)
    expect(saver.baseUpdatedAt).toBe('u2')
    expect(saver.state.status).toBe('saved')
  })

  it('does not resend text that a finished save already stored', async () => {
    const { saver, text, sent, answers } = setup()
    text.body = 'once'
    const first = saver.flush()
    await settle()
    const second = saver.flush()
    answers[0].resolve(draft('once', 'u1'))
    expect(await Promise.all([first, second])).toEqual([true, true])
    expect(sent).toHaveLength(1)
  })

  it('leaves the title out while it is being typed, then sends it on request', async () => {
    let typingTitle = true
    const { saver, text, sent, answers } = setup({ titleReady: () => !typingTitle })
    text.title = 'Half typ'
    text.body = 'body'
    saver.request()
    await settle()
    expect(sent[0]).toEqual({ body: 'body', baseUpdatedAt: 'u0' })
    answers[0].resolve(draft('body', 'u1'))
    await settle()
    typingTitle = false
    text.title = 'Half typed'
    saver.request()
    await settle()
    expect(sent[1]).toEqual({ body: 'body', title: 'Half typed', baseUpdatedAt: 'u1' })
  })
})

describe('ChapterSaver failures', () => {
  it('stops on a conflict until the writer decides', async () => {
    const { saver, text, sent, answers, conflicts } = setup()
    text.body = 'mine'
    const result = saver.flush()
    await settle()
    answers[0].reject({ kind: 'conflict' })
    expect(await result).toBe(false)
    expect(saver.state.status).toBe('conflict')
    expect(conflicts).toHaveLength(1)

    text.body = 'mine, more'
    saver.edit()
    vi.advanceTimersByTime(5000)
    expect(sent).toHaveLength(1)
  })

  it('remembers "Keep my text" across a network failure', async () => {
    const { saver, text, sent, answers } = setup()
    text.body = 'mine'
    saver.flush()
    await settle()
    answers[0].reject({ kind: 'conflict' })
    await settle()

    saver.overwrite()
    await settle()
    expect(sent[1]).toEqual({ body: 'mine' })
    answers[1].reject({ kind: 'offline' })
    await settle()
    expect(saver.state.status).toBe('offline')
    expect(saver.isOverwriting).toBe(true)

    vi.advanceTimersByTime(2000)
    await settle()
    expect(sent[2]).toEqual({ body: 'mine' })
    answers[2].resolve(draft('mine', 'u9'))
    await settle()
    expect(saver.isOverwriting).toBe(false)

    text.body = 'mine again'
    saver.flush()
    await settle()
    expect(sent[3]).toEqual({ body: 'mine again', baseUpdatedAt: 'u9' })
  })

  it('retries offline saves with growing delays', async () => {
    const { saver, text, sent, answers } = setup()
    text.body = 'offline'
    saver.flush()
    await settle()
    answers[0].reject({ kind: 'offline' })
    await settle()
    vi.advanceTimersByTime(1999)
    expect(sent).toHaveLength(1)
    vi.advanceTimersByTime(1)
    await settle()
    expect(sent).toHaveLength(2)
    answers[1].reject({ kind: 'offline' })
    await settle()
    vi.advanceTimersByTime(3999)
    expect(sent).toHaveLength(2)
    vi.advanceTimersByTime(1)
    expect(sent).toHaveLength(3)
  })

  it('reports validation errors without retrying', async () => {
    const { saver, text, sent, answers } = setup()
    text.body = 'x'
    const result = saver.flush()
    await settle()
    answers[0].reject({ kind: 'error' })
    expect(await result).toBe(false)
    expect(saver.state).toMatchObject({ status: 'error', message: 'Not valid' })
    vi.advanceTimersByTime(60000)
    expect(sent).toHaveLength(1)
  })

  it('ignores answers that arrive after the draft was replaced', async () => {
    const { saver, text, answers } = setup()
    text.body = 'old'
    saver.flush()
    await settle()
    text.body = 'server'
    saver.reset({ title: 'One', body: 'server', updatedAt: 'u5' })
    answers[0].resolve(draft('old', 'u1'))
    await settle()
    expect(saver.baseUpdatedAt).toBe('u5')
    expect(saver.state.status).toBe('idle')
  })
})

describe('ChapterSaver local copies', () => {
  it('copies unsaved text and clears it after a save', async () => {
    const { saver, text, storage, answers } = setup()
    text.body = 'unsaved'
    saver.persistLocal()
    expect(readLocalDraft(storage, KEY)?.body).toBe('unsaved')
    saver.flush()
    await settle()
    answers[0].resolve(draft('unsaved', 'u1'))
    await settle()
    expect(readLocalDraft(storage, KEY)).toBeNull()
  })

  it('keeps an offered copy apart while new text is still copied', async () => {
    const { saver, text, storage, answers } = setup()
    storage.setItem(KEY, JSON.stringify({ title: 'One', body: 'older copy', baseUpdatedAt: 'u0', storedAt: 's1' }))

    const offered = saver.takeOfferedCopy({ title: 'One', body: 'start' })
    expect(offered?.body).toBe('older copy')
    expect(readLocalDraft(storage, offeredDraftKey(KEY))?.body).toBe('older copy')
    expect(readLocalDraft(storage, KEY)).toBeNull()

    // The writer keeps typing while saves fail.
    text.body = 'new text'
    saver.flush()
    await settle()
    answers[0].reject({ kind: 'offline' })
    await settle()
    expect(readLocalDraft(storage, KEY)?.body).toBe('new text')
    expect(readLocalDraft(storage, offeredDraftKey(KEY))?.body).toBe('older copy')

    saver.settleOfferedCopy()
    expect(readLocalDraft(storage, offeredDraftKey(KEY))).toBeNull()
    expect(readLocalDraft(storage, KEY)?.body).toBe('new text')
  })

  it('offers the newest differing copy and drops copies equal to the server', () => {
    const { saver, storage } = setup()
    storage.setItem(KEY, JSON.stringify({ title: 'One', body: 'start', baseUpdatedAt: 'u0', storedAt: 's9' }))
    storage.setItem(offeredDraftKey(KEY), JSON.stringify({ title: 'One', body: 'offered', baseUpdatedAt: 'u0', storedAt: 's1' }))
    expect(saver.takeOfferedCopy({ title: 'One', body: 'start' })?.body).toBe('offered')
    expect(readLocalDraft(storage, KEY)).toBeNull()
  })

  it('keeps the current text as an offered copy before another version loads', () => {
    const { saver, text, storage } = setup()
    text.body = 'mine'
    expect(saver.offerCurrentText()?.body).toBe('mine')
    expect(readLocalDraft(storage, offeredDraftKey(KEY))?.body).toBe('mine')
  })
})

describe('ChapterSaver actions', () => {
  it('saves pending text, then runs the action while new saves wait', async () => {
    const { saver, text, sent, answers } = setup()
    text.body = 'pending'
    saver.flush()
    await settle()

    const publish = deferred<{ updatedAt: string }>()
    const calls: string[] = []
    const action = saver.runAction(() => {
      calls.push(`publish after ${sent.length} saves`)
      return publish.promise
    }, { requireSaved: true })
    await settle()
    expect(calls).toHaveLength(0)

    answers[0].resolve(draft('pending', 'u1'))
    await settle()
    expect(calls).toEqual(['publish after 1 saves'])

    // A save requested during the action waits for it.
    text.body = 'after publish'
    saver.flush()
    await settle()
    expect(sent).toHaveLength(1)

    publish.resolve({ updatedAt: 'u2' })
    await action
    await settle()
    expect(sent[1]).toEqual({ body: 'after publish', baseUpdatedAt: 'u2' })
  })

  it('refuses to publish when pending text cannot be saved', async () => {
    const { saver, text, answers } = setup()
    text.body = 'pending'
    const action = vi.fn(() => Promise.resolve({ updatedAt: 'u2' }))
    const result = saver.runAction(action, { requireSaved: true })
    await settle()
    answers[0].reject({ kind: 'offline' })
    await expect(result).rejects.toBeInstanceOf(UnsavedChangesError)
    expect(action).not.toHaveBeenCalled()
  })

  it('unpublishes after pending saves even when they failed', async () => {
    const { saver, text, answers } = setup()
    text.body = 'pending'
    const action = vi.fn(() => Promise.resolve({ updatedAt: 'u3' }))
    const result = saver.runAction(action)
    await settle()
    answers[0].reject({ kind: 'offline' })
    await result
    expect(action).toHaveBeenCalledOnce()
    expect(saver.baseUpdatedAt).toBe('u3')
  })
})
