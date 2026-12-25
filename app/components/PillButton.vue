<template>
  <UButton
    :label="label"
    :icon="icon"
    :to="to"
    :aria-label="ariaLabel"
    :variant="isActive ? 'solid' : 'outline'"
    :size="size"
    color="neutral"
    :ui="customizedUI"
  />
</template>

<script setup lang="ts">
import type { RouteLocationRaw } from 'vue-router'

const props = withDefaults(defineProps<{
  label?: string
  icon?: string
  to?: RouteLocationRaw
  ariaLabel?: string
  isActive?: boolean
  isStatic?: boolean
  // 'sm' keeps one size at every breakpoint, for pills nested under the header's.
  size?: 'md' | 'sm'
}>(), {
  isActive: false,
  isStatic: false,
  size: 'md',
})

const BUTTON_CLASS_BASE = [
  'rounded-full',
  'transition-all',
  '!ring-theme-black dark:!ring-muted',
]
const BUTTON_CLASS_ACTIVE = [
  'dark:bg-inverted',
]
const BUTTON_CLASS_INACTIVE = [
  'bg-(--app-bg)',
  'hover:bg-accented/80 hover:dark:bg-muted/80',
]

const SIZE_CLASSES = {
  md: {
    padding: ['px-2.5', 'laptop:px-4'],
    label: ['text-sm', 'laptop:text-base'],
    leadingIcon: ['laptop:size-6', 'translate-y-[1px]'],
  },
  sm: {
    padding: ['px-3'],
    label: ['text-sm'],
    leadingIcon: ['translate-y-[1px]'],
  },
}

const customizedUI = computed(() => {
  const sizeClasses = SIZE_CLASSES[props.size]
  const base: string[] = [
    ...BUTTON_CLASS_BASE,
    ...(props.isActive ? BUTTON_CLASS_ACTIVE : BUTTON_CLASS_INACTIVE),
  ]
  if (props.label) {
    base.push(...sizeClasses.padding)
  }
  if (props.isStatic) {
    base.push('pointer-events-none')
  }
  return {
    base,
    label: sizeClasses.label,
    leadingIcon: sizeClasses.leadingIcon,
  }
})
</script>
