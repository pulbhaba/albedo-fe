import { describe, expect, it } from 'vitest'

import {
  emptyListCopy,
  genreChoiceState,
  listField,
  listStatus,
  MalformedResponseError,
  pendingFirst,
  pendingSummary,
  readList,
  readObject,
  readPage
} from './listState'

describe('readList', () => {
  it('reads an array, and no body as an empty list', () => {
    expect(readList({ status: 200, data: [1, 2] })).toEqual([1, 2])
    expect(readList({ status: 200, data: [] })).toEqual([])
    expect(readList({ status: 200, data: null })).toEqual([])
    expect(readList({ status: 204, data: '' })).toEqual([])
  })

  it.each(['', '<!doctype html><html></html>', { items: [] }, 5, true])('rejects the malformed body %j', (data) => {
    expect(() => readList({ status: 200, data })).toThrow(MalformedResponseError)
  })
})

describe('readPage', () => {
  const counted = (items: unknown[]) => ({ total: items.length, offset: 0 })

  it('reads no body as an empty page with the defaults', () => {
    expect(readPage({ status: 200, data: null }, counted)).toEqual({ items: [], total: 0, offset: 0 })
    expect(readPage({ status: 204, data: '' }, () => ({}))).toEqual({ items: [] })
  })

  it('keeps valid fields and fills in missing or invalid ones', () => {
    expect(readPage({ data: { items: [1], total: 9, offset: 20, extra: 'x' } }, counted))
      .toEqual({ items: [1], total: 9, offset: 20, extra: 'x' })
    expect(readPage({ data: { items: [1, 2], total: null, offset: '3' } }, counted))
      .toEqual({ items: [1, 2], total: 2, offset: 0 })
    expect(readPage({ data: { items: [], total: -1 } }, counted).total).toBe(0)
  })

  it.each(['', '<html></html>', [], {}, { items: null }, { items: 'x' }, 7])('rejects the malformed body %j', (data) => {
    expect(() => readPage({ status: 200, data }, counted)).toThrow(MalformedResponseError)
  })
})

describe('readObject and listField', () => {
  it('requires an object', () => {
    expect(readObject({ data: { id: 1 } })).toEqual({ id: 1 })
    for (const data of [null, '', [], 'x']) {
      expect(() => readObject({ data }, 'novel')).toThrow('unexpected novel')
    }
  })

  it('reads a missing array field as empty and rejects any other non-array', () => {
    expect(listField(undefined)).toEqual([])
    expect(listField(null)).toEqual([])
    expect(listField(['a'])).toEqual(['a'])
    expect(() => listField('a')).toThrow(MalformedResponseError)
  })
})

describe('listStatus', () => {
  it('shows loading before the first answer', () => {
    expect(listStatus({ loading: true, items: null })).toBe('loading')
    expect(listStatus({ loading: false, items: null })).toBe('loading')
  })

  it('shows loading instead of a stale empty message while refreshing', () => {
    expect(listStatus({ loading: true, items: [] })).toBe('loading')
  })

  it('keeps showing rows while refreshing', () => {
    expect(listStatus({ loading: true, items: [1] })).toBe('ready')
  })

  it('tells an error apart from an empty result', () => {
    expect(listStatus({ loading: false, error: 'Down', items: null })).toBe('error')
    expect(listStatus({ loading: false, error: '', items: [] })).toBe('empty')
    expect(listStatus({ loading: false, items: [1] })).toBe('ready')
  })
})

describe('emptyListCopy', () => {
  const none = { title: 'No novels yet', description: 'Novels appear here.' }

  it('explains an empty list with no filters', () => {
    expect(emptyListCopy({ total: 0, filtered: false, noun: 'novels', none })).toBe(none)
  })

  it('explains a filtered list with no matches', () => {
    expect(emptyListCopy({ total: 0, filtered: true, noun: 'novels', none })).toEqual({
      title: 'No novels match these filters',
      description: 'Try other search text, or clear the filters.'
    })
    expect(emptyListCopy({ total: 0, filtered: true, noun: 'novels', none, filteredHint: 'Try again.' }).description).toBe('Try again.')
  })

  it('explains a page past the end', () => {
    expect(emptyListCopy({ total: 3, filtered: true, noun: 'users', none })).toEqual({
      title: 'No users on this page',
      description: 'There are 3 matching users; this page is past the end of the list.'
    })
    expect(emptyListCopy({ total: 1, filtered: true, noun: 'users', none }).description)
      .toBe('There is 1 matching user; this page is past the end of the list.')
  })

  it('does not speak of matches when no filters are set', () => {
    expect(emptyListCopy({ total: 41, filtered: false, noun: 'novels', none }).description)
      .toBe('There are 41 novels; this page is past the end of the list.')
    expect(emptyListCopy({ total: 1, filtered: false, noun: 'novels', none }).description)
      .toBe('There is 1 novel; this page is past the end of the list.')
  })
})

describe('writer request queue', () => {
  it('shows no count while loading or after an error', () => {
    expect(pendingSummary('loading', 0)).toBe('')
    expect(pendingSummary('error', 0)).toBe('')
  })

  it('counts pending requests once loaded', () => {
    expect(pendingSummary('empty', 0)).toBe('None pending')
    expect(pendingSummary('ready', 0)).toBe('None pending')
    expect(pendingSummary('ready', 2)).toBe('2 pending')
  })

  it('lists pending requests first and keeps the order within each group', () => {
    const requests = [
      { id: 1, status: 'APPROVED' },
      { id: 2, status: 'PENDING' },
      { id: 3, status: 'REJECTED' },
      { id: 4, status: 'PENDING' }
    ]
    expect(pendingFirst(requests).map((request) => request.id)).toEqual([2, 4, 1, 3])
  })
})

describe('genreChoiceState', () => {
  it('waits for the genre list', () => {
    expect(genreChoiceState({ loaded: false, failed: false, items: [] })).toBe('loading')
  })

  it('tells a failed load apart from an empty list', () => {
    expect(genreChoiceState({ loaded: false, failed: true, items: [] })).toBe('failed')
    expect(genreChoiceState({ loaded: true, failed: false, items: [] })).toBe('empty')
  })

  it('offers the loaded genres', () => {
    expect(genreChoiceState({ loaded: true, failed: false, items: [{ slug: 'fantasy' }] })).toBe('ready')
  })
})
