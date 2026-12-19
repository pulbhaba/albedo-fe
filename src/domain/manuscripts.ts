import type { Chapter } from '@/api/novels'

import { hasAllRoles, WRITER_ROLES } from '../router/access'

/** Writing needs `ROLE_EDITOR`; administration does not include writing. */
export function canManageManuscripts (roles: readonly string[]): boolean {
  return hasAllRoles(roles, WRITER_ROLES)
}

export function isPublishableChapter (chapter: Chapter): boolean {
  return chapter.status === 'draft'
}

export function canRequestChapterPublication (
  chapter: Chapter,
  options: { busy: boolean, hasUnsavedChanges: boolean }
): boolean {
  return isPublishableChapter(chapter) && !options.busy && !options.hasUnsavedChanges
}

export function chapterStatusLabel (status: Chapter['status']): string {
  return status === 'published' ? 'Published' : 'Draft'
}
