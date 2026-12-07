// The desktop transcript's own test for inline $…$, ported from the app's
// markdown bundle (its `inlineGuard` for single-dollar math). A formula it
// refuses is drawn as plain text, dollars and all. Only the part that looks
// at the formula's body is ported: the checks on the characters around the
// dollars accept everything the transcript can hold.
//
// It refuses a body that:
//   - is empty, longer than 60 characters, or starts or ends with whitespace
//   - holds $ ` \( or \| \. \+ \* \? \0-9
//   - ends with an operator or an opening mark (-, +, *, =, <, >, /, ^, _, (, {, [, ,, :, ;, \)
//   - holds markdown or HTML (**, __, ~~, ](, <tag>), or @ # " && \\ and the like
//   - has unbalanced (), [] or {}
//   - starts with {, or with ( when it is not plain arithmetic
//   - shows no TeX at all: none of \ ^ { } = < > | ! +, and no x_i / X_i
//     with a lowercase or digit subscript (so R_N and RM_0 fail, R_0 passes)
//   - reads like prose: four letters in a row outside braces and not a
//     command name, two CJK characters, or a bare %
// unless the whole body is plain arithmetic (x, 2, a + b, (1, 2)).

export const MAX_INLINE = 60

const SIGNAL = /[\\^{}=<>|!+]/

export const hasSignal = (l: string) =>
  SIGNAL.test(l) ||
  /(?<![A-Za-z0-9_])(?:[a-z]_[A-Za-z0-9]|[A-Z]_[a-z0-9])(?![A-Za-z0-9_])|(?<![A-Za-z0-9_])[A-Za-z]_\{/.test(l)

const NUM = String.raw`-?(?:\d+(?:[.,]\d+)*[a-z]{0,2}|[a-z])[!']*`
const OP = String.raw`(?: ?[-+*/:] ?|, )`
const TERM = `(?:${NUM}|\\(${NUM}(?:${OP}${NUM})*\\))`
const ARITH = new RegExp(`^${TERM}(?:(?:${OP}|(?=\\())${TERM})*$`, 'i')

export const isArith = (l: string) => (l.length === 1 ? /[A-Za-z]/.test(l) : !/^\d/.test(l) && ARITH.test(l))

// Text outside braces, with braces and their contents blanked; a command's
// backslash and first letter kept so its name never reads as a word.
export const outsideBraces = (e: string) => {
  let depth = 0
  let out = ''
  for (let i = 0; i < e.length; i++) {
    const c = e[i]
    if (c === '\\') {
      out += depth === 0 ? e.slice(i, i + 2) : '  '
      i++
      continue
    }
    if (c === '{') depth++
    else if (c === '}' && depth > 0) depth--
    else if (depth === 0) {
      out += c
      continue
    }
    out += ' '
  }
  return out
}

export const CJK = /[\p{scx=Han}\p{scx=Hiragana}\p{scx=Katakana}\p{scx=Hangul}]/u

export const readsAsProse = (l: string) =>
  /(?<![\\\p{L}])\p{L}{4}|[\p{scx=Han}\p{scx=Hiragana}\p{scx=Katakana}\p{scx=Hangul}]{2}|(?<!\\)%/u.test(outsideBraces(l))

export const unbalanced = (e: string) => {
  let round = 0
  let curly = 0
  let bars = 0
  for (let i = 0; i < e.length; i++) {
    const c = e[i]
    if (c === '\\') i++
    else if (c === '(' || c === '[') round++
    else if ((c === ')' || c === ']') && --round < 0) return true
    else if (c === '{') curly++
    else if (c === '}' && --curly < 0) return true
    else if (c === '|') bars++
  }
  return round !== 0 || curly !== 0 || (bars % 2 === 1 && e.endsWith('|'))
}

const forbidden = (e: string) => e.includes('$') || e.includes('`') || e.includes('\\(') || /\\[|.+*?0-9]/.test(e)

export function inlineGuard(l: string): boolean {
  if (
    l === '' ||
    l.length > MAX_INLINE ||
    /^\s|\s$/.test(l) ||
    forbidden(l) ||
    /(?:(?<![_^])[-+*]|[=<>/^_({[,:;\\])$/.test(l) ||
    /[=!]~|&&|[@#"]|\\\\|(?:^|[\s(=,])'|[\s'"(/[=,;]\^(?!\{)|(?:^|[\s({|&])!$/.test(l) ||
    /\*\*|__|~~|\]\(|<\/?[A-Za-z][A-Za-z0-9-]*(?:\s[^<>]*)?\/?>|<[!?]/.test(l) ||
    unbalanced(l)
  )
    return false
  const arith = isArith(l)
  if (l[0] === '{' || (l[0] === '(' && !arith && !/\\[a-zA-Z]|\^/.test(l))) return false
  return arith || (hasSignal(l) && /[A-Za-z0-9\\]/.test(l) && !readsAsProse(l))
}
