<template>
  <UAlert
    v-if="mode === 'update-app'"
    :title="$t('sticker_pack_update_app_hint')"
    :actions="actions"
    icon="i-material-symbols-arrow-circle-down-outline-rounded"
    color="neutral"
    variant="outline"
    orientation="horizontal"
  />
</template>

<script setup lang="ts">
import type { StickerPack } from '~~/shared/types/sticker-pack'

const props = defineProps<{ pack: StickerPack }>()

const { t: $t } = useI18n()
const { isAndroid, appPlatform } = useAppDetection()
const { appStoreUrl, googlePlayUrl } = useAppDownloadUrls('sticker_pack')
const mode = useStickerPackCTAMode()

const actions = computed(() => [{
  label: $t('sticker_pack_cta_update_app'),
  to: isAndroid.value ? googlePlayUrl : appStoreUrl,
  target: '_blank' as const,
  rel: 'noopener noreferrer',
  onClick: handleClick,
}])

function handleClick() {
  useLogEvent('sticker_pack_cta_click', {
    pack_id: props.pack.manifest.identifier,
    platform: appPlatform.value,
    action: 'update_app',
  })
}
</script>
