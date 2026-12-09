import { expect, test } from 'claude-code/testing'

import { inlineGuard } from './guard'
import { fixTex } from './tex'

const R = String.raw

test('bare TeX becomes inline $…$', () => {
  expect(fixTex('**F_{X_i}**：第 i 个输入')).toBe('**$F_{X_{i}}$**：第 i 个输入')
  expect(fixTex('F_{X_{i,j}} 是第 j 个输入')).toBe('$F_{X_{i,j}}$ 是第 j 个输入')
  expect(fixTex('输出 O^H 与 O^V')).toBe('输出 $O^H$ 与 $O^V$')
  expect(fixTex(R`X \in \mathbb{R}^{H\times W}`)).toBe(R`X $\in \mathbb{R}^{H\times W}$`)
})

test('delimiters the desktop does not draw are converted', () => {
  expect(fixTex('A：$$F_{X_i}$$ 与 $$O^H$$')).toBe('A：$F_{X_{i}}$ 与 $O^H$')
  expect(fixTex(R`设 \(a_i + b\) 为`)).toBe('设 $a_{i} + b$ 为')
  expect(fixTex(R`式：\[F_{X_i}\]`)).toBe('式：\n\n$$\nF_{X_{i}}\n$$\n\n')
  expect(fixTex('$$F_{X_i} = 1$$')).toBe('$$\nF_{X_{i}} = 1\n$$')
})

test('escaped punctuation inside inline math becomes named commands, with no trailing space', () => {
  expect(fixTex(R`范数 $\|x - \hat{x}\|_2^2$ 与 $|a_i|$`)).toBe(R`范数 $\Vert x - \hat{x}\Vert_{2}^2$ 与 $|a_{i}|$`)
  expect(fixTex(R`集合 \(\{x_i\}\)`)).toBe(R`集合 $\lbrace x_{i}\rbrace$`)
  expect(fixTex(R`那 4 张特征图 $\{f_i\}$：`)).toBe(R`那 4 张特征图 $\lbrace f_{i}\rbrace$：`)
  expect(fixTex(R`$\{a\}b$`)).toBe(R`$\lbrace a\rbrace b$`)
  expect(fixTex(R`换行 $a \\ b$`)).toBe(R`换行 $a \\ b$`)
})

test('math that reads like an ALL_CAPS name gets braced subscripts', () => {
  expect(fixTex('**2. $R_0$ … $R_N$ 是什么？**')).toBe('**2. $R_{0}$ … $R_{N}$ 是什么？**')
  expect(fixTex('| $RM_0$ | 原版 CLIP-IQA | $R_0$ |')).toBe('| $RM_{0}$ | 原版 CLIP-IQA | $R_{0}$ |')
  expect(fixTex('打分器 $RM_k$ 打出来')).toBe('打分器 $RM_{k}$ 打出来')
  expect(fixTex('loss = $-R_N$')).toBe('loss = $-R_{N}$')
  expect(fixTex(R`$a\_b$ 与 $x_{ij}$`)).toBe(R`$a\_b$ 与 $x_{ij}$`)
})

test('math the desktop guard refuses is reshaped to pass it', () => {
  // no TeX at all: an empty group marks it as a formula
  expect(fixTex('剩下 $[B, 1296, 1024]$。')).toBe('剩下 $[B, 1296, 1024]{}$。')
  expect(fixTex('值为 $2$')).toBe('值为 $2{}$')
  // four letters in a row read as prose: an empty group breaks the run
  expect(fixTex('损失 $Loss_{rec}$ 和 $Loss$')).toBe('损失 $Los{}s_{rec}$ 和 $Los{}s$')
  expect(fixTex('$softmax(x)$')).toBe('$sof{}tma{}x(x)$')
  // a body opening with ( that is not arithmetic: brackets as commands
  expect(fixTex('区间 $(a, b]$')).toBe(R`区间 $\lparen a, b\rbrack$`)
  // the guard refuses any #
  expect(fixTex(R`$\#$ 与 $\#1$`)).toBe(R`$\char35{}$ 与 $\char35{}1$`)
  // too long for inline, on a plain line: a block of its own
  const long = R`$\mathcal{L} = \lambda_1 \|x - \hat{x}\|_2^2 + \lambda_2 \mathrm{KL}(q(z|x) \| p(z))$`
  expect(fixTex('长式 ' + long + ' 结束')).toBe(
    '长式 \n\n$$\n' + R`\mathcal{L} = \lambda_{1} \Vert x - \hat{x}\Vert_{2}^2 + \lambda_{2} \mathrm{KL}(q(z|x) \Vert p(z))` + '\n$$\n\n 结束',
  )
  // … but not from a list item or a table row
  expect(fixTex('- 列表 ' + long)).not.toContain('\n$$')
  expect(fixTex('| a | ' + long + ' |')).not.toContain('\n$$')
})

test('neighbouring formulas join only across an operator', () => {
  expect(fixTex('$x_i^2$ $X_{ij}$ $W_Q$')).toBe('$x_{i}^2$ $X_{ij}$ $W_{Q}$')
  expect(fixTex('$a_i$ = $b_i$')).toBe('$a_{i} = b_{i}$')
})

test('a body over the inline limit drops the spaces math mode ignores', () => {
  // 62 characters as written, 60 once r = loses its spaces; CJK inside \text{} is fine
  const ratio = R`$r = \dfrac{\pi_\theta(\text{轨迹})}{\pi_{\text{old}}(\text{轨迹})}$`
  expect(fixTex('- **' + ratio + '**：现在')).toBe(R`- **$r=\dfrac{\pi_\theta(\text{轨迹})}{\pi_{\text{old}}(\text{轨迹})}$**：现在`)
  // a space ending a command before a letter, a control space and \text spaces stay
  const kept = R`$\alpha b + \beta\ c + \text{a b c d e f g h} + x_1 + x_2 + x_3 + y$`
  expect(fixTex('- ' + kept)).toBe(R`- $\alpha b+\beta\ c+\text{a b c d e f g h}+x_{1}+x_{2}+x_{3}+y$`)
  // short bodies keep their spaces
  expect(fixTex('$a = b$')).toBe('$a = b$')
})

test('every reshaped formula passes the guard', () => {
  for (const s of [R`$[B, 1296, 1024]$`, R`$\{f_i\}$`, '$R_N$', '$RM_0$', '$Loss$', '$(a, b]$', '$2$', R`$\|x\|_2$`]) {
    const out = fixTex('看 ' + s + ' 吧')
    const body = /\$([^$]+)\$/.exec(out)![1]
    expect(inlineGuard(body)).toBe(true)
  }
})

test('the guard port matches the app on known bodies', () => {
  for (const b of ['R_0', 'R_k', 'x', 'a + b', '(1, 2)', R`\{f_i\}`, R`\lbrace f_{i}\rbrace`, 'RM_{0}', '[B, 1296, 1024]{}'])
    expect(inlineGuard(b)).toBe(true)
  for (const b of ['R_N', 'RM_0', '[B, 1296, 1024]', R`\lbrace f_{i}\rbrace `, 'Loss', '2', '(a, b]', '50%', '中文', 'a,'])
    expect(inlineGuard(b)).toBe(false)
})

test('what the desktop already draws, and what is not math, is left alone', () => {
  const same = [
    '设 $F_{X_{i}}$ 为输入',
    '$$\nF = \\sum_k x_k\n$$',
    '```math\nF_{X_i}\n```',
    '```\nFC_H → O^H\n```',
    '用 `F_{X_i}` 表示',
    '打开 C:\\Users\\alpha\\times.txt',
    'max_len 和 foo_bar.py 和 FC_H',
    '花了 $5 和 $10',
    '[链接](https://x.y/a_{b}^c)',
    '$this is text$',
    '$中文$',
    R`$B \times C \times H \times W$`,
    '$(x+1)^2$ 与 $(1, 2)$',
  ]
  for (const s of same) expect(fixTex(s)).toBe(s)
})

test('code mode keeps TeX intact as code spans', () => {
  expect(fixTex('F_{X_i} 与 $a^2$', 'code')).toBe('`F_{X_i}` 与 `a^2`')
})
