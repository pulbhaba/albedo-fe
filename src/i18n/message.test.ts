import { afterEach, describe, expect, it } from 'vitest'

import { getLibraryAddError } from '@/api/library'
import { getChapterApiError, getFieldError, getManuscriptApiError, getNovelApiError } from '@/api/novels'
import { validateCoverDimensions, validateCoverFile } from '@/domain/covers'
import { emptyNovelForm, validateNovelForm } from '@/domain/manuscripts'
import { genreNameError, genreSlugError, takedownReasonError } from '@/domain/moderation'
import { passwordErrorFromApi, profileErrorFromApi, validateProfile } from '@/domain/account'
import { registrationErrorFromApi, validateRegistration } from '@/domain/registration'
import { setLocale } from './index'
import { msg, translate, translateAll } from './message'

const SINHALA = /[\u0D80-\u0DFF]/

describe('messages translated when shown', () => {
  afterEach(() => setLocale('en'))

  it('formats numbers and nested messages in the current language', () => {
    expect(translate(msg('validation.maxLength', { max: 4000 }))).toBe('Use at most 4,000 characters.')
    expect(translate(msg('signUp.usernameHint', { min: 3, max: 32 }))).toContain('3–32')
    expect(translate('Plain title')).toBe('Plain title')
    expect(translate(null)).toBe('')
  })

  it('shows a validation error kept from before a language switch in the new language', () => {
    const errors = validateRegistration({ username: '', displayName: '', emailAddress: 'x', password: 'weak', confirmPassword: '' })
    const english = translateAll(errors)

    expect(english.username).toBe('Choose a username.')

    setLocale('si')
    const sinhala = translateAll(errors)

    for (const field of Object.keys(errors) as (keyof typeof errors)[]) {
      expect(sinhala[field], field).toMatch(SINHALA)
      expect(sinhala[field]).not.toBe(english[field])
    }
  })

  it('switches service errors and account notices too', () => {
    const offline = new Error('Network Error')
    const kept = [
      registrationErrorFromApi(offline).form,
      profileErrorFromApi({ response: { status: 409 } }).emailAddress,
      passwordErrorFromApi({ response: { status: 403 } }).currentPassword,
      validateProfile({ displayName: '', firstName: '', lastName: '', emailAddress: '' }).emailAddress,
      msg('account.profileSaved')
    ]

    expect(kept.map(translate).every((text) => /[A-Za-z]/.test(text))).toBe(true)

    setLocale('si')

    expect(kept.map(translate).filter((text) => !SINHALA.test(text))).toEqual([])
  })

  it('switches request errors from the novels and library services', () => {
    const kept = [
      getNovelApiError({ response: { status: 404 } }),
      getChapterApiError({ response: { status: 409, data: { message: 'changed' } } }),
      getLibraryAddError({ response: { status: 502 } }),
      getFieldError({ response: { status: 400, data: { field: 'title', message: 'title must be 200 characters or fewer.' } } })?.message
    ]

    setLocale('si')

    expect(kept.map(translate).filter((text) => !SINHALA.test(text))).toEqual([])
  })

  it('switches writer form and cover errors', () => {
    const errors = validateNovelForm({ ...emptyNovelForm(), genres: ['a', 'b', 'c', 'd', 'e', 'f'], synopsis: 'x'.repeat(5001) })
    const kept = [
      ...Object.values(errors),
      validateCoverFile({ type: 'image/png', size: 5 * 1024 * 1024 }),
      validateCoverDimensions(100, 100)
    ]

    expect(translate(errors.synopsis)).toBe('Use at most 5,000 characters.')

    setLocale('si')

    expect(kept.map(translate).filter((text) => !SINHALA.test(text))).toEqual([])
  })

  it('shows the novel dashboard load error as text in each language', () => {
    // NovelDashboardView keeps getManuscriptApiError(error) in loadError and renders translate(loadError).
    const notFound = getManuscriptApiError({ response: { status: 404 } })
    const offline = getManuscriptApiError(new Error('Network Error'))

    expect(translate(notFound)).toBe('This novel could not be found.')
    expect(translate(offline)).toBe('Could not reach the server. Check your connection and try again.')

    setLocale('si')

    expect([translate(notFound), translate(offline)].filter((text) => !SINHALA.test(text))).toEqual([])
  })

  it('switches administration errors', () => {
    const kept = [takedownReasonError(''), takedownReasonError('x'.repeat(501)), genreSlugError('Bad Slug'), genreNameError('')]

    setLocale('si')

    expect(kept.map(translate).filter((text) => !SINHALA.test(text))).toEqual([])
  })
})
