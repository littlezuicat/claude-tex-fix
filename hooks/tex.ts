// Normalise TeX in a markdown reply so the transcript draws it as math.
//
// Root cause: replies sometimes carry TeX with no delimiters (F_{X_{i,j}}),
// or with delimiters the desktop transcript does not read as math. The
// markdown parser then treats `_…_` as emphasis and eats the underscores.
//
// What the desktop Code transcript draws as math (checked on screen):
//   inline  $…$                      yes
//   display $$ on its own lines $$   yes      (also ```math fences)
//   inline  $$…$$, \(…\), \[…\]      no: drawn as text, underscores eaten
// So inline TeX becomes $…$ and display TeX a $$ block on its own lines.
//
// mode 'math': the forms above (surfaces with KaTeX).
// mode 'code': wrap in `…` (surfaces without math: keeps the text intact).

import { CJK, MAX_INLINE, hasSignal, inlineGuard, isArith, outsideBraces, readsAsProse, unbalanced } from './guard'

export type Mode = 'math' | 'code'

const CMDS = [
  // greek
  'alpha', 'beta', 'gamma', 'delta', 'epsilon', 'varepsilon', 'zeta', 'eta', 'theta', 'vartheta',
  'iota', 'kappa', 'lambda', 'mu', 'nu', 'xi', 'pi', 'varpi', 'rho', 'varrho', 'sigma', 'varsigma',
  'tau', 'upsilon', 'phi', 'varphi', 'chi', 'psi', 'omega',
  'Gamma', 'Delta', 'Theta', 'Lambda', 'Xi', 'Pi', 'Sigma', 'Upsilon', 'Phi', 'Psi', 'Omega',
  // operators and relations
  'times', 'cdot', 'odot', 'oplus', 'otimes', 'circ', 'ast', 'star', 'div', 'pm', 'mp',
  'in', 'notin', 'subset', 'subseteq', 'supset', 'supseteq', 'cup', 'cap', 'setminus',
  'sum', 'prod', 'int', 'oint', 'partial', 'nabla', 'infty',
  'approx', 'sim', 'simeq', 'equiv', 'propto', 'neq', 'ne', 'le', 'leq', 'ge', 'geq', 'll', 'gg',
  'to', 'rightarrow', 'leftarrow', 'Rightarrow', 'Leftarrow', 'leftrightarrow', 'mapsto', 'gets',
  'ldots', 'cdots', 'dots', 'vdots', 'ddots', 'prime', 'top', 'intercal', 'forall', 'exists',
  'langle', 'rangle', 'lVert', 'rVert', 'Vert', 'vert', 'lfloor', 'rfloor', 'lceil', 'rceil',
  'left', 'right', 'big', 'Big',
  // functions
  'log', 'ln', 'exp', 'max', 'min', 'arg', 'sup', 'inf', 'lim', 'sin', 'cos', 'tanh', 'det',
  'argmax', 'argmin',
  // with arguments
  'frac', 'dfrac', 'tfrac', 'sqrt', 'mathbb', 'mathcal', 'mathbf', 'mathrm', 'mathit', 'mathsf',
  'mathtt', 'boldsymbol', 'bm', 'text', 'textbf', 'operatorname',
  'hat', 'widehat', 'tilde', 'widetilde', 'bar', 'overline', 'underline', 'vec', 'dot', 'ddot',
]

const BR = String.raw`\{(?:[^{}\n]|\{(?:[^{}\n]|\{[^{}\n]*\})*\})*\}`
const CMD = String.raw`\\(?:${CMDS.join('|')})(?![A-Za-z])(?:${BR})*`
const BASE = String.raw`(?:${CMD}|[A-Za-z][A-Za-z0-9]{0,3}|\d+(?:\.\d+)?)`
const SCRIPT = String.raw`[_^](?:${BR}|${CMD}|[A-Za-z0-9])`
const ATOM = String.raw`${BASE}(?:'|${SCRIPT})*`

// One pass over plain text, alternatives tried left to right at each spot.
const PIECE = new RegExp(
  [
    String.raw`^[ \t]*\$\$([^$\n]+)\$\$[ \t]*$`, // 1: $$ … $$ alone on a line
    String.raw`\$\$([^$\n]+?)\$\$`, // 2: $$ … $$ inline
    String.raw`\\\(([\s\S]+?)\\\)`, // 3: \( … \)
    String.raw`\\\[([\s\S]+?)\\\]`, // 4: \[ … \]
    String.raw`(?<![\\$\w])\$(?!\s)([^$\n]*?[^\s$\\])\$(?![\d$])`, // 5: $ … $
    String.raw`(?<![A-Za-z0-9\\/:.\-_])(${ATOM})(?![A-Za-z0-9_{]|\.[A-Za-z0-9])`, // 6: bare
  ].join('|'),
  'gm',
)

// Text that must stay as written: code spans, $$ blocks over several lines,
// link targets, URLs.
const KEEP = /(`+)[\s\S]*?\1(?!`)|^[ \t]*\$\$[ \t]*\n[\s\S]*?\n[ \t]*\$\$[ \t]*$|\]\([^)\n]*\)|<https?:[^>\n]*>|https?:\/\/[^\s)>\]]+/gm

const FENCE = /^ {0,3}(`{3,}|~{3,})/

const texish = (s: string) => /[\\_^{}]/.test(s)

// A bare token is TeX only when it says so: a command, braces after _ or ^,
// a ^ at all, or one letter with a subscript (x_i). Snake_case stays text.
const bareIsTex = (s: string) =>
  /\\[A-Za-z]/.test(s) || /[_^]\{/.test(s) || s.includes('^') || /^[A-Za-z]'*_[A-Za-z0-9]$/.test(s)

// Inside inline math the markdown parser still reads \| \{ \} as escaped
// punctuation and then drops the whole formula (seen with $\|x\|_2$).
// KaTeX's named forms mean the same and carry no escape.
// A command name takes a space after it only when a letter follows: the
// transcript refuses inline math that ends in whitespace ($\rbrace $).
const command = (name: string, next: string | undefined) => name + (/[A-Za-z]/.test(next ?? '') ? ' ' : '')

const NAMED: Record<string, string> = { '|': '\\Vert', '{': '\\lbrace', '}': '\\rbrace' }

const unescape = (tex: string) =>
  tex.replace(/(?<!\\)\\([|{}])/g, (_, c: string, at: number, s: string) => command(NAMED[c], s[at + 2]))

// The desktop renderer refuses inline math that reads like an ALL_CAPS
// variable name ($RM_0$, $R_N$ drawn as text while $R_0$, $R_k$ render).
// Bracing one-character subscripts (RM_0 → RM_{0}) draws the same in KaTeX
// and no longer looks like a name. \_ (a literal underscore) is left alone.
const braceSubs = (tex: string) => tex.replace(/(?<!\\)_([A-Za-z0-9])(?![A-Za-z0-9])/g, '_{$1}')

const mathBody = (tex: string) => braceSubs(unescape(tex))

// Runs of four or more letters outside braces read as prose to the guard:
// an empty group every three letters (Loss → Los{}s) draws the same.
function splitWords(tex: string): string {
  let out = ''
  let depth = 0
  let run = 0
  for (let i = 0; i < tex.length; i++) {
    const c = tex[i]
    if (c === '\\') {
      const name = /^\\(?:[A-Za-z]+|.)/.exec(tex.slice(i))![0]
      out += name
      i += name.length - 1
      run = 0
      continue
    }
    if (c === '{') depth++
    else if (c === '}' && depth > 0) depth--
    if (depth === 0 && /\p{L}/u.test(c)) {
      if (run === 3) {
        out += '{}'
        run = 0
      }
      run++
    } else run = 0
    out += c
  }
  return out
}

// Brackets as commands, so an interval like [0, 1) or a body that opens
// with ( passes the guard's bracket checks; KaTeX draws them the same.
const BRACKET: Record<string, string> = { '(': '\\lparen', ')': '\\rparen', '[': '\\lbrack', ']': '\\rbrack' }

const bracketsToCommands = (tex: string) =>
  tex.replace(/(?<!\\(?:left|right|[bB]ig+[lr]?)\s*)(?<!\\)[()[\]]/g, (c: string, at: number, s: string) =>
    command(BRACKET[c], s[at + 1]),
  )

// Spaces in math mode draw nothing, so a body over the inline limit drops
// them. Kept: a space that ends a command name before a letter (\alpha b),
// a control space (\ ), and every space inside \text{…} and its kin.
const TEXT_CMD = /\\(?:text(?:bf|it|rm|sf|tt|up|normal)?|mbox|hbox)\s*$/

function compact(tex: string): string {
  let out = ''
  const textGroup: boolean[] = []
  const inText = () => textGroup.includes(true)
  for (let i = 0; i < tex.length; i++) {
    const c = tex[i]
    if (c === '\\') {
      out += tex.slice(i, i + 2)
      i++
      continue
    }
    if (c === '{') textGroup.push(TEXT_CMD.test(out))
    else if (c === '}') textGroup.pop()
    if (/\s/.test(c) && !inText()) {
      let j = i
      while (j + 1 < tex.length && /\s/.test(tex[j + 1])) j++
      if (/\\[A-Za-z]+$/.test(out) && /[A-Za-z]/.test(tex[j + 1] ?? '')) out += ' '
      i = j
      continue
    }
    out += c
  }
  return out
}

// Inline math the desktop would draw as text, reshaped so it draws as math.
// Each step changes the source only, never what KaTeX draws. Prose ($this is
// text$), CJK outside \text{…} and anything still refused after the steps
// are left as they came.
function passInline(tex: string): string {
  const body = mathBody(tex.trim())
  const bare = outsideBraces(body)
  if (inlineGuard(body) || CJK.test(bare) || /(?<![\\\p{L}])\p{L}{2,}\s+\p{L}{2,}/u.test(bare)) return body
  let s = body.length > MAX_INLINE ? compact(body) : body
  if (readsAsProse(s)) s = splitWords(s)
  // the guard refuses any #: \char35 is the same glyph, {} ends its number
  s = s.replace(/(?<!\\)\\#/g, '\\char35{}')
  if (unbalanced(s) || s[0] === '(') s = bracketsToCommands(s)
  if (!hasSignal(s) && !isArith(s)) s += '{}'
  return inlineGuard(s) ? s : body
}

const wrap = (tex: string, mode: Mode, display = false) => {
  const body = tex.trim()
  if (mode === 'code') return body.includes('`') ? tex : '`' + body + '`'
  return display ? `\n\n$$\n${mathBody(body)}\n$$\n\n` : `$${passInline(body)}$`
}

// A formula too long for inline math moves to a block of its own, but only
// from a plain paragraph line: a block would break a table row or a list.
const plainLine = (s: string, at: number) => {
  const head = s.slice(s.lastIndexOf('\n', at - 1) + 1, at)
  return !/^\s|^(?:[|>#]|[-*+]\s|\d+[.)]\s)/.test(head) && !head.includes('|')
}

// $a$ = $b$ → $a = b$, and $\in$ $\mathbb{R}$ → $\in \mathbb{R}$, so a
// formula broken by an operator reads as one. Some operator is required,
// between the two or at their facing ends: $x$ $y$ are two formulas, and
// joining them changes the meaning and can push the body past the limit.
const OP = String.raw`(?:[=+\-×·∈<>≤≥]|\\(?:in|times|cdot|le|ge|leq|geq|to|approx)(?![A-Za-z]))`
const JOIN = new RegExp(
  String.raw`(?<![\\$\w])\$([^\s$][^$\n]*?)\$([ \t]*(${OP})?[ \t]*)\$([^$\n]*?[^\s$])\$(?![\d$])`,
  'g',
)
const ENDS_IN_OP = new RegExp(`${OP}$`)
const STARTS_WITH_OP = new RegExp(`^${OP}`)

const joinMath = (s: string) => {
  for (let i = 0; i < 50; i++) {
    const next = s.replace(JOIN, (whole, a: string, sep: string, op: string | undefined, b: string) =>
      op !== undefined || ENDS_IN_OP.test(a) || STARTS_WITH_OP.test(b) ? `$${a}${sep}${b}$` : whole,
    )
    if (next === s) return s
    s = next
  }
  return s
}

function plain(text: string, mode: Mode): string {
  let touched = false
  const out = text.replace(PIECE, (whole, line, dd, paren, bracket, dollar, bare, at: number, src: string) => {
    const to = (s: string) => ((touched ||= s !== whole), s)
    if (line !== undefined) return to(wrap(line, mode, true).trim())
    if (dd !== undefined) return to(wrap(dd, mode))
    if (paren !== undefined) return texish(paren) || /[=+]/.test(paren) ? to(wrap(paren, mode)) : whole
    if (bracket !== undefined) return texish(bracket) || /[=+]/.test(bracket) ? to(wrap(bracket, mode, true)) : whole
    if (dollar !== undefined) {
      if (mode === 'code') return texish(dollar) ? to(wrap(dollar, mode)) : whole
      const fixed = passInline(dollar)
      if (!inlineGuard(fixed) && fixed.length > MAX_INLINE && plainLine(src, at)) return to(wrap(dollar, mode, true))
      return fixed === dollar ? whole : to(`$${fixed}$`)
    }
    if (bare !== undefined) return bareIsTex(bare) ? to(wrap(bare, mode)) : whole
    return whole
  })
  return mode === 'math' && touched ? joinMath(out) : out
}

function prose(text: string, mode: Mode): string {
  let out = ''
  let last = 0
  for (const m of text.matchAll(KEEP)) {
    out += plain(text.slice(last, m.index), mode) + m[0]
    last = m.index! + m[0].length
  }
  return out + plain(text.slice(last), mode)
}

export function fixTex(text: string, mode: Mode = 'math'): string {
  if (!/[\\_^$]/.test(text)) return text
  const lines = text.split('\n')
  const out: string[] = []
  let chunk: string[] = []
  let fence: string | null = null
  const flush = () => {
    if (chunk.length) out.push(prose(chunk.join('\n'), mode))
    chunk = []
  }
  for (const line of lines) {
    const mark = line.match(FENCE)?.[1]
    if (fence === null && mark !== undefined) {
      flush()
      fence = mark
      out.push(line)
    } else if (fence !== null) {
      out.push(line)
      if (mark !== undefined && mark[0] === fence[0] && mark.length >= fence.length && line.trim() === mark) fence = null
    } else {
      chunk.push(line)
    }
  }
  flush()
  return out.join('\n')
}
