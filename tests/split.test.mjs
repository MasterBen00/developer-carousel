import assert from 'node:assert/strict'
import test from 'node:test'
import { canUndoSplit, splitChanged, splitSlide, undoSplit } from '../src/split.ts'

const base = { id: 'source', title: '', body: '', code: '', language: 'python', template: 'paper' }

// Stand-in for the canvas check: ten rows, wrapped at twenty characters, trimmed the way slides are drawn.
function rows(text) {
  return text ? text.split(/\r\n|\r|\n/).reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length / 20)), 0) : 0
}
const fits = (slide) => rows(slide.title.trim()) * 2 + rows(slide.body.trim()) + rows(slide.code.trimEnd()) <= 10

function split(changes) {
  const source = { ...base, ...changes }
  const result = splitSlide(source, fits)
  assert.ok(result.slides, JSON.stringify(result))
  assert.ok(result.slides.every(fits))
  assert.equal(result.slides.map((slide) => slide.body).join(''), source.body)
  assert.equal(result.slides.map((slide) => slide.code).join(''), source.code)
  assert.equal(result.slides[0].id, source.id)
  assert.equal(result.slides[0].title, source.title)
  assert.equal(new Set(result.slides.map((slide) => slide.id)).size, result.slides.length)
  assert.ok(result.slides.every((slide) => slide.language === 'python' && slide.template === 'paper'))
  assert.ok(result.slides.every((slide) => (slide.title + slide.body + slide.code).trim()))
  return result.slides
}

test('splits code only between lines and keeps indentation, blank lines, and line endings', () => {
  const code = Array.from({ length: 27 }, (_, index) => index % 5 === 4 ? '' : `${'\t'.repeat(index % 3)}  line ${index}  `)
  for (const ending of ['\n', '\r\n']) {
    const slides = split({ title: 'Title', code: code.join(ending) })
    assert.ok(slides.length > 1)
    for (const slide of slides.slice(0, -1)) assert.ok(slide.code.endsWith(ending))
  }
})

test('splits text at paragraphs, then lines, then words', () => {
  const paragraph = (name) => Array.from({ length: 6 }, (_, index) => `${name} ${index}`).join('\n')
  assert.deepEqual(split({ body: `${paragraph('a')}\n\n${paragraph('b')}` }).map((slide) => slide.body),
    [`${paragraph('a')}\n\n`, paragraph('b')])
  const list = Array.from({ length: 14 }, (_, index) => `point ${index}`).join('\n')
  assert.match(split({ body: list })[1].body, /^point \d+/)
  const sentence = 'several words '.repeat(30)
  for (const slide of split({ body: sentence })) assert.match(slide.body, /^\w.*\s$/)
})

test('moves a whole snippet to its own slide when it fits there', () => {
  const code = 'one\n  two\n  three\nfour'
  const slides = split({ title: 'T', body: 'x\n'.repeat(7).trim(), code })
  assert.equal(slides.length, 2)
  assert.equal(slides[1].code, code)
})

test('stops with a reason when one line, the title, or leading blank lines cannot fit', () => {
  const attempt = (changes) => splitSlide({ ...base, ...changes }, fits)
  assert.deepEqual(attempt({ title: 'T', code: `ok\nok\n${'x'.repeat(300)}\nok` }), { problem: 'code-line', line: 3 })
  assert.deepEqual(attempt({ title: 'x'.repeat(110) }), { problem: 'title' })
  assert.deepEqual(attempt({ body: 'x'.repeat(300) }), { problem: 'text' })
  assert.deepEqual(attempt({ code: `${'\n'.repeat(30)}end` }), { problem: 'blank-code' })
})

test('a slide that fits stays as one slide', () => {
  assert.deepEqual(split({ title: 'T', body: 'text', code: 'code' }), [{ ...base, title: 'T', body: 'text', code: 'code' }])
})

test('undo restores the original without touching other slides and reports later edits', () => {
  const original = { ...base, code: 'line\n'.repeat(25) }
  const { slides: parts } = splitSlide(original, fits)
  const undo = { original, parts }
  const other = { ...base, id: 'other', title: 'Edited later' }
  const deck = [other, ...parts.map((part) => ({ ...part }))]
  assert.equal(splitChanged(deck, undo), false)
  assert.deepEqual(undoSplit(deck, undo), [other, original])

  deck[2].body = 'New text'
  assert.equal(splitChanged(deck, undo), true)
  assert.equal(splitChanged([other, ...parts.slice(1)], undo), true)
  assert.equal(splitChanged([parts[1], parts[0], ...parts.slice(2)], undo), true)
  assert.deepEqual(undoSplit([parts[1], other], undo), [original, other])
  assert.equal(canUndoSplit([other], undo), false)
  assert.deepEqual(undoSplit([other], undo), [other])
})
