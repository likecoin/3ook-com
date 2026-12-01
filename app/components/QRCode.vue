<template>
  <img
    class="aspect-square rounded-lg"
    :src="src"
    :alt="label"
  >
</template>

<script setup lang="ts">
import { renderSVG } from 'uqr'

const props = defineProps<{
  value: string
  label: string
}>()

// Scanners need dark modules on a light quiet zone, so dark mode leaves the colours alone.
const src = computed(() => (
  `data:image/svg+xml,${encodeURIComponent(renderSVG(props.value, { border: 4 }))}`
))
</script>
