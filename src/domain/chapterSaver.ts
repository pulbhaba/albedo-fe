import type { ChapterDraft, SaveChapterInput } from '@/api/novels'
import { t } from '@/i18n'
import type { Text } from '@/i18n/message'

import {
  AutosaveEvent,
  AutosaveState,
  autosaveReducer,
  clearLocalDraft,
  DraftStorage,
  initialAutosave,
  LocalDraft,
  readLocalDraft,
  retryDelay,
  saveLocalDraft,
  shouldOfferLocalDraft
} from './manuscripts'

export const AUTOSAVE_DELAY = 2000

/** The editor's current text. */
export interface EditorText {
  title: string
  body: string
}

/** What the saver knows of the server's draft. */
export interface SavedDraft {
  title: string
  body: string
  updatedAt: string
}

export type SaveFailure = 'conflict' | 'offline' | 'error'

/** `runAction` with `requireSaved` found text that could not be saved. */
export class UnsavedChangesError extends Error {
  constructor () {
    super(t('autosave.saveFirst'))
    this.name = 'UnsavedChangesError'
  }
}

export interface ChapterSaverOptions {
  /** `PUT .../chapters/{id}`. */
  send: (input: SaveChapterInput) => Promise<ChapterDraft>
  /** The text in the editor now. */
  text: () => EditorText
  /** False while the writer is still typing the title (it is saved on blur). */
  titleReady?: () => boolean
  storage: DraftStorage | null
  /** Local copy key for this user and chapter (`localDraftKey`). */
  storageKey: string
  classify: (error: unknown) => SaveFailure
  errorMessage: (error: unknown) => Text
  onState?: (state: AutosaveState) => void
  onSaved?: (draft: ChapterDraft) => void
  onConflict?: () => void
  now?: () => string
  autosaveDelay?: number
}

/** Where an older copy waits while the writer decides to restore or discard it. */
export function offeredDraftKey (storageKey: string): string {
  return `${storageKey}.offered`
}

/**
 * Saves one chapter's working draft.
 *
 * - At most one request is in flight; later requests wait and are merged, and
 *   each request sends the `updatedAt` returned by the previous one.
 * - Unchanged text is not sent.
 * - Unsaved text is always copied to storage; an older copy offered for
 *   restoring lives under a separate key until the writer decides.
 * - "Keep my text" (overwrite) is remembered until a save succeeds.
 * - `runAction` (publish, unpublish) waits for pending saves and holds new
 *   ones until the action has answered.
 */
export class ChapterSaver {
  state: AutosaveState = initialAutosave()

  private saved: SavedDraft
  private overwriting = false
  private wantTitle = false
  private again = false
  private running: Promise<boolean> | null = null
  private held: Promise<void> | null = null
  private generation = 0
  private timer: ReturnType<typeof setTimeout> | undefined
  private readonly options: ChapterSaverOptions

  constructor (options: ChapterSaverOptions, draft: SavedDraft) {
    this.options = options
    this.saved = { ...draft }
  }

  /* Text state */

  get baseUpdatedAt (): string {
    return this.saved.updatedAt
  }

  get isOverwriting (): boolean {
    return this.overwriting
  }

  get busy (): boolean {
    return this.running !== null
  }

  bodyChanged (): boolean {
    return this.options.text().body !== this.saved.body
  }

  titlePending (): boolean {
    const title = this.options.text().title.trim()
    return title !== '' && title !== this.saved.title
  }

  hasChanges (): boolean {
    return this.bodyChanged() || this.titlePending()
  }

  /** Nothing would be lost by leaving now. */
  isClean (): boolean {
    return !this.hasChanges() && !this.running
  }

  /* Events from the editor */

  /** The writer changed the text. */
  edit (): void {
    if (this.hasChanges()) {
      this.dispatch({ type: 'edit' })
    }

    if (this.state.status !== 'conflict' || this.overwriting) {
      this.schedule(this.options.autosaveDelay ?? AUTOSAVE_DELAY)
    }
  }

  /** Replaces the baseline with a draft from the server (load, reload). */
  reset (draft: SavedDraft): void {
    this.cancelTimer()
    this.generation += 1
    this.saved = { ...draft }
    this.overwriting = false
    this.wantTitle = false
    this.state = initialAutosave()
    this.options.onState?.(this.state)
  }

  /** Stops timers and ignores answers still on their way. */
  dispose (): void {
    this.cancelTimer()
    this.generation += 1
  }

  /* Saving */

  /**
   * Saves what is pending. Resolves `true` when everything the writer typed is
   * on the server.
   */
  request (options: { includeTitle?: boolean } = {}): Promise<boolean> {
    this.cancelTimer()

    if (options.includeTitle) {
      this.wantTitle = true
    }

    this.again = true

    if (!this.running) {
      this.running = this.loop()
    }

    return this.running
  }

  /** Save now, including the title. */
  flush (): Promise<boolean> {
    return this.request({ includeTitle: true })
  }

  /** "Keep my text": save without the conflict check until a save succeeds. */
  overwrite (): Promise<boolean> {
    this.overwriting = true
    return this.flush()
  }

  /**
   * Runs `action` once pending saves are done; saves wait meanwhile, and the
   * action's `updatedAt` becomes the next save's conflict check. With
   * `requireSaved`, throws `UnsavedChangesError` instead of running the action
   * when pending text could not be saved.
   */
  async runAction<T extends { updatedAt: string }> (
    action: () => Promise<T>,
    options: { requireSaved?: boolean } = {}
  ): Promise<T> {
    // A save can be requested while waiting; loop until the queue is idle.
    let saved: boolean

    do {
      saved = await this.flush()
    } while (this.running)

    if (options.requireSaved && !saved) {
      throw new UnsavedChangesError()
    }

    let release: () => void = () => undefined
    this.held = new Promise<void>((resolve) => { release = resolve })

    try {
      const result = await action()
      this.saved = { ...this.saved, updatedAt: result.updatedAt }
      return result
    } finally {
      this.held = null
      release()
    }
  }

  private async loop (): Promise<boolean> {
    try {
      while (this.again) {
        this.again = false

        if (this.held) {
          await this.held
        }

        if (!(await this.saveOnce())) {
          break
        }
      }
    } finally {
      this.running = null
    }

    return !this.hasChanges() && this.state.status !== 'conflict'
  }

  /** One request. `false` stops the queue (failure, conflict, or reset). */
  private async saveOnce (): Promise<boolean> {
    if (this.state.status === 'conflict' && !this.overwriting) {
      return false
    }

    const text = this.options.text()
    const titleReady = this.options.titleReady?.() ?? true
    const sendTitle = this.titlePending() && (this.wantTitle || this.overwriting || titleReady)

    if (text.body === this.saved.body && !sendTitle) {
      return true
    }

    const generation = this.generation
    const overwrite = this.overwriting
    const title = sendTitle ? text.title.trim() : undefined
    this.dispatch({ type: 'start' })

    try {
      const result = await this.options.send({
        body: text.body,
        ...(title !== undefined ? { title } : {}),
        ...(overwrite ? {} : { baseUpdatedAt: this.saved.updatedAt })
      })

      if (generation !== this.generation) {
        return false
      }

      this.saved = { title: result.title, body: result.body ?? text.body, updatedAt: result.updatedAt }
      this.overwriting = false

      if (title !== undefined) {
        this.wantTitle = false
      }

      this.dispatch({ type: 'saved', at: this.options.now?.() ?? new Date().toISOString() })
      this.options.onSaved?.(result)

      if (this.hasChanges()) {
        this.dispatch({ type: 'edit' })
        this.persistLocal()

        if (this.bodyChanged() && !this.again) {
          this.schedule(this.options.autosaveDelay ?? AUTOSAVE_DELAY)
        }
      } else {
        clearLocalDraft(this.options.storage, this.options.storageKey)
      }

      return true
    } catch (error) {
      if (generation !== this.generation) {
        return false
      }

      this.persistLocal()
      const failure = this.options.classify(error)

      if (failure === 'conflict' && !overwrite) {
        this.dispatch({ type: 'conflict' })
        this.options.onConflict?.()
      } else if (failure === 'offline' || failure === 'conflict') {
        // Offline, or a conflict while overwriting (another save slipped in):
        // keep the overwrite choice and try again.
        this.dispatch({ type: 'offline' })
        this.schedule(retryDelay(this.state.attempts))
      } else {
        this.dispatch({ type: 'error', message: this.options.errorMessage(error) })
      }

      return false
    }
  }

  /* Local copies */

  /** Copies unsaved text to storage, or clears the copy when nothing is unsaved. */
  persistLocal (): void {
    const { storage, storageKey } = this.options

    if (this.hasChanges()) {
      const text = this.options.text()
      saveLocalDraft(storage, storageKey, {
        title: text.title,
        body: text.body,
        baseUpdatedAt: this.saved.updatedAt,
        storedAt: this.options.now?.() ?? new Date().toISOString()
      })
    } else {
      clearLocalDraft(storage, storageKey)
    }
  }

  /**
   * The copy to offer when a chapter opens: the newest stored copy that
   * differs from the server draft, moved to the offered key so new typing
   * cannot overwrite it.
   */
  takeOfferedCopy (server: EditorText): LocalDraft | null {
    const { storage, storageKey } = this.options
    const offeredKey = offeredDraftKey(storageKey)
    const candidates = [readLocalDraft(storage, storageKey), readLocalDraft(storage, offeredKey)]
      .filter((copy): copy is LocalDraft => shouldOfferLocalDraft(copy, server))
      .sort((a, b) => b.storedAt.localeCompare(a.storedAt))

    clearLocalDraft(storage, storageKey)
    clearLocalDraft(storage, offeredKey)

    const copy = candidates[0] || null

    if (copy) {
      saveLocalDraft(storage, offeredKey, copy)
    }

    return copy
  }

  /** Keeps the editor's current text as the offered copy (before loading another version). */
  offerCurrentText (): LocalDraft | null {
    if (!this.hasChanges()) {
      return null
    }

    const text = this.options.text()
    const copy: LocalDraft = {
      title: text.title,
      body: text.body,
      baseUpdatedAt: this.saved.updatedAt,
      storedAt: this.options.now?.() ?? new Date().toISOString()
    }
    saveLocalDraft(this.options.storage, offeredDraftKey(this.options.storageKey), copy)
    return copy
  }

  /** The writer restored or discarded the offered copy. */
  settleOfferedCopy (): void {
    clearLocalDraft(this.options.storage, offeredDraftKey(this.options.storageKey))
  }

  /* Internals */

  private dispatch (event: AutosaveEvent): void {
    this.state = autosaveReducer(this.state, event)
    this.options.onState?.(this.state)
  }

  private schedule (delay: number): void {
    this.cancelTimer()
    this.timer = setTimeout(() => { this.request() }, delay)
  }

  private cancelTimer (): void {
    clearTimeout(this.timer)
    this.timer = undefined
  }
}
