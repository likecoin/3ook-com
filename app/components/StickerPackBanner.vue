<template>
  <UAlert
    v-if="pack"
    :title="$t('sticker_pack_banner_title')"
    :description="$t('sticker_pack_banner_description', { name: pack.manifest.name })"
    :avatar="{ src: getStickerPackAssetPath(pack, pack.manifest.trayImage), alt: '' }"
    :actions="actions"
    :close="{
      variant: 'ghost',
      color: 'neutral',
      ui: { base: 'rounded-full' },
    }"
    color="neutral"
    variant="subtle"
    :ui="{
      root: 'rounded-xl',
      title: 'font-bold text-highlighted text-lg',
      description: 'break-words',
      avatar: 'size-12 rounded-xl bg-transparent',
    }"
    @update:open="handleDismiss"
  />
</template>

<script setup lang="ts">
import { getStickerPackAssetPath } from '~~/shared/constants/sticker-packs'

const { t: $t } = useI18n()
const localeRoute = useLocaleRoute()
const { appPlatform } = useAppDetection()
const { pack, dismiss } = useStickerPackBanner()

const actions = computed(() => pack.value
  ? [{
      label: $t('sticker_pack_banner_cta'),
      to: localeRoute({ name: 'stickers-packId', params: { packId: pack.value.manifest.identifier } }),
      color: 'primary' as const,
      trailingIcon: 'i-material-symbols-arrow-forward-rounded',
      onClick: () => logEvent('sticker_pack_banner_cta_click'),
    }]
  : [])

function logEvent(name: string) {
  useLogEvent(name, { pack_id: pack.value?.manifest.identifier, platform: appPlatform.value })
}

function handleDismiss() {
  logEvent('sticker_pack_banner_dismiss')
  dismiss()
}
</script>
