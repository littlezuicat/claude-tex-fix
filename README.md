# tex-fix

让 Claude Code 在桌面端（Code 标签页）把回复里的 LaTeX 公式正常渲染出来。

Makes LaTeX in Claude Code replies render as math in the desktop app's Code tab, instead of showing raw TeX with its underscores eaten as Markdown emphasis.

## 解决的问题

回复里的公式如果写成 `F_{X_{i,j}}` 这样不带定界符，或者用了 Code 标签页不认的定界符，就会被当成普通 Markdown：两个 `_` 之间的内容被当成斜体，显示成 `F{X{i,j}}`。

实测 Code 标签页的渲染规则：

| 写法 | 是否渲染成公式 |
| --- | --- |
| 行内 `$…$` | 是 |
| 独占一行的 `$$` 块、```` ```math ```` 代码块 | 是 |
| 行内 `$$…$$`、`\(…\)`、`\[…\]` | 否 |
| 不带定界符的 TeX | 否 |

## 它做了什么

在显示每条回复之前改写文本（存下来的消息原文不变）：

- 不带定界符的 TeX（如 `F_{X_i}`、`O^H`、`\mathbb{R}^{H\times W}`）、行内 `$$…$$`、`\(…\)` 转成行内 `$…$`
- `\[…\]` 和单独占一行的 `$$…$$` 转成独占一行的 `$$` 块
- 行内公式里的 `\|`、`\{`、`\}` 换成等价的 `\Vert`、`\lbrace`、`\rbrace`，避免被 Markdown 当成转义而让整个公式失效
- Code 标签页会用一套启发式规则判断行内 `$…$` 像不像公式，判为不像的照原文显示（连 `$` 一起）。这套规则已移植到 [`hooks/guard.ts`](hooks/guard.ts)，被拒的公式会改写成渲染效果相同、但能通过规则的写法：
  - 单字符下标加花括号：`$R_N$`、`$RM_0$` → `$R_{N}$`、`$RM_{0}$`（全大写加下划线的写法会被当成变量名）
  - 连续 4 个以上字母插入空组：`$Loss$` → `$Los{}s$`（会被当成文字）
  - 完全没有 TeX 特征的末尾补空组：`$[B, 1296, 1024]$` → `$[B, 1296, 1024]{}$`
  - 以 `(` 开头的非算式、括号不配对时，括号换成 `\lparen`、`\rbrack` 等命令
  - 收尾 `$` 前不留空格（`$\lbrace f_{i}\rbrace $` 会整段失效）
  - `\#` 换成画出来相同的 `\char35{}`（含 `#` 的行内公式一律被拒）
  - 超过 60 个字符的行内公式先去掉不影响渲染的空格（`r = \dfrac` → `r=\dfrac`；命令名后接字母的空格、`\ ` 和 `\text{…}` 里的空格保留）；仍然超长的，在普通段落里改成独占一行的 `$$` 块（列表、表格里保持原样）
- 中间有运算符的相邻公式合并成一个（`$a$ = $b$` → `$a = b$`），只隔空格的不合并（`$x$ $y$` 是两个公式）
- 代码块、行内代码、链接、文件路径、`snake_case` 变量名、`$5` 这类金额保持原样

在终端等不能渲染公式的界面里，公式会被包成行内代码，至少保证原文不被吃掉。

## 安装

在终端会话的提示符里：

```
/plugin install tex-fix --marketplace littlezuicat/claude-tex-fix
```

或在命令行里：

```
claude plugin install tex-fix --marketplace littlezuicat/claude-tex-fix
```

在桌面 App 里（`/plugin` 不可用）：点输入框旁的 **+**，选 **Plugins**，用 **Add marketplace** 添加 `littlezuicat/claude-tex-fix`，再 **Add plugin**。

以用户级安装后，之后启动的每个会话都会自动加载，包括桌面 App 的 Code 标签页。

## 测试

```
claude plugin test .
```

## License

MIT
