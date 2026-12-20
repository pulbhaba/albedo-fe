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
const LOCALE_KEY = /^[a-z][\w-]*(\.[\w-]+)+\.?$/
const STRING_LITERAL = /'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"|`((?:[^`\\$]|\\.|\$(?!\{))*)(?:`|\$\{)/g

// Text that is the same in every language.
const ALLOWED_TEXT = new Set<string>(['https://…'])

/**
 * Components not localised yet. Each pull request of the localisation work
 * removes the files it converts; the list must end empty.
 */
const PENDING = new Set<string>([])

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

/**
 * State that holds a `Message` (or text that may be one) must be shown with
 * `translate()`, or the page prints the object. Declarations are found by
 * their type: `ref<Text>`, `reactive<Record<string, Text>>`, `ref<Message |
 * null>`, error maps such as `ref<ProfileErrors>`, and notice objects with a
 * `text: Text` field. A heuristic over the script text.
 */
const MESSAGE_STATE = /const (\w+) = (?:ref|reactive|computed)<([^\n]*)>\(/g
const MESSAGE_TYPE = /\b(Text|Message|\w+Errors)\b/

function messageStateNames (script: string): string[] {
  const names: string[] = []
  const pattern = new RegExp(MESSAGE_STATE.source, 'g')
  let match: RegExpExecArray | null
  while ((match = pattern.exec(script)) !== null) {
    if (MESSAGE_TYPE.test(match[2])) names.push(match[1])
  }
  return names
}

function untranslatedMessages (source: string, name: string): Finding[] {
  const { descriptor } = parse(source, { filename: name })
  const script = (descriptor.scriptSetup?.content ?? '') + (descriptor.script?.content ?? '')
  const names = messageStateNames(script).concat(/defineProps<[\s\S]*?\b(\w+)\?*: (?:Text|Message)\b/.exec(script)?.[1] ?? [])
  const root = descriptor.template?.ast as AstNode | undefined
  const findings: Finding[] = []

  if (!root || !names.length) return findings

  const shown = (expression: string): boolean => names.some((state) => {
    const usage = new RegExp(`(^|[^\\w.'])${state}\\b`)
    // Every use of the state must sit inside translate( … ) or be a condition.
    return usage.test(expression.replace(/translate\((?:[^()]|\([^()]*\))*\)/g, ''))
  })

  function visit (node: AstNode): void {
    if (node.type === 5 && typeof node.content === 'object' && shown(node.content.content ?? '')) {
      findings.push({ file: name, line: node.loc.start.line, text: `{{ ${node.content.content} }}` })
    }

    for (const prop of node.props ?? []) {
      const target = prop.arg?.content ?? ''
      if (prop.type === 7 && prop.name === 'bind' && (TEXT_ATTRIBUTE.test(target) || target === 'error') && shown(prop.exp?.content ?? '')) {
        findings.push({ file: name, line: prop.loc.start.line, text: `:${target}="${prop.exp?.content}"` })
      }
    }

    node.children?.forEach(visit)
  }

  visit(root)
  return findings
}

/**
 * Sentence-like literals in TypeScript: `.ts` modules and `<script>` blocks.
 * A literal is flagged when it starts with a capitalised word and has at
 * least two words ("Could not load"). Errors thrown for code (`new Error`,
 * `super`) and comments are skipped.
 */
const SCRIPT_LITERAL = /'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\]|\\.)*)`/g

/**
 * Text that is not shown to users: values sent to the services (request
 * reasons, the service's default chapter title), auth headers, and CSS.
 */
const SCRIPT_ALLOWED = new Set<string>([
  'Requested writer access from the Become a writer page.',
  'Approved from promotion queue.',
  'Rejected from promotion queue.',
  'Untitled chapter',
  // Authorization headers (written with `$` + `{` so lint does not take them for templates).
  'Bearer $' + '{accessToken}',
  'Bearer $' + '{authStore.accessToken}',
  'Georgia, Cambria, "Times New Roman", Times, serif',
  // Identifiers that look like words: route names, keyboard keys, and parts of
  // message keys (`moderation.summary.takenDown${'$'}{variant}`).
  'Account', 'Forbidden', 'Home', 'Library', 'Login', 'Novel', 'Novels', 'Writing',
  'Backspace', 'Escape',
  'By', 'On'
])

function scriptFiles (directory: string): string[] {
  return readdirSync(directory).flatMap((name) => {
    const path = join(directory, name)
    if (statSync(path).isDirectory()) return name === 'i18n' ? [] : scriptFiles(path)
    return /\.(ts|vue)$/.test(name) && !name.endsWith('.test.ts') ? [path] : []
  })
}

/** Script code with the file line it starts on: the whole `.ts` file, or each `<script>` block of a `.vue` file. */
interface ScriptBlock { content: string, firstLine: number }

function scriptBlocks (file: string): ScriptBlock[] {
  const source = readFileSync(file, 'utf8')
  if (!file.endsWith('.vue')) return [{ content: source, firstLine: 1 }]
  const { descriptor } = parse(source, { filename: file })
  return [descriptor.script, descriptor.scriptSetup]
    .filter((block): block is NonNullable<typeof block> => Boolean(block))
    .map((block) => ({ content: block.content, firstLine: block.loc.start.line }))
}

// Built with RegExp so the ES5 TypeScript target accepts the `u` flag.
/* eslint-disable prefer-regex-literals */
/** A capitalised first word, letters or apostrophes ("A", "Couldn't"), then a space or comma. */
const SENTENCE_START = new RegExp("^\\p{Lu}[\\p{L}']*[ ,]", 'u')
/**
 * One capitalised word, such as a label ("Enabled"). Upper case after the
 * first letter (`PENDING`, `ArrowLeft`) reads as an identifier, not a word.
 */
const CAPITALISED_WORD = new RegExp("^\\p{Lu}[\\p{Ll}']+$", 'u')
/* eslint-enable prefer-regex-literals */

/** True when the literal at `index` of `line` is the argument of `new Error(` or `super(`, text for code only. */
function isThrownMessage (line: string, index: number): boolean {
  return /(?:new \w*Error|super)\(\s*$/.test(line.slice(0, index))
}

function sentenceLiterals (source: string, name: string, firstLine = 1): Finding[] {
  const findings: Finding[] = []

  source.split('\n').forEach((line, index) => {
    const code = line.trim()
    if (/^(\/\/|\*|\/\*|import )/.test(code)) return

    const pattern = new RegExp(SCRIPT_LITERAL.source, 'g')
    let match: RegExpExecArray | null
    while ((match = pattern.exec(line)) !== null) {
      const value = match[1] ?? match[2] ?? match[3] ?? ''
      const userFacing = SENTENCE_START.test(value) || CAPITALISED_WORD.test(value)
      if (userFacing && !SCRIPT_ALLOWED.has(value) && !isThrownMessage(line, match.index)) {
        findings.push({ file: name, line: firstLine + index, text: value })
      }
    }
  })

  return findings
}

describe('component templates', () => {
  it('take their text from the locale files', () => {
    const findings = files
      .filter((file) => !PENDING.has(relative(SOURCE, file)))
      .flatMap(scan)
      .map((finding) => `${finding.file}:${finding.line} ${finding.text}`)

    expect(findings).toEqual([])
  })

  it('shows kept messages through translate()', () => {
    const findings = files
      .flatMap((file) => untranslatedMessages(readFileSync(file, 'utf8'), relative(SOURCE, file)))
      .map((finding) => `${finding.file}:${finding.line} ${finding.text}`)

    expect(findings).toEqual([])
  })

  it('keeps sentences out of TypeScript modules and component scripts', () => {
    const findings = scriptFiles(SOURCE)
      .flatMap((file) => scriptBlocks(file).flatMap((block) => sentenceLiterals(block.content, relative(SOURCE, file), block.firstLine)))
      .map((finding) => `${finding.file}:${finding.line} ${finding.text}`)

    expect(findings).toEqual([])
  })

  it('finds a message shown without translate()', () => {
    const component = (template: string) => `<template>${template}</template>
<script setup lang="ts">
const loadError = ref<Text>('')
const notice = ref<{ tone: string, text: Text } | null>(null)
const errors = ref<ProfileErrors>({})
</script>`
    const texts = (template: string) => untranslatedMessages(component(template), 'Example.vue').map((finding) => finding.text)

    expect(texts('<p>{{ loadError }}</p>')).toEqual(['{{ loadError }}'])
    expect(texts('<p>{{ forbidden ? $t(\'x.y\') : loadError }}</p>')).toHaveLength(1)
    expect(texts('<p>{{ notice.text }}</p>')).toEqual(['{{ notice.text }}'])
    expect(texts('<Field :error="errors.title" />')).toEqual([':error="errors.title"'])
    expect(texts('<p v-if="loadError">{{ translate(loadError) }}</p>')).toEqual([])
    expect(texts('<p>{{ forbidden ? $t(\'x.y\') : translate(loadError) }}</p>')).toEqual([])
    expect(texts('<Field :error="translate(errors.title)" />')).toEqual([])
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

  it('flags sentence-like literals in scripts but not keys, comments, or thrown errors', () => {
    const texts = (source: string) => sentenceLiterals(source, 'example.ts').map((finding) => finding.text)

    expect(texts("errors.title = 'Enter a title.'")).toEqual(['Enter a title.'])
    expect(texts("errors.title = msg('novelForm.errors.titleRequired')")).toEqual([])
    expect(texts("throw new Error('No refresh token available')")).toEqual([])
    expect(texts("throw new Error('x'); notice.value = 'Saved again.'")).toEqual(['Saved again.'])
    expect(texts("// 'Shown to readers'")).toEqual([])
    expect(texts("const tone = 'success'")).toEqual([])
    expect(texts("label: 'Enabled'")).toEqual(['Enabled'])
    expect(texts("message.value = 'A genre was added.'")).toEqual(['A genre was added.'])
    expect(texts('message.value = "Couldn\'t add the genre."')).toEqual(["Couldn't add the genre."])
    expect(sentenceLiterals("\nconst a = 'Retire this genre now'", 'Example.vue', 166)[0].line).toBe(167)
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
