import type { Slide } from './deck'

export type SplitResult =
  | { slides: Slide[] }
  | { problem: 'title' | 'text' | 'blank-code' }
  | { problem: 'code-line'; line: number }

const lineBreak = String.raw`(?:\r\n|\r(?!\n)|\n)`
const lines = new RegExp(lineBreak, 'g')
const paragraphs = new RegExp(`${lineBreak}(?:[^\\S\\r\\n]*${lineBreak})+`, 'g')
const words = /\s+/g

/** End positions of each unit. Separators stay with the text before them, so the parts always rejoin exactly. */
function cutPoints(text: string, separator: RegExp): number[] {
  const cuts = Array.from(text.matchAll(separator), (match) => match.index + match[0].length)
  if (cuts.at(-1) !== text.length) cuts.push(text.length)
  return cuts
}

/** Longest prefix that fits, as a character count. Steps grow while they fit so few layouts are measured. */
function longestFit(cuts: number[], fits: (end: number) => boolean): number {
  let count = 0
  let step = 1
  while (count < cuts.length) {
    const next = Math.min(count + step, cuts.length)
    if (fits(cuts[next - 1])) {
      count = next
      step *= 2
    } else if (next === count + 1) break
    else step = 1
  }
  return count ? cuts[count - 1] : 0
}

const isBlank = (slide: Slide) => !(slide.title + slide.body + slide.code).trim()

/**
 * Splits a slide into parts that each pass the fit check. The title stays on the first part.
 * Text prefers paragraph, then line, then word boundaries. Code only breaks between lines.
 */
export function splitSlide(source: Slide, fits: (slide: Slide) => boolean): SplitResult {
  const emptyPart = (): Slide => ({ ...source, id: crypto.randomUUID(), title: '', body: '', code: '' })
  let current: Slide = { ...source, body: '', code: '' }
  if (!fits(current)) return { problem: 'title' }
  const done: Slide[] = []
  const nextPart = () => {
    done.push(current)
    current = emptyPart()
  }

  for (const field of ['body', 'code'] as const) {
    const separators = field === 'body' ? [paragraphs, lines, words] : [lines]
    let rest = source[field]
    while (rest) {
      const fitsHere = (end: number) => fits({ ...current, [field]: rest.slice(0, end) })
      // Keep a snippet whole when it only needs a slide of its own.
      if (field === 'code' && !isBlank(current) && !fitsHere(rest.length) && fits({ ...emptyPart(), code: rest })) nextPart()

      let end = 0
      for (const separator of separators) {
        end = longestFit(cutPoints(rest, separator), fitsHere)
        if (end) break
      }
      if (end && (!isBlank(current) || rest.slice(0, end).trim() || end === rest.length)) {
        current = { ...current, [field]: rest.slice(0, end) }
        rest = rest.slice(end)
        if (rest) nextPart()
      } else if (!isBlank(current)) {
        nextPart()
      } else if (field === 'body') {
        return { problem: 'text' }
      } else if (end) {
        return { problem: 'blank-code' }
      } else {
        const before = source.code.slice(0, source.code.length - rest.length)
        return { problem: 'code-line', line: Array.from(before.matchAll(lines)).length + 1 }
      }
    }
  }
  return { slides: [...done, current] }
}

export type SplitUndo = { original: Slide; parts: Slide[] }

const sameSlide = (a: Slide, b: Slide) =>
  a.title === b.title && a.body === b.body && a.code === b.code && a.language === b.language && a.template === b.template

export function canUndoSplit(slides: Slide[], { parts }: SplitUndo): boolean {
  return parts.some((part) => slides.some((slide) => slide.id === part.id))
}

/** True when a part was edited, deleted, or moved apart, so undoing would lose that work. */
export function splitChanged(slides: Slide[], { parts }: SplitUndo): boolean {
  const start = slides.findIndex((slide) => slide.id === parts[0].id)
  return start < 0 || parts.some((part, index) => {
    const slide = slides[start + index]
    return slide?.id !== part.id || !sameSlide(slide, part)
  })
}

/** Swaps the remaining parts for the original slide and leaves every other slide alone. */
export function undoSplit(slides: Slide[], { original, parts }: SplitUndo): Slide[] {
  const ids = new Set(parts.map((part) => part.id))
  const at = slides.findIndex((slide) => ids.has(slide.id))
  if (at < 0) return slides
  return slides.flatMap((slide, index) => index === at ? [{ ...original }] : ids.has(slide.id) ? [] : [slide])
}
