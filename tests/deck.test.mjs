import assert from 'node:assert/strict'
import test from 'node:test'
import { deckBackup, formats, moveSlide, newDeck, parseDeckBackup, restoreDeck } from '../src/deck.ts'

test('backup preserves the editable deck and rejects partial or duplicate slides', () => {
  const deck = newDeck()
  deck.format = 'portrait'
  deck.slides[0].code = '  line 1\n    line 2'
  assert.deepEqual(parseDeckBackup(deckBackup(deck)), deck)
  assert.throws(() => parseDeckBackup('{"version":1,"deck":{"format":"square","slides":[{}]}}'), /invalid slide/)
  deck.slides[1].id = deck.slides[0].id
  assert.throws(() => parseDeckBackup(deckBackup(deck)), /invalid slide/)
})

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

test('recovers saved slide text when an older draft has incomplete metadata', () => {
  const draft = {
    format: 'portrait',
    slides: [
      { title: 'Still here', body: 'Keep this text.', code: '  setup()', language: ['python'], template: ['paper'] },
      { id: 'second', title: 'Next', language: 'python', template: 'paper' },
    ],
  }
  const { format, slides } = restoreDeck(JSON.stringify(draft))
  assert.equal(format, 'portrait')
  assert.equal(slides.length, 2)
  assert.ok(slides[0].id)
  assert.deepEqual(slides[0], {
    id: slides[0].id, title: 'Still here', body: 'Keep this text.', code: '  setup()',
    language: 'javascript', template: 'terminal',
  })
  assert.deepEqual(slides[1], { id: 'second', title: 'Next', body: '', code: '', language: 'python', template: 'paper' })
})
