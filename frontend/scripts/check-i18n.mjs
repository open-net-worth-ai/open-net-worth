#!/usr/bin/env node
// Finds interface text still written inline in the components, i.e. text that does not go
// through the i18n catalogs (src/i18n). Heuristic, AST-based (TypeScript compiler API):
//   1. JSX text:                       <p>Save changes</p>
//   2. text attributes given a string: placeholder="Search", aria-label={'Close'}
//   3. strings inside a JSX expression: {busy ? 'Saving…' : 'Save'}
//   4. text-named object properties:    { label: 'Dark', help: 'Applies to …' }
//   5. calls that show text:            toast('Saved'), setError('Could not …')
// A line that must stay as written (a brand, a code sample, a debug-only screen) carries
// `// i18n-ignore` on it or the line above; a whole dev-only file carries `/* i18n-ignore-file */`.
//
//   node scripts/check-i18n.mjs                 summary per file
//   node scripts/check-i18n.mjs --list src/x    every finding under src/x
//   node scripts/check-i18n.mjs --strict        exit 1 on any finding (CI)
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import ts from 'typescript'

const ROOT = new URL('../', import.meta.url).pathname
const args = process.argv.slice(2)
const strict = args.includes('--strict')
const list = args.includes('--list')
const json = args.includes('--json')
const scopes = args.filter((a) => !a.startsWith('--'))
const roots = scopes.length ? scopes : ['src']

const TEXT_ATTRS = new Set([
  'title',
  'placeholder',
  'aria-label',
  'aria-description',
  'aria-valuetext',
  'alt',
  'label',
  'help',
  'sub',
  'subtitle',
  'description',
  'tooltip',
  'tip',
  'hint',
  'heading',
  'caption',
  'message',
  'text',
  'emptyText',
  'emptyTitle',
  'emptyBody',
  'confirmLabel',
  'cancelLabel',
  'actionLabel',
  'submitLabel',
  'buttonLabel',
  'detail',
  'body',
  'note',
  'eyebrow',
  'kicker',
  'lede',
  'prompt',
  'header',
  'footer',
  'summary',
  'question',
  'cta',
  'ctaLabel',
  'badge',
  'loadingLabel',
  'errorText',
  'successText',
  'confirmText',
  'cancelText',
  'name',
])
const TEXT_PROPS = new Set([
  'label',
  'title',
  'description',
  'subtitle',
  'sub',
  'help',
  'hint',
  'placeholder',
  'tooltip',
  'tip',
  'heading',
  'caption',
  'message',
  'empty',
  'emptyText',
  'body',
  'detail',
  'note',
  'eyebrow',
  'lede',
  'cta',
  'ctaLabel',
  'confirmLabel',
  'cancelLabel',
  'actionLabel',
  'summary',
  'question',
  'prompt',
  'text',
  'blurb',
  'tagline',
  'explainer',
  'why',
  'reason',
  'hintText',
  'shortLabel',
  'longLabel',
  'verb',
  'noun',
  'title_',
  'header',
  'footer',
  'badge',
  'sublabel',
])
const TEXT_CALLS = new Set([
  'toast',
  'showToast',
  'pushToast',
  'notify',
  'setError',
  'setErr',
  'setMessage',
  'setMsg',
  'setStatus',
  'setNotice',
  'setHint',
  'setWarning',
  'setInfo',
  'alert',
  'confirm',
  'error',
  'success',
  'info',
  'warn',
  'warning',
  'setBanner',
  'setToast',
  'setFeedback',
  'setLabel',
])

function looksLikeText(raw) {
  const s = raw.trim()
  if (s.length < 2 || !/[A-Za-z]/.test(s)) return false
  if (/^(https?:|mailto:|\/|\.|#|data:|var\(|rgba?\(|calc\()/.test(s)) return false
  if (/^[a-z0-9]+([_.:/-][a-z0-9]+)*$/.test(s)) return false // ids, keys, class-ish, paths
  if (/^[A-Z0-9_]{1,6}$/.test(s)) return false // USD, ETF, OK-ish codes
  if (/^[a-z-]+( [a-z0-9-]+)*$/.test(s) && !/ /.test(s)) return false
  if (/^([a-z0-9-]+\s+)*[a-z0-9-]+$/.test(s) && /-/.test(s) && !/[A-Z]/.test(s)) return false // class lists
  if (/^[\w.-]+\.(tsx?|jsx?|css|json|md|svg|png|csv|pdf)$/.test(s)) return false
  if (/^\{.*\}$/.test(s)) return false
  return /\s/.test(s) || /^[A-Z]/.test(s) || /[…?!]$/.test(s)
}

function walk(dir, out) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) {
      if (['node_modules', 'i18n', '__tests__', '__testing__', 'fixtures'].includes(name)) continue
      walk(p, out)
    } else if (
      /\.(tsx|ts)$/.test(name) &&
      !/\.(test|spec|stories)\.tsx?$/.test(name) &&
      !name.endsWith('.d.ts') &&
      !/generated/.test(name)
    ) {
      out.push(p)
    }
  }
  return out
}

function ignoredLine(src, lines, pos) {
  const { line } = src.getLineAndCharacterOfPosition(pos)
  return /i18n-ignore/.test(lines[line] ?? '') || /i18n-ignore(?!-file)/.test(lines[line - 1] ?? '')
}

function propName(n) {
  if (!n) return ''
  if (ts.isIdentifier(n) || ts.isStringLiteral(n)) return n.text
  return ''
}

function scan(file) {
  const text = readFileSync(file, 'utf8')
  if (text.includes('i18n-ignore-file')) return []
  const kind = file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS
  const src = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, kind)
  const lines = text.split('\n')
  const found = []
  const add = (node, value, why) => {
    if (ignoredLine(src, lines, node.getStart(src))) return
    const { line } = src.getLineAndCharacterOfPosition(node.getStart(src))
    found.push({ line: line + 1, why, text: value.trim().replace(/\s+/g, ' ').slice(0, 90) })
  }
  const strOf = (n) => {
    if (!n) return null
    if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) return n.text
    if (ts.isTemplateExpression(n)) {
      return [n.head.text, ...n.templateSpans.map((s) => s.literal.text)].join(' ')
    }
    return null
  }
  const inJsxExpr = (n) => {
    for (let p = n.parent; p; p = p.parent) {
      if (ts.isJsxExpression(p)) return true
      if (ts.isCallExpression(p) || ts.isFunctionLike(p) || ts.isPropertyAssignment(p)) return false
      if (ts.isJsxAttribute(p) || ts.isVariableDeclaration(p)) return false
    }
    return false
  }
  const visit = (node) => {
    if (ts.isJsxText(node)) {
      if (
        looksLikeText(node.text) ||
        (/[A-Za-z]{2,}/.test(node.text.trim()) &&
          node.text.trim().length > 1 &&
          !/^[\s{}()[\]·•|/,.:;–—-]*$/.test(node.text))
      ) {
        if (/[A-Za-z]{2,}/.test(node.text)) add(node, node.text, 'jsx-text')
      }
    } else if (ts.isJsxAttribute(node)) {
      const name = node.name.getText(src)
      if (TEXT_ATTRS.has(name) && node.initializer) {
        const init = ts.isJsxExpression(node.initializer)
          ? node.initializer.expression
          : node.initializer
        const v = strOf(init)
        if (v && looksLikeText(v)) add(node, v, `attr:${name}`)
      }
    } else if (
      (ts.isStringLiteral(node) ||
        ts.isNoSubstitutionTemplateLiteral(node) ||
        ts.isTemplateExpression(node)) &&
      inJsxExpr(node)
    ) {
      const v = strOf(node)
      const parentIsAttr =
        node.parent &&
        ts.isJsxExpression(node.parent) &&
        node.parent.parent &&
        ts.isJsxAttribute(node.parent.parent)
      if (v && looksLikeText(v) && !parentIsAttr && /\s|^[A-Z]/.test(v.trim()))
        add(node, v, 'jsx-expr')
    } else if (ts.isPropertyAssignment(node) && TEXT_PROPS.has(propName(node.name))) {
      const v = strOf(node.initializer)
      if (v && looksLikeText(v)) add(node, v, `prop:${propName(node.name)}`)
    } else if (ts.isCallExpression(node)) {
      const callee = node.expression
      const name = ts.isIdentifier(callee)
        ? callee.text
        : ts.isPropertyAccessExpression(callee)
          ? callee.name.text
          : ''
      if (TEXT_CALLS.has(name)) {
        for (const a of node.arguments) {
          const v = strOf(a)
          if (v && looksLikeText(v)) add(a, v, `call:${name}`)
        }
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(src)
  return found
}

const files = roots.flatMap((r) => {
  const p = join(ROOT, r)
  return statSync(p).isDirectory() ? walk(p, []) : [p]
})
let total = 0
const per = []
for (const f of files) {
  const found = scan(f)
  if (!found.length) continue
  total += found.length
  per.push({ file: relative(ROOT, f), found })
}
per.sort((a, b) => b.found.length - a.found.length)
if (json) {
  console.log(JSON.stringify(per, null, 1))
} else if (list) {
  for (const { file, found } of per)
    for (const x of found) console.log(`${file}:${x.line}  [${x.why}]  ${x.text}`)
} else {
  for (const { file, found } of per) console.log(String(found.length).padStart(5), file)
}
console.error(`check-i18n: ${total} untranslated string(s) in ${per.length} file(s)`)
if (strict && total) process.exit(1)
