import { PDFDocument } from 'pdf-lib'
import { formats } from './deck'
import type { Deck } from './deck'
import { renderSlide } from './render'

function pngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob)
      else reject(new Error('The browser could not create a PNG.'))
    }, 'image/png')
  })
}

async function slideImage(canvas: HTMLCanvasElement, deck: Deck, index: number): Promise<Blob> {
  const { fits } = renderSlide(canvas, deck.slides[index], deck.format, index, deck.slides.length)
  if (!fits) throw new Error(`Slide ${index + 1} has too much content. Shorten it or split it across slides.`)
  return pngBlob(canvas)
}

export async function exportSlide(deck: Deck, index: number) {
  return slideImage(document.createElement('canvas'), deck, index)
}

export async function exportDeck(deck: Deck): Promise<Blob> {
  const pdf = await PDFDocument.create()
  pdf.setTitle('Carousel Studio')
  const canvas = document.createElement('canvas')
  const { width, height } = formats[deck.format]

  for (let index = 0; index < deck.slides.length; index++) {
    const blob = await slideImage(canvas, deck, index)
    const png = await pdf.embedPng(await blob.arrayBuffer())
    const page = pdf.addPage([width, height])
    page.drawImage(png, { x: 0, y: 0, width, height })
  }

  return new Blob([new Uint8Array(await pdf.save())], { type: 'application/pdf' })
}

export function saveFile(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
}
