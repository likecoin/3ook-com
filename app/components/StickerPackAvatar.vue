<template>
  <div class="flex items-center justify-center shrink-0 bg-white border-2 border-theme-black dark:border-muted rounded-full overflow-hidden">
    <img
      class="size-4/5 object-contain"
      :src="getStickerPackAssetPath(pack, pack.manifest.trayImage)"
      :loading="loading"
      alt=""
    >
  </div>
</template>

<script setup lang="ts">
import { getStickerPackAssetPath } from '~~/shared/constants/sticker-packs'
import type { StickerPack } from '~~/shared/types/sticker-pack'

defineProps<{ pack: StickerPack, loading?: 'lazy' }>()
</script>
