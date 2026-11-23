import hljs from 'highlight.js/lib/core'
import bash from 'highlight.js/lib/languages/bash'
import css from 'highlight.js/lib/languages/css'
import go from 'highlight.js/lib/languages/go'
import java from 'highlight.js/lib/languages/java'
import javascript from 'highlight.js/lib/languages/javascript'
import json from 'highlight.js/lib/languages/json'
import python from 'highlight.js/lib/languages/python'
import rust from 'highlight.js/lib/languages/rust'
import sql from 'highlight.js/lib/languages/sql'
import typescript from 'highlight.js/lib/languages/typescript'
import xml from 'highlight.js/lib/languages/xml'
import type { Language } from './deck'

const grammars = { bash, css, go, java, javascript, json, python, rust, sql, typescript, xml }
for (const [name, grammar] of Object.entries(grammars)) hljs.registerLanguage(name, grammar)

export type Token = { text: string; kind: string }

export function highlight(code: string, language: Language): Token[] {
  if (language === 'plaintext') return [{ text: code, kind: '' }]

  const fragment = document.createElement('template')
  fragment.innerHTML = hljs.highlight(code, { language, ignoreIllegals: true }).value
  const tokens: Token[] = []

  function visit(node: Node, parentKind: string) {
    if (node.nodeType === Node.TEXT_NODE) {
      tokens.push({ text: node.textContent ?? '', kind: parentKind })
      return
    }
    const className = node instanceof Element
      ? Array.from(node.classList).find((name) => name.startsWith('hljs-'))
      : undefined
    const kind = className?.slice(5) ?? parentKind
    for (const child of node.childNodes) visit(child, kind)
  }

  visit(fragment.content, '')
  return tokens
}
