<template>
  <div>
    <div
      v-if="!isApp"
      class="section-container pt-4"
    >
      <StoreHeaderLogo
        :to="localeRoute({ name: 'store' })"
        :is-library-tab="false"
      />
    </div>

    <main class="section-container flex flex-col gap-6 tablet:gap-10 pt-6 pb-28">
      <header>
        <h1
          class="text-4xl tablet:text-5xl laptop:text-[3.5rem] text-highlighted font-black leading-tight"
          v-text="$t('stickers_page_title')"
        />
        <p
          class="mt-2 tablet:mt-1.5 text-muted tablet:text-lg"
          v-text="$t('stickers_page_description')"
        />
      </header>

      <ul
        v-if="packs.length"
        class="grid tablet:grid-cols-2 desktop:grid-cols-3 gap-4"
      >
        <li
          v-for="pack in packs"
          :key="pack.manifest.identifier"
          class="min-w-0"
        >
          <NuxtLink
            class="flex flex-col gap-4 h-full p-4 bg-white dark:bg-elevated hover:bg-elevated/50 rounded-lg shadow-[0px_10px_20px_0px_rgba(0,0,0,0.04)] transition-colors"
            :to="localeRoute({ name: 'stickers-packId', params: { packId: pack.manifest.identifier } })"
          >
            <div class="flex items-center gap-4">
              <StickerPackAvatar
                class="size-16"
                :pack="pack"
                loading="lazy"
              />
              <div class="min-w-0">
                <h2
                  class="text-lg font-bold text-highlighted truncate"
                  v-text="pack.manifest.name"
                />
                <p
                  class="text-sm text-muted truncate"
                  v-text="$t('sticker_pack_summary', { publisher: pack.manifest.publisher, count: pack.manifest.stickers.length })"
                />
              </div>
            </div>
            <div class="grid grid-cols-4 gap-2">
              <img
                v-for="sticker in pack.manifest.stickers.slice(0, PREVIEW_STICKER_COUNT)"
                :key="sticker.image"
                class="w-full aspect-square object-contain"
                :src="getStickerPackAssetPath(pack, sticker.image)"
                alt=""
                width="512"
                height="512"
                loading="lazy"
                decoding="async"
              >
            </div>
          </NuxtLink>
        </li>
      </ul>

      <div
        v-else
        class="flex flex-col items-center gap-2 py-16 text-center"
      >
        <h2
          class="text-xl font-bold text-highlighted"
          v-text="$t('stickers_page_empty_title')"
        />
        <p
          class="text-muted"
          v-text="$t('stickers_page_empty_description')"
        />
      </div>
    </main>
  </div>
</template>

<script setup lang="ts">
import { getListedStickerPacks, getStickerPackAssetPath } from '~~/shared/constants/sticker-packs'

const PREVIEW_STICKER_COUNT = 4

const { t: $t } = useI18n()
const config = useRuntimeConfig()
const localePath = useLocalePath()
const localeRoute = useLocaleRoute()
const { isApp } = useAppDetection()

const packs = getListedStickerPacks()

const pageTitle = $t('stickers_page_title')
const pageDescription = $t('stickers_page_description')
const canonicalURL = `${config.public.baseURL}${localePath({ name: 'stickers' })}`
const ogImageURL = `${config.public.baseURL}/images/og/default.jpg`

useHead({
  title: pageTitle,
  meta: [
    { name: 'description', content: pageDescription },
    { property: 'og:title', content: pageTitle },
    { property: 'og:description', content: pageDescription },
    { property: 'og:image', content: ogImageURL },
    { property: 'og:url', content: canonicalURL },
    { property: 'og:type', content: 'website' },
    ...(packs.length ? [] : [{ name: 'robots', content: 'noindex, nofollow' }]),
  ],
  link: [
    { rel: 'canonical', href: canonicalURL },
  ],
})
</script>
