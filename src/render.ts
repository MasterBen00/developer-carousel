import { formats, languages, templates } from './deck'
import type { Format, Slide } from './deck'
import { highlight } from './highlight'
import type { Token } from './highlight'
import { codeGutter } from './layout'

const sans = 'system-ui, "Segoe UI", sans-serif'
const mono = '"Cascadia Mono", "SFMono-Regular", Consolas, monospace'
const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' })
const margin = 86

const paint = {
  terminal: {
    body: '#c8c1ce', code: '#f8f4fb', panel: '#24242f', gutter: '#a8a2b6',
    keyword: '#ff86b7', string: '#bbe898', number: '#ffcf68', name: '#80e2f4', comment: '#b5a8c3',
  },
  paper: {
    body: '#55475e', code: '#241d36', panel: '#f2e7d7', gutter: '#5f5369',
    keyword: '#9b2262', string: '#376229', number: '#854911', name: '#116578', comment: '#605269',
  },
  signal: {
    body: '#e5d6f4', code: '#fff4fc', panel: '#1d142f', gutter: '#c0add2',
    keyword: '#ffa9d8', string: '#edec86', number: '#ffb887', name: '#8dfbdf', comment: '#c9b4dd',
  },
} as const

type Palette = (typeof paint)[Slide['template']]
type CodeLine = { number: number | null; tokens: Token[] }
type SlideLayout = ReturnType<typeof measureSlide>

function textLines(context: CanvasRenderingContext2D, text: string, width: number): string[] {
  if (!text) return []
  const lines: string[] = []

  for (const paragraph of text.split('\n')) {
    let line = ''
    for (const word of paragraph.match(/\S+\s*/gu) ?? []) {
      if (line && context.measureText((line + word).trimEnd()).width > width) {
        lines.push(line.trimEnd())
        line = ''
      }

      if (context.measureText(word.trimEnd()).width <= width) {
        line += word
        continue
      }

      for (const { segment } of graphemes.segment(word.trimEnd())) {
        if (context.measureText(line + segment).width > width && line) {
          lines.push(line)
          line = ''
        }
        line += segment
      }
      if (/\s$/u.test(word)) line += ' '
    }

    lines.push(line.trimEnd())
  }
  return lines
}

function codeLines(context: CanvasRenderingContext2D, tokens: Token[], width: number): CodeLine[] {
  if (tokens.length === 0) return []
  const lines: CodeLine[] = []
  let number = 1
  let line: CodeLine = { number, tokens: [] }
  let used = 0

  for (const token of tokens) {
    for (const { segment } of graphemes.segment(token.text)) {
      if (segment === '\n') {
        lines.push(line)
        line = { number: ++number, tokens: [] }
        used = 0
        continue
      }

      const segmentWidth = context.measureText(segment).width
      if (used && used + segmentWidth > width) {
        lines.push(line)
        line = { number: null, tokens: [] }
        used = 0
      }
      const last = line.tokens.at(-1)
      if (last?.kind === token.kind) last.text += segment
      else line.tokens.push({ text: segment, kind: token.kind })
      used += segmentWidth
    }
  }

  lines.push(line)
  return lines
}

function measureSlide(context: CanvasRenderingContext2D, slide: Slide, tokens: Token[], lineCount: number, width: number, scale: number) {
  const titleFont = `780 ${Math.round(126 * scale)}px ${sans}`
  const bodyFont = `430 ${Math.round(42 * scale)}px ${sans}`
  const codeFont = `500 ${Math.round(43 * scale)}px ${mono}`
  const titleStep = Math.round(126 * scale)
  const bodyStep = Math.round(56 * scale)
  const codeStep = Math.round(59 * scale)
  const titleGap = Math.round(31 * scale)
  const panelGap = Math.round(47 * scale)
  const panelPadding = Math.round(32 * scale)

  context.font = titleFont
  const title = textLines(context, slide.title.trim(), width)
  context.font = bodyFont
  const body = textLines(context, slide.body.trim(), width)
  context.font = codeFont
  const gutter = codeGutter(scale, context.measureText(String(lineCount)).width)
  const code = codeLines(context, tokens, width - gutter.width - panelPadding)
  const titleHeight = title.length ? title.length * titleStep + titleGap : 0
  const bodyHeight = body.length ? body.length * bodyStep : 0
  const panelHeight = code.length ? code.length * codeStep + panelPadding * 2 : 0
  const height = titleHeight + bodyHeight + panelHeight + (panelHeight && (titleHeight || bodyHeight) ? panelGap : 0)

  return {
    titleFont, title, titleStep, titleHeight,
    bodyFont, body, bodyStep, bodyHeight,
    codeFont, code, codeStep, gutter, panelGap, panelPadding, panelHeight, height,
  }
}

function fitLayout(context: CanvasRenderingContext2D, slide: Slide, format: Format) {
  const { width, height } = formats[format]
  const usableWidth = width - margin * 2
  const usableHeight = height - margin * 2 - 50
  const codeText = slide.code.replace(/\r\n?/g, '\n').replace(/\t/g, '  ').trimEnd()
  const tokens = codeText ? highlight(codeText, slide.language) : []
  const lineCount = codeText.split('\n').length
  let scale = 1
  let layout = measureSlide(context, slide, tokens, lineCount, usableWidth, scale)
  while (layout.height > usableHeight && scale > 0.61) {
    scale = Number((scale - 0.06).toFixed(2))
    layout = measureSlide(context, slide, tokens, lineCount, usableWidth, scale)
  }
  return { layout, usableWidth, usableHeight, fits: layout.height <= usableHeight }
}

export function fitChecker(format: Format) {
  const context = document.createElement('canvas').getContext('2d', { alpha: false })
  if (!context) throw new Error('Canvas is unavailable.')
  return (slide: Slide) => fitLayout(context, slide, format).fits
}

export function overflowingSlides(canvas: HTMLCanvasElement, slides: Slide[], format: Format) {
  const context = canvas.getContext('2d', { alpha: false })
  if (!context) throw new Error('Canvas is unavailable.')
  return slides.flatMap((slide, index) => fitLayout(context, slide, format).fits ? [] : [index + 1])
}

function tokenColor(palette: Palette, kind: string) {
  switch (kind) {
    case 'keyword': case 'meta': case 'operator':
      return palette.keyword
    case 'string': case 'regexp': case 'addition':
      return palette.string
    case 'number': case 'literal':
      return palette.number
    case 'title': case 'built_in': case 'attr': case 'attribute': case 'variable': case 'property': case 'type': case 'selector-class':
      return palette.name
    case 'comment': case 'quote':
      return palette.comment
    default:
      return palette.code
  }
}

function drawCode(context: CanvasRenderingContext2D, layout: SlideLayout, y: number, width: number, slide: Slide) {
  const palette = paint[slide.template]
  const accent = templates[slide.template].accent
  context.beginPath()
  context.roundRect(margin - 12, y, width + 24, layout.panelHeight, slide.template === 'signal' ? 4 : 20)
  context.fillStyle = palette.panel
  context.fill()
  context.strokeStyle = accent
  context.lineWidth = 2
  context.stroke()

  const firstLine = y + layout.panelPadding
  const codeStart = margin + layout.gutter.width
  context.fillStyle = palette.gutter
  context.globalAlpha = 0.48
  context.fillRect(codeStart - layout.gutter.divider, firstLine - 7, 1.5, layout.code.length * layout.codeStep + 9)
  context.globalAlpha = 1
  context.font = layout.codeFont

  for (const [index, line] of layout.code.entries()) {
    const row = firstLine + index * layout.codeStep
    context.textAlign = 'right'
    context.fillStyle = palette.gutter
    if (line.number !== null) context.fillText(String(line.number), codeStart - layout.gutter.numberEnd, row)
    context.textAlign = 'left'

    let x = codeStart
    for (const token of line.tokens) {
      context.fillStyle = tokenColor(palette, token.kind)
      context.fillText(token.text, x, row)
      x += context.measureText(token.text).width
    }
  }
}

export function renderSlide(
  canvas: HTMLCanvasElement,
  slide: Slide,
  format: Format,
  index: number,
  count: number,
  pixelWidth = 1080,
) {
  const { width, height } = formats[format]
  canvas.width = pixelWidth
  canvas.height = Math.round(pixelWidth * height / width)
  const context = canvas.getContext('2d', { alpha: false })
  if (!context) throw new Error('Canvas is unavailable.')
  context.scale(canvas.width / width, canvas.height / height)

  const template = templates[slide.template]
  const palette = paint[slide.template]
  context.fillStyle = template.background
  context.fillRect(0, 0, width, height)
  context.textBaseline = 'top'

  const { layout, usableWidth, usableHeight, fits } = fitLayout(context, slide, format)

  if (slide.template === 'signal') {
    context.fillStyle = template.accent
    context.fillRect(0, 0, 15, height)
    context.fillRect(margin, margin - 17, 83, 4)
  } else if (slide.template === 'paper') {
    context.fillStyle = template.accent
    context.fillRect(margin, margin - 17, usableWidth, 3)
  }

  context.save()
  context.beginPath()
  context.rect(0, margin - 5, width, usableHeight + 5)
  context.clip()
  const extraHeight = Math.max(0, usableHeight - layout.height)
  let y = margin + (layout.code.length ? extraHeight * 0.12 : extraHeight * 0.28)

  context.font = layout.titleFont
  for (const [lineIndex, line] of layout.title.entries()) {
    const lastWord = lineIndex === layout.title.length - 1 ? line.match(/\S+$/u) : null
    const prefix = lastWord?.index === undefined ? line : line.slice(0, lastWord.index)
    context.fillStyle = template.title
    context.fillText(prefix, margin, y)

    if (lastWord) {
      context.fillStyle = template.accent
      context.fillText(lastWord[0], margin + context.measureText(prefix).width, y)
    }
    y += layout.titleStep
  }
  if (layout.title.length) y += layout.titleHeight - layout.titleStep * layout.title.length

  context.font = layout.bodyFont
  context.fillStyle = palette.body
  for (const line of layout.body) {
    context.fillText(line, margin, y)
    y += layout.bodyStep
  }

  if (layout.code.length) {
    const gap = layout.titleHeight || layout.bodyHeight ? layout.panelGap : 0
    drawCode(context, layout, y + gap, usableWidth, slide)
  }
  context.restore()

  context.font = `550 25px ${mono}`
  context.fillStyle = palette.body
  context.fillText(`${index + 1} / ${count}`, margin, height - 80)
  if (layout.code.length) {
    context.textAlign = 'right'
    context.fillText(languages[slide.language].toUpperCase(), width - margin, height - 80)
  }

  return { fits }
}
