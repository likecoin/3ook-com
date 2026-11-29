<template>
  <main class="gap-6 w-full max-w-3xl mx-auto px-4 pt-6 tablet:pt-10 pb-28">
    <header class="space-y-2">
      <h1
        class="text-2xl font-bold text-highlighted"
        v-text="$t('stickers_page_title')"
      />
      <p
        class="text-sm text-muted"
        v-text="$t('stickers_page_description')"
      />
    </header>

    <ul
      v-if="packs.length"
      class="grid tablet:grid-cols-2 gap-4"
    >
      <li
        v-for="pack in packs"
        :key="pack.manifest.identifier"
      >
        <NuxtLink
          class="flex items-center gap-4 p-4 rounded-lg bg-default ring ring-default hover:bg-elevated/50 transition-colors"
          :to="localeRoute({ name: 'stickers-packId', params: { packId: pack.manifest.identifier } })"
        >
          <img
            class="size-16 shrink-0 rounded-xl"
            :src="getStickerPackAssetPath(pack, pack.manifest.trayImage)"
            alt=""
            loading="lazy"
          >
          <div class="min-w-0 space-y-0.5">
            <h2
              class="font-bold text-highlighted break-words"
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
</template>

<script setup lang="ts">
import { getListedStickerPacks, getStickerPackAssetPath } from '~~/shared/constants/sticker-packs'

const { t: $t } = useI18n()
const config = useRuntimeConfig()
const localePath = useLocalePath()
const localeRoute = useLocaleRoute()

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
