<script setup lang="ts">
import { ref, watchEffect } from 'vue'
import type { Format, Slide } from './deck'
import { renderSlide } from './render'

const props = defineProps<{
  slide: Slide
  format: Format
  index: number
  count: number
  thumbnail?: boolean
}>()
const emit = defineEmits<{ fit: [fits: boolean] }>()
const canvas = ref<HTMLCanvasElement>()

watchEffect(() => {
  if (!canvas.value) return
  const { fits } = renderSlide(canvas.value, props.slide, props.format, props.index, props.count, props.thumbnail ? 300 : 1080)
  if (!props.thumbnail) emit('fit', fits)
})
</script>

<template>
  <canvas
    ref="canvas"
    :aria-hidden="thumbnail ? 'true' : undefined"
    :role="thumbnail ? undefined : 'img'"
    :aria-label="thumbnail ? undefined : `Slide ${index + 1} of ${count}: ${slide.title || 'Untitled slide'}`"
  />
</template>
