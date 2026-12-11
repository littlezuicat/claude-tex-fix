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

test('a formula glued to ASCII the guard refuses gets an invisible word joiner', () => {
  const J = '⁠'
  expect(fixTex('这就是 "$I_{syn}$"的原因。')).toBe(`这就是 "${J}$I_{syn}$${J}"的原因。`)
  expect(fixTex("定义:$x_i$, 以及 '$a$'")).toBe(`定义:${J}$x_{i}$, 以及 '${J}$a$${J}'`)
  expect(fixTex('函数 $f$(x) 和第 $k$th 项')).toBe(`函数 $f$${J}(x) 和第 $k$${J}th 项`)
  // CJK quotes, spaces and punctuation the guard accepts get nothing
  expect(fixTex('这就是“$I_{syn}$”的原因，$x$。')).toBe('这就是“$I_{syn}$”的原因，$x$。')
  // a letter glued to the opening $ is not math
  expect(fixTex('价格 US$5 和 $10')).toBe('价格 US$5 和 $10')
})

test('a matrix row break \\\\ becomes \\cr inline', () => {
  expect(fixTex(R`矩阵 $\begin{bmatrix}5&0\\0&0\end{bmatrix}$ 的秩`)).toBe(R`矩阵 $\begin{bmatrix}5&0\cr0&0\end{bmatrix}$ 的秩`)
  expect(fixTex(R`$\begin{cases}a\\b\end{cases}$`)).toBe(R`$\begin{cases}a\cr b\end{cases}$`)
})

test('a long formula in a list item becomes a $$ block indented under the item', () => {
  const long = R`\mathcal{L} = \lambda_1 \|x - \hat{x}\|_2^2 + \lambda_2 \mathrm{KL}(q(z|x) \| p(z))`
  const out = R`\mathcal{L} = \lambda_{1} \Vert x - \hat{x}\Vert_{2}^2 + \lambda_{2} \mathrm{KL}(q(z|x) \Vert p(z))`
  // at the end of the line
  expect(fixTex('- 损失：$' + long + '$')).toBe('- 损失：\n\n  $$\n  ' + out + '\n  $$')
  // with text after it, which carries on in the item
  expect(fixTex('1. 损失 $' + long + '$ 结束\n2. 下一项')).toBe('1. 损失 \n\n   $$\n   ' + out + '\n   $$\n\n    结束\n2. 下一项')
  // right after a bare marker the block opens on the next line
  expect(fixTex('- $' + long + '$')).toBe('- \n  $$\n  ' + out + '\n  $$')
  // a nested item
  expect(fixTex('  - 子项 $' + long + '$')).toBe('  - 子项 \n\n    $$\n    ' + out + '\n    $$')
})

test('emphasis around nothing but a long formula goes, so it becomes a block', () => {
  const long = R`\mathcal{L} = \lambda_1 \|x - \hat{x}\|_2^2 + \lambda_2 \mathrm{KL}(q(z|x) \| p(z))`
  const out = R`\mathcal{L} = \lambda_{1} \Vert x - \hat{x}\Vert_{2}^2 + \lambda_{2} \mathrm{KL}(q(z|x) \Vert p(z))`
  expect(fixTex('- 加粗：**$' + long + '$**')).toBe('- 加粗：\n\n  $$\n  ' + out + '\n  $$')
  expect(fixTex('段落 *$' + long + '$* 结束')).toBe('段落 \n\n$$\n' + out + '\n$$\n\n 结束')
  // short formulas keep their emphasis
  expect(fixTex('**$x_i$**')).toBe('**$x_{i}$**')
})

test('a long formula a block would break shows its TeX as code', () => {
  const long = R`\mathcal{L} = \lambda_1 \|x - \hat{x}\|_2^2 + \lambda_2 \mathrm{KL}(q(z|x) \| p(z))`
  // inside emphasis that holds more than the formula
  expect(fixTex('- **说明 $' + long + '$**：')).toBe('- **说明 `' + long + '`**：')
  expect(fixTex('- **说明 $' + long + '$ 之后**')).toBe('- **说明 `' + long + '` 之后**')
  // in a table cell, bars escaped so the cell holds
  expect(fixTex('| a | $' + long + '$ |')).toBe('| a | `' + long.replace(/\|/g, '\\|') + '` |')
})

test('a bar inside a formula in a table row becomes \\vert, so the cell holds', () => {
  expect(fixTex('| 条件概率 | $p(y|x)$ |')).toBe(R`| 条件概率 | $p(y\vert x)$ |`)
  expect(fixTex('| 绝对值 | $|a - b|$ |')).toBe(R`| 绝对值 | $\vert a - b\vert$ |`)
  expect(fixTex(R`| 范数 | $\|x\|_2$ |`)).toBe(R`| 范数 | $\Vert x\Vert_{2}$ |`)
  // outside a table a bar stays a bar
  expect(fixTex('$p(y|x)$')).toBe('$p(y|x)$')
})

test('more bodies the guard refuses are reshaped', () => {
  // spaces inside the dollars, when the body is TeX
  expect(fixTex(R`有空格 $ x_i $ 与 $ \alpha $`)).toBe(R`有空格 $x_{i}$ 与 $\alpha$`)
  // ending in an operator or an escaped _ , : ;
  expect(fixTex('$:=$')).toBe(R`$\relax:={}$`)
  expect(fixTex(R`$\_$`)).toBe(R`$\_{}$`)
  // opening with {, or without an ASCII letter, digit or command
  expect(fixTex('$' + R`{}^{14}C$`)).toBe(R`$\relax{}^{14}C$`)
  expect(fixTex('$α + β$')).toBe(R`$\relax α + β$`)
})

test('what only looks like math stays as written', () => {
  for (const s of [
    '花 $5 买了 $x$ 个',
    '链接 [a_b](https://x.y/a_b_c) 与 ![a_b](img_x.png)',
    '邮箱 a_b@c.com 与 @user_name',
    '模板 $' + '{a}$' + '{b} 与 echo $1 $@',
    '价格 $10-$20 与 $3.50 和 $4',
    '环境变量 $CUDA_HOME 与 $PYTHONPATH',
    '$ a b $',
  ])
    expect(fixTex(s)).toBe(s)
})

test('a long formula in a quote or ending a heading becomes a block there', () => {
  const long = R`\mathcal{L}_{\text{total}} = \mathcal{L}_{\text{rec}} + \lambda_1 \mathcal{L}_{\text{perc}} + \lambda_2 \mathcal{L}_{\text{adv}}`
  const out = R`\mathcal{L}_{\text{total}} = \mathcal{L}_{\text{rec}} + \lambda_{1} \mathcal{L}_{\text{perc}} + \lambda_{2} \mathcal{L}_{\text{adv}}`
  expect(fixTex('> 引用 $' + long + '$ 结束')).toBe('> 引用 \n>\n> $$\n> ' + out + '\n> $$\n>\n>  结束')
  expect(fixTex('> - 引用里的列表 $' + long + '$')).toBe('> - 引用里的列表 \n>\n>   $$\n>   ' + out + '\n>   $$')
  expect(fixTex('## 标题 $' + long + '$')).toBe('## 标题 \n\n$$\n' + out + '\n$$\n\n')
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
