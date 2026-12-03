import { expect, test } from 'claude-code/testing'

import { fixTex } from './tex'

test('bare TeX becomes inline $…$', () => {
  expect(fixTex('**F_{X_i}**：第 i 个输入')).toBe('**$F_{X_i}$**：第 i 个输入')
  expect(fixTex('F_{X_{i,j}} 是第 j 个输入')).toBe('$F_{X_{i,j}}$ 是第 j 个输入')
  expect(fixTex('输出 O^H 与 O^V')).toBe('输出 $O^H$ 与 $O^V$')
  expect(fixTex('X \\in \\mathbb{R}^{H\\times W}')).toBe('X $\\in \\mathbb{R}^{H\\times W}$')
})

test('delimiters the desktop does not draw are converted', () => {
  expect(fixTex('A：$$F_{X_i}$$ 与 $$O^H$$')).toBe('A：$F_{X_i}$ 与 $O^H$')
  expect(fixTex('设 \\(a_i + b\\) 为')).toBe('设 $a_i + b$ 为')
  expect(fixTex('式：\\[F_{X_i}\\]')).toBe('式：\n\n$$\nF_{X_i}\n$$\n\n')
  expect(fixTex('$$F_{X_i} = 1$$')).toBe('$$\nF_{X_i} = 1\n$$')
})

test('escaped punctuation inside inline math becomes named commands', () => {
  expect(fixTex('范数 $\\|x - \\hat{x}\\|_2^2$ 与 $|a_i|$')).toBe('范数 $\\Vert x - \\hat{x}\\Vert _2^2$ 与 $|a_i|$')
  expect(fixTex('集合 \\(\\{x_i\\}\\)')).toBe('集合 $\\lbrace x_i\\rbrace $')
  expect(fixTex('换行 $a \\\\ b$')).toBe('换行 $a \\\\ b$')
})

test('what the desktop already draws is left alone', () => {
  const same = [
    '设 $F_{X_i}$ 为输入',
    '$$\nF = \\sum_k x_k\n$$',
    '```math\nF_{X_i}\n```',
    '```\nFC_H → O^H\n```',
    '用 `F_{X_i}` 表示',
    '打开 C:\\Users\\alpha\\times.txt',
    'max_len 和 foo_bar.py 和 FC_H',
    '花了 $5 和 $10',
    '[链接](https://x.y/a_{b}^c)',
  ]
  for (const s of same) expect(fixTex(s)).toBe(s)
})

test('code mode keeps TeX intact as code spans', () => {
  expect(fixTex('F_{X_i} 与 $a^2$', 'code')).toBe('`F_{X_i}` 与 `a^2`')
})
