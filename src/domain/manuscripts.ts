import type { Chapter } from '@/api/novels'

export const MANUSCRIPT_ROLES = ['ROLE_EDITOR', 'ROLE_ADMIN'] as const

export function hasRequiredRole (roles: readonly string[], requiredRoles?: readonly string[]): boolean {
  return !requiredRoles?.length || requiredRoles.some((role) => roles.includes(role))
}

export function canManageManuscripts (roles: readonly string[]): boolean {
  return hasRequiredRole(roles, MANUSCRIPT_ROLES)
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
