import type { Register } from 'claude-code'

import { fixTex, type Mode } from './tex'

// Surfaces whose markdown renderer has KaTeX get $…$ / $$ blocks; the others
// get code spans, so the TeX at least survives as written.
const modeFor = (surface: string): Mode => (surface === 'desktop' || surface === 'mobile' ? 'math' : 'code')

export const register: Register = on => {
  // Only the drawing changes; the stored message stays as the model wrote it.
  on('ui.render', { component: 'AssistantMessage' }, ($, e, next) => {
    const text = fixTex(e.props.text, modeFor(e.surface))

    return text === e.props.text ? next(e) : next({ ...e, props: { ...e.props, text } })
  })
}
