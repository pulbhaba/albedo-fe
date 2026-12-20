import { describe, expect, it } from 'vitest'

import {
  asList,
  asPage,
  emptyListCopy,
  genreChoiceState,
  listStatus,
  pendingFirst,
  pendingSummary
} from './listState'

describe('asList', () => {
  it('keeps arrays and turns anything else into an empty list', () => {
    expect(asList([1, 2])).toEqual([1, 2])
    expect(asList(null)).toEqual([])
    expect(asList(undefined)).toEqual([])
    expect(asList('')).toEqual([])
    expect(asList({ items: [] })).toEqual([])
  })
})

describe('asPage', () => {
  it('fills in missing items', () => {
    expect(asPage<{ items: number[] }>(null)).toEqual({ items: [] })
    expect(asPage({ items: null } as unknown as { items: number[] })).toEqual({ items: [] })
  })

  it('keeps the other fields and a valid total', () => {
    expect(asPage({ items: [1], total: 9, limit: 20 }, 'items')).toEqual({ items: [1], total: 9, limit: 20 })
  })

  it('counts the items when a paged list has no usable total', () => {
    expect(asPage({ items: [1, 2] } as { items: number[], total?: number }, 'items').total).toBe(2)
    expect(asPage({ items: [], total: null } as unknown as { items: number[], total: number }, 'items').total).toBe(0)
    expect(asPage({ items: [] } as { items: number[], total?: number }).total).toBeUndefined()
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
    expect(emptyListCopy({ total: 1, filtered: false, noun: 'users', none }).description)
      .toBe('There is 1 matching user; this page is past the end of the list.')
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
