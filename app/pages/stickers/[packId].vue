<template>
  <StickerPackThemedPage
    v-if="theme"
    :pack="pack"
    :theme="theme"
    :library-path="libraryPath"
  />
  <main
    v-else
    class="gap-6 w-full max-w-3xl mx-auto px-4 pt-6 tablet:pt-10 pb-28"
  >
    <header class="flex items-center gap-4">
      <img
        class="size-20 shrink-0 rounded-2xl"
        :src="getStickerPackAssetPath(pack, pack.manifest.trayImage)"
        alt=""
      >
      <div class="min-w-0 space-y-1">
        <h1
          class="text-2xl font-bold text-highlighted break-words"
          v-text="pack.manifest.name"
        />
        <p
          class="text-sm text-muted break-words"
          v-text="pack.manifest.publisher"
        />
        <p
          class="text-sm text-muted"
          v-text="$t('sticker_pack_sticker_count', { count: pack.manifest.stickers.length })"
        />
      </div>
    </header>

    <StickerPackCTA :pack="pack" />

    <StickerPackSignal
      v-if="pack.signal"
      :pack="pack"
    />

    <ul class="grid grid-cols-3 tablet:grid-cols-4 gap-4">
      <li
        v-for="sticker in pack.manifest.stickers"
        :key="sticker.image"
      >
        <img
          class="w-full aspect-square object-contain"
          :src="getStickerPackAssetPath(pack, sticker.image)"
          :alt="sticker.accessibilityText || sticker.emojis.join('')"
          loading="lazy"
          decoding="async"
        >
      </li>
    </ul>

    <UButton
      v-if="libraryPath"
      class="self-start"
      :label="$t('sticker_pack_library_link')"
      :to="getStickerPackRoute(libraryPath, 'sticker-library')"
      color="neutral"
      variant="outline"
      size="xl"
    />
  </main>
</template>

<script setup lang="ts">
import { getStickerPackTheme } from '~~/shared/constants/sticker-pack-themes'
import { getStickerPack, getStickerPackAssetPath, isStickerPackLibraryPath } from '~~/shared/constants/sticker-packs'

const { t: $t } = useI18n()
const config = useRuntimeConfig()
const localePath = useLocalePath()
const getStickerPackRoute = useStickerPackRoute()
const getRouteParam = useRouteParam()
const { appPlatform } = useAppDetection()

const stickerPack = getStickerPack(getRouteParam('packId'))
if (!stickerPack) {
  throw createError({ statusCode: 404, message: $t('error_page_not_found'), fatal: true })
}
const pack = stickerPack
const { identifier, name } = pack.manifest
const theme = getStickerPackTheme(identifier)

const libraryPath = pack.libraryPath && isStickerPackLibraryPath(pack.libraryPath)
  ? pack.libraryPath
  : undefined

const pageDescription = $t('sticker_pack_page_description', { name })
const canonicalURL = `${config.public.baseURL}${localePath({ name: 'stickers-packId', params: { packId: identifier } })}`
const ogImageURL = `${config.public.baseURL}/images/og/default.jpg`

useHead({
  title: name,
  meta: [
    { name: 'description', content: pageDescription },
    { property: 'og:title', content: name },
    { property: 'og:description', content: pageDescription },
    { property: 'og:image', content: ogImageURL },
    { property: 'og:url', content: canonicalURL },
    { property: 'og:type', content: 'website' },
    ...(pack.isListed ? [] : [{ name: 'robots', content: 'noindex, nofollow' }]),
  ],
  link: [
    { rel: 'canonical', href: canonicalURL },
  ],
})

onMounted(() => {
  useLogEvent('sticker_pack_view', { pack_id: identifier, platform: appPlatform.value })
})
</script>
