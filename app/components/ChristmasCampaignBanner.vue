<template>
  <!-- The CTA is a styled span, so the whole banner stays a single link. -->
  <NuxtLink
    ref="christmasCampaignBanner"
    :class="[
      'group relative flex overflow-hidden rounded-xl bg-[#5c1219] bg-cover bg-center',
      'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
      '[--art-w:min(34%,190px)] min-[22.5rem]:[--art-w:min(44%,190px)]',
      CHRISTMAS_CAMPAIGN_BANNER_HEIGHT_CLASS,
    ]"
    :style="{ backgroundImage: `url(${backgroundImageSrc})` }"
    :to="localeRoute({ name: 'member', query })"
    @click="handlePlusUpsellClick"
  >
    <div
      class="absolute inset-0 bg-linear-to-r from-[#250408]/56 via-[#250408]/32 via-36% to-transparent to-52%"
      aria-hidden="true"
    />

    <!-- The phone art is visible from 30px to the bottom of its 360px frame, so it is nudged up to centre what shows. -->
    <picture
      v-for="layer in artLayers"
      :key="layer.desktop"
      class="absolute inset-y-0 right-6 tablet:right-7 laptop:right-9 flex items-center w-(--art-w) tablet:w-auto pointer-events-none"
      aria-hidden="true"
    >
      <source
        :srcset="layer.desktop"
        media="(min-width: 48rem)"
        width="1488"
        height="600"
      >
      <img
        class="w-full h-auto -translate-y-[4.17%] tablet:h-full tablet:w-auto tablet:translate-y-0"
        :src="layer.mobile"
        alt=""
        width="490"
        height="360"
      >
    </picture>

    <!--
      On phones the art scales with the width, and the text stops 12px short of the devices,
      whose artwork is transparent on its left 20.8%.
      Below 360px the text shrinks a step so the eyebrow and CTA stay on one line.
    -->
    <div
      :class="[
        'relative',
        'flex flex-col justify-center items-start',
        'gap-1 tablet:gap-1.5 laptop:gap-2',
        'max-w-[calc(100%-20px-0.792*var(--art-w))] tablet:max-w-[50%] laptop:max-w-[56%]',
        'px-4 tablet:px-8 laptop:px-12',
      ]"
    >
      <p
        class="text-[11px]/4 min-[22.5rem]:text-xs tablet:text-sm laptop:text-base font-medium whitespace-nowrap text-[#e6d2a8]"
        v-text="$t('christmas_campaign_limited_offer')"
      />
      <i18n-t
        keypath="christmas_campaign_banner_title"
        tag="p"
        class="text-base min-[22.5rem]:text-lg tablet:text-2xl laptop:text-3xl desktop:text-4xl leading-tight font-bold text-theme-white break-keep text-balance"
      >
        <template #highlight>
          <span
            class="text-[#f2d58b]"
            v-text="$t('christmas_campaign_banner_title_highlight')"
          />
          <wbr>
        </template>
      </i18n-t>
      <span
        :class="[
          'mt-1 laptop:mt-2',
          'px-2.5 min-[22.5rem]:px-3 tablet:px-4 laptop:px-5',
          'py-1 tablet:py-1.5 laptop:py-2',
          'rounded-full bg-[#f2d58b] text-theme-black',
          'transition-colors group-hover:bg-[#f8e6b4] group-focus-visible:bg-[#f8e6b4]',
          'text-[11px]/4 min-[22.5rem]:text-xs tablet:text-sm laptop:text-base font-bold whitespace-nowrap',
        ]"
        v-text="$t('plus_subscribe_cta_start_free_trial', { days: 7 })"
      />
    </div>
  </NuxtLink>
</template>

<script setup lang="ts">
import type { PlusUpsellSource } from '~~/shared/constants/analytics'
import backgroundImageSrc from '~/assets/images/christmas-2026/background.webp'
import decorationsDesktopImageSrc from '~/assets/images/christmas-2026/decorations-desktop.webp'
import decorationsMobileImageSrc from '~/assets/images/christmas-2026/decorations-mobile.webp'
import devicesDesktopImageSrc from '~/assets/images/christmas-2026/devices-desktop.webp'
import devicesMobileImageSrc from '~/assets/images/christmas-2026/devices-mobile.webp'

const props = defineProps<{
  source: PlusUpsellSource
}>()

const localeRoute = useLocaleRoute()
const { isApp } = useAppDetection()

const artLayers = [
  { desktop: devicesDesktopImageSrc, mobile: devicesMobileImageSrc },
  { desktop: decorationsDesktopImageSrc, mobile: decorationsMobileImageSrc },
]

const query = getChristmasCampaignBannerQuery({ isApp: isApp.value, source: props.source })

const { handlePlusUpsellClick } = usePlusUpsellSlot({
  templateRef: 'christmasCampaignBanner',
  slot: query.ll_medium,
  source: props.source,
})
</script>
