import { describe, expect, it } from 'vitest'

import {
  formatFileSize,
  isCoverPubliclyVisible,
  isPortraitCover,
  loadsOwnerCoverDirectly,
  MAX_COVER_BYTES,
  resolveCoverSource,
  uploadedCoverUrl,
  validateCoverDimensions,
  validateCoverFile
} from './covers'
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

describe('cover source', () => {
  it('prefers the uploaded cover, prefixed with the novels API base', () => {
    expect(resolveCoverSource({ coverImageUrl: '/covers/7/abc.webp', coverUrl: 'https://cdn.example.com/c.jpg' }, '/api'))
      .toBe('/api/covers/7/abc.webp')
  })

  it('joins a full novels service URL without a double slash', () => {
    expect(uploadedCoverUrl('/covers/7/abc.png', 'https://novels.example.test/')).toBe('https://novels.example.test/covers/7/abc.png')
  })

  it('falls back to a safe external cover URL', () => {
    expect(resolveCoverSource({ coverImageUrl: null, coverUrl: 'https://cdn.example.com/c.jpg' }, '/api')).toBe('https://cdn.example.com/c.jpg')
    expect(resolveCoverSource({ coverUrl: 'javascript:alert(1)' }, '/api')).toBeNull()
    expect(resolveCoverSource({}, '/api')).toBeNull()
  })

  it.each([
    'https://evil.example/covers/1/a.png',
    '//evil.example/covers/1/a.png',
    '/covers/1/../../user/me',
    '/manuscripts/1/cover',
    '/covers/1/a.png?x=1',
    '/covers/../a.png',
    '/covers/1/a.svg'
  ])('ignores %s as an uploaded cover path', (value) => {
    expect(uploadedCoverUrl(value, '/api')).toBeNull()
  })
})

describe('cover file checks', () => {
  it('accepts JPEG, PNG, and WebP up to 2 MiB', () => {
    expect(shown(validateCoverFile({ type: 'image/jpeg', size: 1000 }))).toBeNull()
    expect(shown(validateCoverFile({ type: 'image/png', size: MAX_COVER_BYTES }))).toBeNull()
    expect(shown(validateCoverFile({ type: 'image/webp', size: 1 }))).toBeNull()
  })

  it('rejects other types, empty files, and files over the limit', () => {
    expect(shown(validateCoverFile({ type: 'image/gif', size: 10 }))).toBe('Choose a JPEG, PNG, or WebP image.')
    expect(shown(validateCoverFile({ type: '', size: 10 }))).toBe('Choose a JPEG, PNG, or WebP image.')
    expect(shown(validateCoverFile({ type: 'image/png', size: 0 }))).toBe('This file is empty. Choose another image.')
    expect(shown(validateCoverFile({ type: 'image/png', size: MAX_COVER_BYTES + 1 })))
      .toBe('This image is 2.1 MB, larger than the 2 MB limit. Choose a smaller one.')
    expect(shown(validateCoverFile({ type: 'image/png', size: 3.4 * 1024 * 1024 })))
      .toBe('This image is 3.4 MB, larger than the 2 MB limit. Choose a smaller one.')
  })

  it('checks each side against 200 to 4000 pixels', () => {
    expect(shown(validateCoverDimensions(200, 300))).toBeNull()
    expect(shown(validateCoverDimensions(4000, 4000))).toBeNull()
    expect(shown(validateCoverDimensions(199, 300))).toBe('This image is 199 × 300 pixels. Each side must be at least 200 pixels.')
    expect(shown(validateCoverDimensions(2000, 4001))).toBe('This image is 2,000 × 4,001 pixels. Each side must be at most 4,000 pixels.')
  })

  it('formats file sizes', () => {
    expect(formatFileSize(500)).toBe('1 KB')
    expect(formatFileSize(820 * 1024)).toBe('820 KB')
    expect(formatFileSize(1.5 * 1024 * 1024)).toBe('1.5 MB')
    expect(formatFileSize(2 * 1024 * 1024)).toBe('2 MB')
    expect(formatFileSize(2 * 1024 * 1024 + 1)).toBe('2.1 MB')
    expect(formatFileSize(820 * 1024 + 1)).toBe('821 KB')
  })

  it('recognizes 2:3 portrait covers', () => {
    expect(isPortraitCover(800, 1200)).toBe(true)
    expect(isPortraitCover(1200, 800)).toBe(false)
  })
})

describe('owner cover route', () => {
  const takedown = { state: 'taken_down' as const, reason: 'Spam', at: '2026-12-20T00:00:00Z' }
  const uploaded = '/covers/7/abc.webp'

  it('treats only published novels that are not taken down as publicly visible', () => {
    expect(isCoverPubliclyVisible({ status: 'published', moderation: null })).toBe(true)
    expect(isCoverPubliclyVisible({ status: 'PUBLISHED' })).toBe(true)
    expect(isCoverPubliclyVisible({ status: 'draft' })).toBe(false)
    expect(isCoverPubliclyVisible({ status: 'published', moderation: takedown })).toBe(false)
  })

  it('loads the uploaded cover of a hidden novel straight from the owner route', () => {
    expect(loadsOwnerCoverDirectly({ status: 'draft', coverImageUrl: uploaded }, '/api')).toBe(true)
    expect(loadsOwnerCoverDirectly({ status: 'published', moderation: takedown, coverImageUrl: uploaded }, '/api')).toBe(true)
  })

  it('keeps the public URL for visible novels and novels without an uploaded cover', () => {
    expect(loadsOwnerCoverDirectly({ status: 'published', moderation: null, coverImageUrl: uploaded }, '/api')).toBe(false)
    expect(loadsOwnerCoverDirectly({ status: 'draft', coverImageUrl: null }, '/api')).toBe(false)
    expect(loadsOwnerCoverDirectly({ status: 'draft', coverImageUrl: 'https://evil.example/a.png' }, '/api')).toBe(false)
  })
})
