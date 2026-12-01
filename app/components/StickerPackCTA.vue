<template>
  <div
    v-if="mode !== 'update-app'"
    class="flex flex-col gap-3"
  >
    <USkeleton
      v-if="!mode"
      class="h-10 w-full"
    />

    <UButton
      v-else-if="mode === 'native'"
      :label="$t('sticker_pack_cta_add')"
      icon="i-simple-icons-whatsapp"
      size="xl"
      :loading="isPending"
      block
      @click="handleAdd"
    />

    <template v-else-if="mode === 'ios'">
      <div class="grid tablet:max-laptop:grid-cols-2 gap-3">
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
      <UFieldGroup class="w-full">
        <UInput
          class="w-full"
          :model-value="pageURL"
          :aria-label="$t('sticker_pack_desktop_hint')"
          size="xl"
          readonly
          @focus="($event.target as HTMLInputElement).select()"
        />
        <UButton
          class="ring"
          :aria-label="$t('share_button_hint_copy_link')"
          icon="i-material-symbols-content-copy-outline-rounded"
          color="neutral"
          variant="outline"
          size="xl"
          @click="handleCopy"
        />
        <UModal
          :title="$t('sticker_pack_qr_code_title')"
          :description="$t('sticker_pack_qr_code_description')"
          :ui="{ content: 'max-w-sm', body: 'flex justify-center' }"
        >
          <UButton
            class="ring"
            :aria-label="$t('sticker_pack_qr_code_button')"
            icon="i-material-symbols-qr-code-rounded"
            color="neutral"
            variant="outline"
            size="xl"
            @click="logClick('show_qr_code')"
          />

          <template #body>
            <div class="size-64">
              <LazyQRCode
                :value="pageURL"
                :label="$t('sticker_pack_qr_code_alt')"
              />
            </div>
          </template>
        </UModal>
      </UFieldGroup>
    </template>
  </div>
</template>

<script setup lang="ts">
import type { StickerPack } from '~~/shared/types/sticker-pack'
import type { StickerPackErrorCode, StickerPackResult } from '~/composables/use-whatsapp-stickers'

const props = defineProps<{ pack: StickerPack }>()

const { t: $t } = useI18n()
const config = useRuntimeConfig()
const localePath = useLocalePath()
const toast = useToast()
const { appPlatform } = useAppDetection()
const mode = useStickerPackCTAMode()
const { isPending, addPack } = useWhatsAppStickers()
const { appStoreUrl, googlePlayUrl, params: downloadParams } = useAppDownloadUrls('sticker_pack')

const packId = computed(() => props.pack.manifest.identifier)
const pageURL = computed(() => (
  `${config.public.baseURL}${localePath({ name: 'stickers-packId', params: { packId: packId.value } })}`
))

const ERROR_MESSAGE_KEYS: Partial<Record<StickerPackErrorCode, string>> = {
  whatsapp_not_installed: 'sticker_pack_error_whatsapp_not_installed',
  download_failed: 'sticker_pack_error_download_failed',
}

function getToastOptions({ status, code }: StickerPackResult) {
  switch (status) {
    case 'handedOff':
      return {
        title: $t('sticker_pack_status_handed_off'),
        duration: 8000,
        icon: 'i-material-symbols-info-rounded',
        color: 'info' as const,
      }
    case 'added':
      return {
        title: $t('sticker_pack_status_added'),
        duration: 3000,
        icon: 'i-material-symbols-check-circle',
        color: 'success' as const,
      }
    case 'error':
      return {
        title: $t(ERROR_MESSAGE_KEYS[code || 'unknown'] || 'sticker_pack_error_generic'),
        duration: 8000,
        icon: 'i-material-symbols-error-circle-rounded',
        color: 'error' as const,
      }
    default:
      return undefined
  }
}

let toastId: string | number | undefined

function getEventParams() {
  return { pack_id: packId.value, platform: appPlatform.value }
}

function logClick(action: 'add' | 'open_app' | 'download_app' | 'copy_link' | 'show_qr_code') {
  useLogEvent('sticker_pack_cta_click', { ...getEventParams(), action })
}

function handleDownload() {
  logClick('download_app')
  useLogEvent('app_download_click', { store: 'app_store', placement: 'sticker_pack', ...downloadParams })
}

async function handleCopy() {
  logClick('copy_link')
  const isCopied = await copyTextToClipboard(pageURL.value)
  toast.add({
    title: $t(isCopied ? 'copy_link_success' : 'copy_link_failed'),
    duration: 3000,
    icon: isCopied ? 'i-material-symbols-link-rounded' : 'i-material-symbols-error-circle-rounded',
    color: isCopied ? 'success' : 'error',
  })
}

let isUnmounted = false
onBeforeUnmount(() => {
  isUnmounted = true
})

async function handleAdd() {
  if (isPending.value) return
  logClick('add')
  if (toastId !== undefined) toast.remove(toastId)
  const packResult = await addPack(packId.value)
  // Leaving the page settles the request too, which says nothing about the pack.
  if (isUnmounted) return
  const toastOptions = getToastOptions(packResult)
  toastId = toastOptions && toast.add(toastOptions).id
  useLogEvent('sticker_pack_result', {
    ...getEventParams(),
    status: packResult.status,
    code: packResult.code,
  })
}
</script>
