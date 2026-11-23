import assert from 'node:assert/strict'
import test from 'node:test'
import { codeGutter } from '../src/layout.ts'

// Line numbers are right-aligned numberEnd before the code; they must not start left of the text margin.
test('line numbers stay inside the code panel at every fit scale', () => {
  for (let scale = 1; scale >= 0.58; scale = Number((scale - 0.06).toFixed(2))) {
    const digitWidth = 43 * scale * 0.6
    for (const digits of [1, 2, 3, 4]) {
      const numberWidth = digitWidth * digits
      const gutter = codeGutter(scale, numberWidth)
      const numberStart = gutter.width - gutter.numberEnd - numberWidth
      assert.ok(numberStart >= 0, `scale ${scale}, ${digits} digits starts at ${numberStart}`)
      assert.ok(gutter.divider < gutter.numberEnd, 'divider sits between numbers and code')
    }
  }
})
