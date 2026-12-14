<template>
  <div>
    <div
      v-if="pack.isListed"
      class="section-container pt-4"
    >
      <PillButton
        :to="localeRoute({ name: 'stickers' })"
        :aria-label="$t('sticker_pack_back_button')"
        icon="i-material-symbols-arrow-back-rounded"
      />
    </div>

    <main class="section-container grid laptop:grid-cols-[320px_minmax(0,1fr)] items-start gap-x-10 gap-y-6 tablet:gap-y-10 pt-6 pb-28">
      <div class="col-span-full flex flex-col gap-6">
        <StickerPackUpdateAlert :pack="pack" />

        <header class="grid grid-cols-[auto_1fr] tablet:grid-rows-[auto_1fr] items-center tablet:items-start gap-x-4 tablet:gap-x-5 laptop:gap-x-9">
          <StickerPackAvatar
            class="size-21 tablet:size-28 laptop:size-32 tablet:row-span-2"
            :pack="pack"
          />
          <h1
            class="min-w-0 tablet:pt-3.5 text-4xl tablet:text-5xl laptop:text-[3.5rem] text-highlighted font-black leading-tight wrap-anywhere"
            v-text="name"
          />
          <p
            class="col-span-full tablet:col-span-1 tablet:col-start-2 mt-3.5 tablet:mt-1.5 text-muted tablet:text-lg wrap-anywhere"
            v-text="$t('sticker_pack_summary', { publisher, count: stickers.length })"
          />
        </header>
      </div>

      <aside class="empty:hidden laptop:sticky laptop:top-5 flex flex-col gap-3 p-4 bg-white dark:bg-elevated rounded-lg shadow-[0px_10px_20px_0px_rgba(0,0,0,0.04)]">
        <StickerPackCTA :pack="pack" />
        <StickerPackSignal
          v-if="pack.signal"
          :pack="pack"
        />
        <UButton
          v-if="libraryRoute"
          :label="$t('sticker_pack_library_link')"
          :to="libraryRoute"
          color="neutral"
          variant="outline"
          size="xl"
          block
        />
      </aside>

      <section>
        <h2
          class="mb-3 text-lg font-bold text-highlighted"
          v-text="$t('sticker_pack_preview_title')"
        />
        <ul class="grid grid-cols-3 tablet:grid-cols-4 desktop:grid-cols-6 gap-3 laptop:gap-4">
          <li
            v-for="sticker in stickers"
            :key="sticker.image"
            class="p-2 pb-2.5 text-center bg-default ring ring-default rounded-xl"
          >
            <img
              class="w-full h-auto aspect-square p-1 object-contain"
              :src="getStickerPackAssetPath(pack, sticker.image)"
              :alt="sticker.accessibilityText || sticker.emojis.join('')"
              width="512"
              height="512"
              loading="lazy"
              decoding="async"
            >
            <p
              v-if="sticker.accessibilityText"
              class="mt-1.5 text-[13px] font-semibold text-highlighted truncate"
              aria-hidden="true"
              v-text="sticker.accessibilityText"
            />
          </li>
        </ul>
      </section>
    </main>
  </div>
</template>

<script setup lang="ts">
import { getStickerPack, getStickerPackAssetPath, isStickerPackLibraryPath } from '~~/shared/constants/sticker-packs'

const { t: $t } = useI18n()
const config = useRuntimeConfig()
const localePath = useLocalePath()
const localeRoute = useLocaleRoute()
const getRouteParam = useRouteParam()
const { appPlatform } = useAppDetection()

const stickerPack = getStickerPack(getRouteParam('packId'))
if (!stickerPack) {
  throw createError({ statusCode: 404, message: $t('error_page_not_found'), fatal: true })
}
const pack = stickerPack
const { identifier, name, publisher, stickers } = pack.manifest

const libraryRoute = computed(() => {
  if (!pack.libraryPath || !isStickerPackLibraryPath(pack.libraryPath)) return undefined
  const route = localeRoute(pack.libraryPath)
  // Link tags only: a UTM here would override the external one carried from the landing URL.
  return route && {
    path: route.path,
    query: { ...route.query, ll_medium: 'sticker-library', ll_source: 'stickers' },
    hash: route.hash,
  }
})

const pageDescription = $t('sticker_pack_page_description', { name })
const canonicalURL = `${config.public.baseURL}${localePath({ name: 'stickers-packId', params: { packId: identifier } })}`
const ogImagePath = pack.ogImage ? getStickerPackAssetPath(pack, pack.ogImage) : '/images/og/default.jpg'
const ogImageURL = `${config.public.baseURL}${ogImagePath}`

useHead({
  title: name,
  meta: [
    { name: 'description', content: pageDescription },
    { property: 'og:title', content: name },
    { property: 'og:description', content: pageDescription },
    { property: 'og:image', content: ogImageURL },
    { name: 'twitter:card', content: 'summary_large_image' },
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
