<script setup lang="ts">
import ThemeToggle from './ThemeToggle.vue'
import { computed, nextTick, ref, watch } from 'vue'
import { ArrowDown, ArrowUp, Check, ChevronLeft, ChevronRight, CodeXml, Copy, Download, FileText, Plus, Scissors, Trash2, TriangleAlert } from '@lucide/vue'
import { deckBackup, formats, languages, limits, maxBackupBytes, moveSlide, newSlide, parseDeckBackup, restoreDeck, storageKey, templates } from './deck'
import type { Deck, Slide } from './deck'
import { exportDeck, exportPngZip, exportSlide, saveFile, slideFilename } from './export'
import { fitChecker } from './render'
import SlideCanvas from './SlideCanvas.vue'
import { canUndoSplit, splitChanged, splitSlide, undoSplit } from './split'
import type { SplitUndo } from './split'

function loadDeck() {
  try {
    return restoreDeck(localStorage.getItem(storageKey))
  } catch {
    return restoreDeck(null)
  }
}

const deck = ref(loadDeck())
const selected = ref(deck.value.slides[0].id)
const selectedIndex = computed(() => Math.max(0, deck.value.slides.findIndex((slide) => slide.id === selected.value)))
const active = computed(() => deck.value.slides[selectedIndex.value])
const titleField = ref<HTMLInputElement>()
const backupInput = ref<HTMLInputElement>()
const backupMessage = ref('')
const loadingBackup = ref(false)
const slideFits = ref(new Map<string, boolean>())
const overflow = computed(() => deck.value.slides.flatMap((slide, index) => slideFits.value.get(slide.id) === false ? [index + 1] : []))
const exportable = computed(() => deck.value.slides.every((slide) => slideFits.value.get(slide.id) === true))
const activeFits = computed(() => slideFits.value.get(active.value.id))
const busy = ref(false)
const message = ref('')
const storageMessage = ref('')
const splitProblem = ref('')
const splitUndo = ref<SplitUndo>()
const splitButton = ref<HTMLButtonElement>()
const undoButton = ref<HTMLButtonElement>()
const undoAvailable = computed(() => splitUndo.value !== undefined && canUndoSplit(deck.value.slides, splitUndo.value))

watch(deck, (value) => {
  try {
    localStorage.setItem(storageKey, JSON.stringify(value))
    storageMessage.value = ''
  } catch {
    storageMessage.value = 'Local storage is unavailable. Keep this tab open until you export your slides.'
  }
}, { deep: true })

watch([active, () => deck.value.format], () => { splitProblem.value = '' }, { deep: true })

function selectIndex(index: number) {
  const slide = deck.value.slides[index]
  if (slide) selected.value = slide.id
}

async function insertSlide(slide: Slide) {
  if (deck.value.slides.length >= limits.slides) return
  deck.value.slides.splice(selectedIndex.value + 1, 0, slide)
  selected.value = slide.id
  await nextTick()
  titleField.value?.focus()
}

function addSlide() {
  return insertSlide(newSlide(active.value.template))
}

function duplicateSlide() {
  return insertSlide({ ...active.value, id: crypto.randomUUID() })
}

function removeSlide() {
  if (deck.value.slides.length <= 1) return
  const index = selectedIndex.value
  if (!window.confirm(`Delete slide ${index + 1}?`)) return
  slideFits.value.delete(active.value.id)
  deck.value.slides.splice(index, 1)
  selectIndex(Math.min(index, deck.value.slides.length - 1))
}

function splitProblemText(result: Exclude<ReturnType<typeof splitSlide>, { slides: Slide[] }>) {
  switch (result.problem) {
    case 'title': return 'The title is too long to fit on a slide by itself. Shorten it, then split again.'
    case 'text': return 'Part of the slide text is too long to fit on one slide. Shorten it, then split again.'
    case 'blank-code': return 'The code starts with too many blank lines to fit. Remove some, then split again.'
    case 'code-line': return `Line ${result.line} of the code is too long to fit on one slide. Break it into shorter lines, then split again.`
  }
}

async function splitActive() {
  const original = { ...active.value }
  const result = splitSlide(original, fitChecker(deck.value.format))
  if ('problem' in result) {
    splitProblem.value = splitProblemText(result)
    return
  }
  const parts = result.slides
  const total = deck.value.slides.length + parts.length - 1
  if (parts.length === 1) {
    splitProblem.value = 'This slide could not be split further. Shorten it slightly to fit.'
    return
  }
  if (total > limits.slides) {
    splitProblem.value = `Splitting would make ${parts.length} slides and bring the deck to ${total}. The limit is ${limits.slides}, so nothing changed.`
    return
  }
  splitUndo.value = { original, parts: parts.map((part) => ({ ...part })) }
  deck.value.slides.splice(selectedIndex.value, 1, ...parts)
  await nextTick()
  undoButton.value?.focus()
}

async function undoLastSplit() {
  const undo = splitUndo.value
  if (!undo || !undoAvailable.value) return
  if (splitChanged(deck.value.slides, undo) &&
      !window.confirm('You changed these slides after the split. Undo anyway and lose those changes?')) return
  for (const part of undo.parts) slideFits.value.delete(part.id)
  deck.value.slides = undoSplit(deck.value.slides, undo)
  selected.value = undo.original.id
  splitUndo.value = undefined
  await nextTick()
  await nextTick()
  splitButton.value?.focus()
}

function reorder(id: string, direction: -1 | 1) {
  deck.value.slides = moveSlide(deck.value.slides, id, direction)
}

function saveBackup() {
  saveFile(new Blob([deckBackup(deck.value)], { type: 'application/json' }), 'carousel-deck.json')
  backupMessage.value = 'Deck backup downloaded.'
}

async function openBackup(event: Event) {
  const input = event.currentTarget as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file || loadingBackup.value) return
  backupMessage.value = ''
  loadingBackup.value = true
  try {
    if (file.size > maxBackupBytes) throw new Error('Choose a deck backup under 1 MB.')
    const imported = parseDeckBackup(await file.text())
    if (!window.confirm(`Replace the current deck with ${imported.slides.length} slides from this backup?`)) return
    slideFits.value.clear()
    deck.value = imported
    splitUndo.value = undefined
    selectIndex(0)
    backupMessage.value = 'Deck restored from backup.'
  } catch (error) {
    backupMessage.value = error instanceof SyntaxError ? 'This file is not a deck backup.' :
      error instanceof Error ? error.message : 'Could not open the deck backup.'
  } finally {
    loadingBackup.value = false
  }
}

async function download(kind: 'png' | 'zip' | 'pdf') {
  if (busy.value) return
  busy.value = true
  message.value = ''
  const index = selectedIndex.value
  const snapshot: Deck = { format: deck.value.format, slides: deck.value.slides.map((slide) => ({ ...slide })) }

  try {
    if (kind === 'png') {
      const blob = await exportSlide(snapshot, index)
      saveFile(blob, slideFilename(index))
      message.value = `PNG ready for slide ${index + 1}.`
    } else if (kind === 'zip') {
      saveFile(await exportPngZip(snapshot), 'carousel-slides.zip')
      message.value = `ZIP ready with ${snapshot.slides.length} PNG slides.`
    } else {
      saveFile(await exportDeck(snapshot), 'carousel.pdf')
      message.value = `PDF ready with ${snapshot.slides.length} pages.`
    }
  } catch (error) {
    message.value = error instanceof Error ? error.message : 'The export failed. Please try again.'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <header class="toolbar">
    <div class="brand">
      <div class="brand-icon"><CodeXml aria-hidden="true" /></div>
      <h1>Carousel Studio</h1>
    </div>
    <div class="presets" role="group" aria-label="Platform size presets">
      <button type="button" :aria-pressed="deck.format === 'square'" @click="deck.format = 'square'">
        <span class="linkedin-mark" aria-hidden="true">in</span> LinkedIn
      </button>
      <button type="button" :aria-pressed="deck.format === 'portrait'" @click="deck.format = 'portrait'">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="0.7" fill="currentColor"/></svg>
        Instagram
      </button>
    </div>
    <div class="downloads">
      <button type="button" :disabled="busy || !activeFits" @click="download('png')"><Download aria-hidden="true" /> Download PNG</button>
      <button type="button" :disabled="busy || !exportable" @click="download('pdf')"><FileText aria-hidden="true" /> Export PDF</button>
      <button type="button" class="primary" :disabled="busy || !exportable" @click="download('zip')"><Download aria-hidden="true" /> Export all as PNG ZIP</button>
      <ThemeToggle />
    </div>
  </header>

  <main class="workspace">
    <aside class="slides-panel" aria-labelledby="slides-heading">
      <div class="section-header">
        <h2 id="slides-heading">Slides</h2>
        <button type="button" class="tinted" :disabled="deck.slides.length >= limits.slides" @click="addSlide">
          <Plus aria-hidden="true" /> Add<span class="visually-hidden"> slide</span>
        </button>
      </div>
      <p v-if="overflow.length" class="overflow-warning deck-warning" role="status">
        Overflow on {{ overflow.length === 1 ? 'slide' : 'slides' }} {{ overflow.join(', ') }}. Shorten or split the content to export the deck.
      </p>
      <ol class="slide-list">
        <li v-for="(slide, index) in deck.slides" :key="slide.id" :class="{ selected: index === selectedIndex }">
          <button
            class="slide-select"
            type="button"
            :aria-current="index === selectedIndex ? 'true' : undefined"
            :aria-label="`Slide ${index + 1}: ${slide.title || 'Untitled slide'}${slideFits.get(slide.id) === false ? ', content overflows' : ''}`"
            @click="selectIndex(index)"
          >
            <span class="slide-number" aria-hidden="true">{{ index + 1 }}<TriangleAlert v-if="slideFits.get(slide.id) === false" class="overflow-icon" /></span>
            <SlideCanvas class="thumbnail" :slide="slide" :format="deck.format" :index="index" :count="deck.slides.length" thumbnail @fit="slideFits.set(slide.id, $event)" />
          </button>
          <div class="reorder">
            <button type="button" :aria-label="`Move slide ${index + 1} up`" :disabled="index === 0" @click="reorder(slide.id, -1)">
              <ArrowUp aria-hidden="true" />
            </button>
            <button type="button" :aria-label="`Move slide ${index + 1} down`" :disabled="index === deck.slides.length - 1" @click="reorder(slide.id, 1)">
              <ArrowDown aria-hidden="true" />
            </button>
          </div>
        </li>
      </ol>
      <div id="deck-backup" class="deck-backup" aria-label="Deck backup" role="group">
        <button type="button" @click="saveBackup">Save deck backup</button>
        <button type="button" :disabled="loadingBackup" @click="backupInput?.click()">Open deck backup</button>
        <input ref="backupInput" type="file" accept=".json,application/json" hidden @change="openBackup" />
        <p v-if="backupMessage" role="status">{{ backupMessage }}</p>
      </div>
    </aside>

    <section class="preview-panel" aria-labelledby="preview-heading">
      <div class="section-header">
        <h2 id="preview-heading">Preview</h2>
        <label>
          <span class="visually-hidden">Canvas size</span>
          <select v-model="deck.format" class="format-select">
            <option v-for="(format, key) in formats" :key="key" :value="key">{{ format.label }}</option>
          </select>
        </label>
      </div>

      <div class="preview-surface">
        <SlideCanvas class="preview-canvas" :slide="active" :format="deck.format" :index="selectedIndex" :count="deck.slides.length" />
      </div>
      <p v-if="activeFits === false" class="overflow-warning">This slide has too much content. Shorten it or split it across slides to export.</p>
      <div v-if="activeFits === false" class="split-actions">
        <button ref="splitButton" type="button" class="tinted" @click="splitActive"><Scissors aria-hidden="true" /> Split into slides</button>
      </div>
      <p role="status" class="split-problem overflow-warning">{{ splitProblem }}</p>
      <div v-if="splitUndo && undoAvailable" class="split-actions">
        <p role="status">Split into {{ splitUndo.parts.length }} slides.</p>
        <button ref="undoButton" type="button" @click="undoLastSplit">Undo split</button>
        <button type="button" class="split-dismiss" @click="splitUndo = undefined">Dismiss</button>
      </div>

      <nav class="preview-nav" aria-label="Preview navigation">
        <button type="button" :disabled="selectedIndex === 0" @click="selectIndex(selectedIndex - 1)">
          <ChevronLeft aria-hidden="true" /> Previous
        </button>
        <span aria-live="polite">{{ selectedIndex + 1 }} / {{ deck.slides.length }}</span>
        <button type="button" class="tinted" :disabled="selectedIndex === deck.slides.length - 1" @click="selectIndex(selectedIndex + 1)">
          Next <ChevronRight aria-hidden="true" />
        </button>
      </nav>
      <p role="status" class="export-status">{{ busy ? 'Preparing your download…' : message }}</p>
      <p v-if="storageMessage" role="status" class="overflow-warning">{{ storageMessage }}</p>
    </section>

    <section class="editor-panel" aria-labelledby="editor-heading">
      <div class="section-header">
        <h2 id="editor-heading">Edit slide</h2>
        <div class="slide-editor-actions">
          <button type="button" :disabled="deck.slides.length >= limits.slides" @click="duplicateSlide">
            <Copy aria-hidden="true" /> Duplicate<span class="visually-hidden"> slide</span>
          </button>
          <button type="button" class="delete-slide" aria-label="Delete selected slide" :disabled="deck.slides.length <= 1" @click="removeSlide">
            <Trash2 aria-hidden="true" />
          </button>
        </div>
      </div>
      <label class="field">Title
        <input ref="titleField" v-model="active.title" :maxlength="limits.title" type="text" placeholder="Add a title" />
      </label>
      <label class="field">Slide text
        <textarea v-model="active.body" :maxlength="limits.body" rows="3" placeholder="Write a tip or explanation"></textarea>
      </label>
      <label class="field">Code
        <textarea v-model="active.code" :maxlength="limits.code" rows="5" class="code-input" spellcheck="false" autocapitalize="off" placeholder="Paste a snippet"></textarea>
      </label>
      <label class="field">Language
        <select v-model="active.language">
          <option v-for="(label, key) in languages" :key="key" :value="key">{{ label }}</option>
        </select>
      </label>
      <fieldset class="template-fieldset">
        <legend>Template</legend>
        <div class="template-options">
          <label v-for="(template, key) in templates" :key="key" class="template-option">
            <input v-model="active.template" type="radio" name="template" :value="key" class="visually-hidden" />
            <span class="template-card" :style="{ '--swatch-bg': template.background, '--swatch-accent': template.accent, '--swatch-text': template.title }" aria-hidden="true">
              <span class="swatch-line"></span><span class="swatch-line"></span><span class="swatch-line"></span>
              <Check v-if="active.template === key" class="template-check" />
            </span>
            {{ template.label }}
          </label>
        </div>
      </fieldset>
    </section>
  </main>
</template>
