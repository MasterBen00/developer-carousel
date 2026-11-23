import assert from 'node:assert/strict'
import test from 'node:test'
import { formats, moveSlide, newDeck, restoreDeck } from '../src/deck.ts'

test('reordering preserves slide identity and boundary moves are ignored', () => {
  const { slides } = newDeck()
  const [first, second, third] = slides
  assert.deepEqual(moveSlide(slides, first.id, -1), slides)
  assert.deepEqual(moveSlide(slides, first.id, 1), [second, first, third])
  assert.deepEqual(moveSlide(slides, third.id, -1), [first, third, second])
})

test('saved content round trips with code spacing and format', () => {
  const deck = newDeck()
  deck.format = 'portrait'
  deck.slides[0].code = '  if (ready) {\n\n    work()\n  }'
  assert.deepEqual(restoreDeck(JSON.stringify(deck)), deck)
  assert.deepEqual(formats.portrait, { label: 'Portrait (4:5)', width: 1080, height: 1350 })
})

test('malformed storage never creates an empty or invalid editor', () => {
  assert.equal(restoreDeck('{broken').slides.length, 3)
  assert.equal(restoreDeck('{"format":"unknown","slides":[]}').format, 'square')
  const deck = newDeck()
  deck.slides[1].id = deck.slides[0].id
  const ids = restoreDeck(JSON.stringify(deck)).slides.map((slide) => slide.id)
  assert.equal(new Set(ids).size, ids.length)
})
