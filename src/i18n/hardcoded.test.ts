import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parse } from '@vue/compiler-sfc'
import { describe, expect, it } from 'vitest'

/**
 * Fails when a component template shows text that does not come from the
 * locale files. A heuristic: it flags
 * - static text with letters between tags;
 * - static user-facing attributes with letters (`title`, `alt`,
 *   `placeholder`, `aria-label`, and props such as `label` or `description`);
 * - string literals that read as words (a space, an initial capital, or
 *   closing punctuation) in `{{ }}` and in bindings of those attributes.
 * Keys passed to `$t` (`'nav.signOut'`) and short identifiers (`'medium'`)
 * pass.
 */

const SOURCE = fileURLToPath(new URL('..', import.meta.url))

const TEXT_ATTRIBUTE = /^(title|alt|placeholder|label|description|hint|eyebrow|heading|text|message|caption|summary|aria-(label|description|placeholder|roledescription|valuetext))$|-(label|title|text|message|description|hint)$/

// Built with RegExp so the ES5 TypeScript target accepts the `u` flag.
/* eslint-disable prefer-regex-literals */
const LETTERS = new RegExp('\\p{L}{2,}', 'u')
const INITIAL_CAPITAL = new RegExp('^\\p{Lu}', 'u')
/* eslint-enable prefer-regex-literals */
const LOCALE_KEY = /^[a-z][\w-]*(\.[\w-]+)+$/
const STRING_LITERAL = /'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"|`((?:[^`\\$]|\\.|\$(?!\{))*)(?:`|\$\{)/g

// Text that is the same in every language.
const ALLOWED_TEXT = new Set<string>([])

/**
 * Components not localised yet. Each pull request of the localisation work
 * removes the files it converts; the list must end empty.
 */
const PENDING = new Set<string>([
  'components/ChapterList.vue',
  'components/ChapterNav.vue',
  'components/CoverUploadField.vue',
  'components/NovelCard.vue',
  'components/NovelCover.vue',
  'components/NovelMetadataForm.vue',
  'components/ReaderSettingsPanel.vue',
  'components/TakedownNotice.vue',
  'views/admin/AdminChapterView.vue',
  'views/admin/AdminGenresView.vue',
  'views/admin/AdminLayout.vue',
  'views/admin/AdminNovelDetailView.vue',
  'views/admin/AdminNovelsView.vue',
  'views/admin/AdminUserDetailView.vue',
  'views/admin/AdminUsersView.vue',
  'views/admin/UserBadges.vue',
  'views/BooksView.vue',
  'views/ChapterEditorView.vue',
  'views/ChapterReaderView.vue',
  'views/DashboardView.vue',
  'views/LibraryView.vue',
  'views/NovelCreateView.vue',
  'views/NovelDashboardView.vue',
  'views/NovelView.vue',
  'views/PromotionApprovalsView.vue',
  'views/WriterHomeView.vue'
])

interface Finding { file: string, line: number, text: string }

interface AstProp {
  type: number
  name: string
  value?: { content: string }
  arg?: { content?: string }
  exp?: { content?: string }
  loc: { start: { line: number } }
}

interface AstNode {
  type: number
  content?: string | { content?: string }
  children?: AstNode[]
  props?: AstProp[]
  tag?: string
  loc: { start: { line: number } }
}

function vueFiles (directory: string): string[] {
  return readdirSync(directory).flatMap((name) => {
    const path = join(directory, name)
    if (statSync(path).isDirectory()) return vueFiles(path)
    return name.endsWith('.vue') ? [path] : []
  })
}

function readsAsWords (value: string): boolean {
  const text = value.trim()
  if (!LETTERS.test(text) || LOCALE_KEY.test(text) || ALLOWED_TEXT.has(text)) return false
  return /\s/.test(text) || INITIAL_CAPITAL.test(text) || /[.…?!:]$/.test(text)
}

function literalsIn (expression: string): string[] {
  const found: string[] = []
  const pattern = new RegExp(STRING_LITERAL.source, 'g')
  let match: RegExpExecArray | null
  while ((match = pattern.exec(expression)) !== null) {
    const value = match[1] ?? match[2] ?? match[3] ?? ''
    if (readsAsWords(value)) found.push(value)
  }
  return found
}

function scan (file: string): Finding[] {
  return scanSource(readFileSync(file, 'utf8'), relative(SOURCE, file))
}

function scanSource (source: string, name: string): Finding[] {
  const { descriptor } = parse(source, { filename: name })
  const root = descriptor.template?.ast as AstNode | undefined
  const findings: Finding[] = []

  function visit (node: AstNode, inCode: boolean): void {
    const line = node.loc.start.line

    // Text: 2, interpolation: 5.
    if (node.type === 2 && !inCode && typeof node.content === 'string') {
      const text = node.content.replace(/\s+/g, ' ').trim()
      if (LETTERS.test(text) && !ALLOWED_TEXT.has(text)) findings.push({ file: name, line, text })
    }

    if (node.type === 5 && typeof node.content === 'object') {
      literalsIn(node.content.content ?? '').forEach((text) => findings.push({ file: name, line, text }))
    }

    for (const prop of node.props ?? []) {
      // Static attribute: 6, directive: 7.
      if (prop.type === 6 && TEXT_ATTRIBUTE.test(prop.name) && prop.value && readsAsWords(prop.value.content)) {
        findings.push({ file: name, line: prop.loc.start.line, text: `${prop.name}="${prop.value.content}"` })
      }

      if (prop.type === 7 && prop.name === 'bind' && prop.arg?.content && TEXT_ATTRIBUTE.test(prop.arg.content)) {
        literalsIn(prop.exp?.content ?? '').forEach((text) => findings.push({ file: name, line: prop.loc.start.line, text }))
      }

      // v-text and v-html replace the element's content.
      if (prop.type === 7 && (prop.name === 'text' || prop.name === 'html')) {
        literalsIn(prop.exp?.content ?? '').forEach((text) => findings.push({ file: name, line: prop.loc.start.line, text }))
      }
    }

    // Code samples and drawing paths are not text, but an SVG <title> is
    // read out as the image's name.
    const code = node.tag === 'title' ? false : inCode || node.tag === 'code' || node.tag === 'svg'
    node.children?.forEach((child) => visit(child, code))
  }

  if (root) visit(root, false)
  return findings
}

const files = vueFiles(SOURCE)

describe('component templates', () => {
  it('take their text from the locale files', () => {
    const findings = files
      .filter((file) => !PENDING.has(relative(SOURCE, file)))
      .flatMap(scan)
      .map((finding) => `${finding.file}:${finding.line} ${finding.text}`)

    expect(findings).toEqual([])
  })

  it('lists only components that still have English text as pending', () => {
    const converted = Array.from(PENDING).filter((file) => scan(join(SOURCE, file)).length === 0)
    expect(converted).toEqual([])
  })

  it('flags text, attributes, and literals that read as words', () => {
    expect(readsAsWords('Sign out')).toBe(true)
    expect(readsAsWords('Saving…')).toBe(true)
    expect(readsAsWords('nav.signOut')).toBe(false)
    expect(readsAsWords('medium')).toBe(false)
    expect(literalsIn("submitting ? 'Creating account…' : $t('signUp.submit')")).toEqual(['Creating account…'])
    expect(literalsIn('`Up to $' + '{max} characters`')).toEqual(['Up to '])
  })

  it('reads SVG titles and v-text but not drawing paths or code', () => {
    const texts = (template: string) => scanSource(`<template>${template}</template>`, 'Example.vue').map((finding) => finding.text)

    expect(texts('<svg><title>Close menu</title><path d="M4 7h16" /></svg>')).toEqual(['Close menu'])
    expect(texts('<svg><title>{{ $t(\'nav.closeMenu\') }}</title></svg>')).toEqual([])
    expect(texts('<span v-text="\'Saved just now\'" />')).toEqual(['Saved just now'])
    expect(texts('<span v-text="$t(\'autosave.allSaved\')" />')).toEqual([])
    expect(texts('<p>Text <code>npm test</code></p>')).toEqual(['Text'])
  })
})
