export const formats = {
  square: { label: 'Square (1:1)', width: 1080, height: 1080 },
  portrait: { label: 'Portrait (4:5)', width: 1080, height: 1350 },
} as const

export const languages = {
  plaintext: 'Plain text',
  javascript: 'JavaScript',
  typescript: 'TypeScript',
  python: 'Python',
  java: 'Java',
  go: 'Go',
  rust: 'Rust',
  bash: 'Shell',
  sql: 'SQL',
  json: 'JSON',
  css: 'CSS',
  xml: 'HTML / XML',
} as const

export const templates = {
  terminal: { label: 'Terminal', background: '#191922', accent: '#d0a8fb', title: '#fffaff' },
  paper: { label: 'Paper', background: '#fff8ed', accent: '#60459d', title: '#221939' },
  signal: { label: 'Signal', background: '#2e1c4f', accent: '#dcb0fc', title: '#fbf1ff' },
} as const

export type Format = keyof typeof formats
export type Language = keyof typeof languages
export type Template = keyof typeof templates

export type Slide = {
  id: string
  title: string
  body: string
  code: string
  language: Language
  template: Template
}

export type Deck = { format: Format; slides: Slide[] }

export const limits = { slides: 24, title: 110, body: 580, code: 2800 }
export const storageKey = 'carousel-studio:deck:v1'

export function newSlide(template: Template = 'terminal'): Slide {
  return {
    id: crypto.randomUUID(),
    title: '',
    body: '',
    code: '',
    language: 'javascript',
    template,
  }
}

export function newDeck(): Deck {
  return {
    format: 'square',
    slides: [
      {
        ...newSlide(),
        title: 'Stop nesting your code.',
        body: 'Deeply nested conditions are harder to read, reason about, and maintain.',
        code: 'if (user) {\n  if (user.active) {\n    return render();\n  }\n}',
      },
      {
        ...newSlide(),
        title: 'Use early returns instead.',
        body: 'Handle the exceptions first. Keep the happy path at the top level.',
        code: 'if (!user) return;\nif (!user.active) return;\n\nreturn render();',
      },
      {
        ...newSlide(),
        title: 'Flatter code is easier to read.',
        body: 'Less indentation\nClearer intent\nEasier to change',
      },
    ],
  }
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  if (value && typeof value === 'object') return value as Record<string, unknown>
}

function boundedText(value: unknown, limit: number): string {
  return typeof value === 'string' ? value.slice(0, limit) : ''
}

export function restoreDeck(serialized: string | null): Deck {
  try {
    const data = asRecord(JSON.parse(serialized ?? 'null'))
    if (!Array.isArray(data?.slides)) return newDeck()
    const slides: Slide[] = []
    const ids = new Set<string>()

    for (const value of data.slides.slice(0, limits.slides)) {
      const original = asRecord(value)
      if (!original || Array.isArray(value)) continue
      const { id: savedId, language, template } = original
      if (typeof savedId !== 'string' && ![original.title, original.body, original.code].some((text) => typeof text === 'string')) continue
      const id = typeof savedId === 'string' && savedId && !ids.has(savedId) ? savedId : crypto.randomUUID()
      ids.add(id)
      slides.push({
        id,
        title: boundedText(original.title, limits.title),
        body: boundedText(original.body, limits.body),
        code: boundedText(original.code, limits.code),
        language: typeof language === 'string' && Object.hasOwn(languages, language) ? language as Language : 'javascript',
        template: typeof template === 'string' && Object.hasOwn(templates, template) ? template as Template : 'terminal',
      })
    }

    if (slides.length) return { format: data.format === 'portrait' ? 'portrait' : 'square', slides }
  } catch {
    // An unreadable draft can be replaced by the example on the next edit.
  }
  return newDeck()
}

export function moveSlide(slides: Slide[], id: string, offset: -1 | 1): Slide[] {
  const from = slides.findIndex((slide) => slide.id === id)
  const to = from + offset
  if (from < 0 || to < 0 || to >= slides.length) return slides

  const result = [...slides]
  const [slide] = result.splice(from, 1)
  result.splice(to, 0, slide)
  return result
}
