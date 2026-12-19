import { describe, expect, it } from 'vitest'

import type { Chapter } from '@/api/novels'
import {
  canRequestChapterPublication,
  canManageManuscripts,
  chapterStatusLabel,
  isPublishableChapter
} from './manuscripts'

function chapter (status: Chapter['status']): Chapter {
  return {
    novelId: 'book-1',
    chapterId: 'chapter-1',
    title: 'Opening',
    displayOrder: 1,
    status
  }
}

describe('manuscript access and publication rules', () => {
  it('limits the writing workspace to editors; administration does not include writing', () => {
    expect(canManageManuscripts(['ROLE_USER'])).toBe(false)
    expect(canManageManuscripts(['ROLE_EDITOR'])).toBe(true)
    expect(canManageManuscripts(['ROLE_ADMIN'])).toBe(false)
    expect(canManageManuscripts(['ROLE_USER', 'ROLE_EDITOR', 'ROLE_ADMIN'])).toBe(true)
  })

  it('puts the publish action on draft chapter cards only', () => {
    expect(isPublishableChapter(chapter('draft'))).toBe(true)
    expect(isPublishableChapter(chapter('published'))).toBe(false)
    expect(chapterStatusLabel('draft')).toBe('Draft')
    expect(chapterStatusLabel('published')).toBe('Published')
  })

  it('blocks chapter publication while another publish is busy or edits are unsaved', () => {
    expect(canRequestChapterPublication(chapter('draft'), {
      busy: false,
      hasUnsavedChanges: false
    })).toBe(true)
    expect(canRequestChapterPublication(chapter('draft'), {
      busy: true,
      hasUnsavedChanges: false
    })).toBe(false)
    expect(canRequestChapterPublication(chapter('draft'), {
      busy: false,
      hasUnsavedChanges: true
    })).toBe(false)
  })
})
