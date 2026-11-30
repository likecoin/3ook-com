<template>
  <UCard :ui="{ body: 'flex flex-col gap-3' }">
    <USkeleton
      v-if="!mode"
      class="h-10 w-full"
    />

    <div v-else-if="mode === 'native'">
      <UButton
        :label="$t('sticker_pack_cta_add')"
        icon="i-simple-icons-whatsapp"
        size="xl"
        :loading="isPending"
        block
        @click="handleAdd"
      />
      <div role="status">
        <UAlert
          v-if="notice"
          class="mt-3"
          :title="notice.text"
          :color="notice.color"
          variant="subtle"
        />
      </div>
    </div>

    <template v-else-if="mode === 'update-app'">
      <p
        class="text-sm text-muted"
        v-text="$t('sticker_pack_update_app_hint')"
      />
      <UButton
        :label="$t('sticker_pack_cta_update_app')"
        :to="isAndroid ? googlePlayUrl : appStoreUrl"
        target="_blank"
        rel="noopener noreferrer"
        size="xl"
        block
        @click="logClick('update_app')"
      />
    </template>

    <template v-else-if="mode === 'ios'">
      <div class="grid tablet:grid-cols-2 gap-3">
        <UButton
          :label="$t('sticker_pack_cta_open_app')"
          :to="getStickerPackAppSchemeURL(packId)"
          size="xl"
          external
          block
          @click="logClick('open_app')"
        />
        <UButton
          :label="$t('sticker_pack_cta_download_app')"
          :to="appStoreUrl"
          target="_blank"
          rel="noopener noreferrer"
          color="neutral"
          variant="outline"
          size="xl"
          block
          @click="handleDownload"
        />
      </div>
      <p
        class="text-sm text-muted"
        v-text="$t(pack.isListed ? 'sticker_pack_ios_hint' : 'sticker_pack_ios_unlisted_hint')"
      />
      <p
        class="text-sm text-muted"
        v-text="$t('sticker_pack_ios_older_app_hint')"
      />
    </template>

    <template v-else-if="mode === 'android'">
      <UButton
        :label="$t('sticker_pack_cta_open_app')"
        :to="getStickerPackAndroidIntentURL(packId, googlePlayUrl)"
        size="xl"
        external
        block
        @click="logClick('open_app')"
      />
      <p
        class="text-sm text-muted"
        v-text="$t('sticker_pack_android_hint')"
      />
    </template>

    <template v-else>
      <p
        class="text-sm text-muted"
        v-text="$t('sticker_pack_desktop_hint')"
      />
      <p
        class="px-3 py-2 text-sm font-medium text-highlighted bg-elevated rounded-md break-all select-all"
        v-text="pageURL"
      />
    </template>
  </UCard>
</template>

<script setup lang="ts">
import { useMounted } from '@vueuse/core'
import type { StickerPack } from '~~/shared/types/sticker-pack'
import type { StickerPackErrorCode, StickerPackResult } from '~/composables/use-whatsapp-stickers'

const props = defineProps<{ pack: StickerPack }>()

const { t: $t } = useI18n()
const config = useRuntimeConfig()
const localePath = useLocalePath()
const { isAndroid, isNativeBridge, appPlatform } = useAppDetection()
const { isSupported, isPending, addPack } = useWhatsAppStickers()
const { appStoreUrl, googlePlayUrl, params: downloadParams } = useAppDownloadUrls('sticker_pack')

const packId = computed(() => props.pack.manifest.identifier)
const pageURL = computed(() => (
  `${config.public.baseURL}${localePath({ name: 'stickers-packId', params: { packId: packId.value } })}`
))

// The server can't see the bridge or touch support,
// so nothing is chosen until mount, which keeps hydration stable.
const isMounted = useMounted()
const mode = computed(() => {
  if (!isMounted.value) return undefined
  return getStickerPackCTAMode({
    isNativeBridge: isNativeBridge.value,
    isSupported: isSupported.value,
    userAgent: navigator.userAgent,
    maxTouchPoints: navigator.maxTouchPoints,
  })
})

const result = ref<StickerPackResult>()

const ERROR_MESSAGE_KEYS: Partial<Record<StickerPackErrorCode, string>> = {
  whatsapp_not_installed: 'sticker_pack_error_whatsapp_not_installed',
  download_failed: 'sticker_pack_error_download_failed',
}

const notice = computed(() => {
  switch (result.value?.status) {
    case 'handedOff':
      return { text: $t('sticker_pack_status_handed_off'), color: 'info' as const }
    case 'added':
      return { text: $t('sticker_pack_status_added'), color: 'success' as const }
    case 'error': {
      const key = ERROR_MESSAGE_KEYS[result.value.code || 'unknown'] || 'sticker_pack_error_generic'
      return { text: $t(key), color: 'error' as const }
    }
    default:
      return undefined
  }
})

function getEventParams() {
  return { pack_id: packId.value, platform: appPlatform.value }
}

function logClick(action: 'add' | 'update_app' | 'open_app' | 'download_app') {
  useLogEvent('sticker_pack_cta_click', { ...getEventParams(), action })
}

function handleDownload() {
  logClick('download_app')
  useLogEvent('app_download_click', { store: 'app_store', placement: 'sticker_pack', ...downloadParams })
}

let isUnmounted = false
onBeforeUnmount(() => {
  isUnmounted = true
})

async function handleAdd() {
  if (isPending.value) return
  logClick('add')
  result.value = undefined
  const packResult = await addPack(packId.value)
  // Leaving the page settles the request too, which says nothing about the pack.
  if (isUnmounted) return
  result.value = packResult
  useLogEvent('sticker_pack_result', {
    ...getEventParams(),
    status: packResult.status,
    code: packResult.code,
  })
}
</script>
