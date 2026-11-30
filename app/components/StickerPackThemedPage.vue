<template>
  <main :style="colorStyle">
    <section class="sticker-hero relative isolate overflow-hidden text-white">
      <div class="relative flex items-center w-full max-w-5xl min-h-93 tablet:min-h-110 mx-auto px-4 py-6">
        <div
          class="sticker-hero__ring absolute -z-20 top-11 -right-24 tablet:right-8 size-75 tablet:size-90 rounded-full"
          aria-hidden="true"
        />
        <img
          class="absolute -z-10 top-2.5 -right-16.5 tablet:right-4 w-auto max-w-none h-93 tablet:h-110 drop-shadow-xl pointer-events-none"
          :src="getAssetURL(theme.hero.image.src)"
          :width="theme.hero.image.width"
          :height="theme.hero.image.height"
          alt=""
          fetchpriority="high"
        >

        <div class="sticker-hero__text relative flex flex-col items-start w-3/5 max-w-65 tablet:max-w-90">
          <div
            class="flex flex-col items-start"
            :lang="theme.lang"
          >
            <img
              class="w-26 tablet:w-32 h-auto -ml-2 drop-shadow-md"
              :src="getAssetURL(theme.hero.logo.src)"
              :width="theme.hero.logo.width"
              :height="theme.hero.logo.height"
              :alt="pack.manifest.name"
            >
            <p
              class="mt-1.5 text-xs text-(--sticker-ink-muted) tracking-wider"
              v-text="theme.hero.byline"
            />
            <h1 class="mt-2.5 text-[28px] tablet:text-4xl font-extrabold leading-9 tablet:leading-12 tracking-wider">
              <span v-text="theme.hero.title" />
              <span
                v-if="isInLibrary"
                class="block"
              >
                <em
                  class="text-(--sticker-accent) not-italic"
                  v-text="theme.hero.offer.accent"
                /><span v-text="theme.hero.offer.text" />
              </span>
            </h1>
            <p
              v-if="isInLibrary"
              class="mt-2 text-sm tablet:text-base tracking-wide"
            >
              <span
                v-for="line in theme.hero.description"
                :key="line"
                class="block"
                v-text="line"
              />
            </p>
          </div>

          <span
            v-if="isInLibrary"
            class="mt-3 px-2.5 py-0.5 text-[13px] font-bold text-(--sticker-ink) bg-(--sticker-accent) rounded-full"
            v-text="deadlineLabel"
          />
          <UButton
            class="mt-4 whitespace-nowrap text-theme-black bg-theme-cyan hover:bg-theme-cyan/90 active:bg-theme-cyan/90"
            v-bind="heroCTA"
            trailing-icon="i-material-symbols-arrow-forward-rounded"
            color="neutral"
            size="xl"
          />
        </div>
      </div>
    </section>

    <!-- Hidden panels stay mounted, so the server renders all of them. -->
    <UTabs
      class="w-full max-w-5xl mx-auto px-4 pt-4 pb-28"
      default-value="stickers"
      :items="tabItems"
      :unmount-on-hide="false"
      color="neutral"
      size="lg"
      :ui="{ list: 'tablet:w-96 tablet:mx-auto', trigger: 'data-[state=inactive]:text-toned' }"
    >
      <template #stickers>
        <StickerPackCTA
          class="w-full max-w-2xl mx-auto mt-2"
          :pack="pack"
        />
        <StickerPackSignal
          v-if="pack.signal"
          class="w-full max-w-2xl mx-auto mt-3"
          :pack="pack"
        />

        <div class="flex items-baseline justify-between gap-3 mt-6 mb-3">
          <h2
            class="sticker-heading text-lg font-bold text-highlighted"
            :lang="theme.lang"
            v-text="theme.stickersTitle"
          />
          <span
            class="text-xs text-muted"
            v-text="$t('sticker_pack_theme_sticker_count', { count: pack.manifest.stickers.length })"
          />
        </div>
        <ul
          class="grid grid-cols-3 tablet:grid-cols-4 laptop:grid-cols-6 gap-2.5 tablet:gap-4"
          :lang="theme.lang"
        >
          <li
            v-for="sticker in pack.manifest.stickers"
            :key="sticker.image"
            class="p-2 pb-2.5 text-center bg-default ring ring-default rounded-xl"
          >
            <img
              class="sticker-tile w-full h-auto aspect-square p-1 object-contain rounded-lg"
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
      </template>

      <template #intro>
        <div class="grid tablet:grid-cols-2 gap-4 mt-2">
          <div
            class="sticker-agent relative min-h-55 p-4 pr-[46%] text-white rounded-xl overflow-hidden"
            :lang="theme.lang"
          >
            <img
              class="absolute -bottom-10 -right-3.5 laptop:right-4 w-auto max-w-none h-65"
              :src="getAssetURL(theme.intro.agent.image.src)"
              :width="theme.intro.agent.image.width"
              :height="theme.intro.agent.image.height"
              alt=""
              loading="lazy"
            >
            <h2
              class="text-xl font-extrabold tracking-wider"
              v-text="theme.intro.agent.name"
            />
            <p
              class="mt-1.5 text-[13px] leading-5 text-(--sticker-ink-muted) tracking-wide"
              v-text="theme.intro.agent.description"
            />
            <ul class="flex flex-wrap gap-1 mt-2">
              <li
                v-for="tag in theme.intro.agent.tags"
                :key="tag"
                class="px-2 py-0.5 text-xs text-(--sticker-accent) bg-(--sticker-accent)/18 rounded-full"
                v-text="tag"
              />
            </ul>
          </div>

          <div
            class="flex flex-col gap-4"
            :lang="theme.lang"
          >
            <blockquote class="sticker-quote relative flex flex-col justify-center grow py-4 pl-5 pr-4 font-semibold leading-6.5 text-(--sticker-accent-ink) bg-(--sticker-accent-soft) rounded-xl">
              <p v-text="theme.intro.quote.text" />
              <footer
                class="mt-1.5 text-xs font-normal"
                v-text="theme.intro.quote.source"
              />
            </blockquote>
            <dl class="grid grid-cols-3 gap-2 text-center">
              <div
                v-for="stat in theme.intro.stats"
                :key="stat.label"
                class="flex flex-col-reverse px-2 py-3 bg-(--sticker-ink) rounded-xl"
              >
                <dt
                  class="text-xs text-(--sticker-ink-muted)"
                  v-text="stat.label"
                />
                <dd
                  class="text-[22px] font-extrabold leading-7 text-(--sticker-accent)"
                  v-text="stat.value"
                />
              </div>
            </dl>
          </div>
        </div>

        <section
          v-for="section in theme.intro.sections"
          :key="section.title"
          class="max-w-2xl mx-auto mt-8"
          :lang="theme.lang"
        >
          <h2
            class="sticker-heading mb-2 text-lg font-bold text-highlighted"
            v-text="section.title"
          />
          <p
            class="text-[15px] leading-6.5 text-default tracking-wide"
            v-text="section.text"
          />
        </section>

        <div class="max-w-2xl mx-auto mt-8 px-4 py-5 text-center bg-(--sticker-accent-soft) rounded-xl">
          <p
            class="mb-3 text-[15px] font-semibold text-(--sticker-ink)"
            :lang="theme.lang"
          >
            <span
              v-for="line in theme.intro.ending.lines"
              :key="line"
              class="block"
              v-text="line"
            />
          </p>
          <UButton
            class="text-theme-cyan bg-theme-black hover:bg-theme-black/90 active:bg-theme-black/90"
            :label="$t('sticker_pack_theme_start_reading')"
            :to="getStickerPackRoute(`/library/${theme.intro.ending.classId}`, 'sticker-intro')"
            trailing-icon="i-material-symbols-arrow-forward-rounded"
            color="neutral"
            size="xl"
          />
        </div>
      </template>

      <template #books>
        <div class="flex items-center justify-between gap-3 mt-2">
          <h2
            class="sticker-heading text-lg font-bold text-highlighted"
            :lang="theme.lang"
            v-text="theme.booksTitle"
          />
          <UBadge
            v-if="isInLibrary"
            class="rounded-full"
            :label="deadlineLabel"
            color="secondary"
            variant="subtle"
          />
        </div>
        <section
          v-for="group in theme.bookGroups"
          :key="group.title"
          :lang="theme.lang"
        >
          <div class="flex items-baseline justify-between gap-2 mt-6 mb-3">
            <h3
              class="text-sm font-semibold text-highlighted"
              v-text="group.title"
            />
            <span
              class="text-xs text-muted"
              v-text="group.note"
            />
          </div>
          <ul
            :class="[
              'grid tablet:grid-cols-4 laptop:grid-cols-6 gap-x-3 gap-y-5 tablet:gap-x-4',
              group.isOmnibus ? 'grid-cols-2' : 'grid-cols-3',
            ]"
          >
            <li
              v-for="book in group.books"
              :key="book.classId"
            >
              <NuxtLink
                class="block"
                :to="getStickerPackRoute(`/library/${book.classId}`, 'sticker-books')"
              >
                <div class="relative">
                  <img
                    class="w-full h-auto aspect-2/3 object-cover rounded-xs shadow-md"
                    :src="getAssetURL(`covers/v${book.volume}.webp`)"
                    alt=""
                    width="400"
                    height="600"
                    loading="lazy"
                    decoding="async"
                  >
                  <span
                    class="absolute top-1.5 left-1.5 px-1.5 text-[11px] font-bold leading-5 text-(--sticker-accent) bg-(--sticker-ink) rounded-sm"
                    v-text="book.volume.replace('-', '–')"
                  />
                </div>
                <p
                  class="mt-2 text-sm font-semibold text-highlighted line-clamp-2"
                  v-text="book.title"
                />
              </NuxtLink>
            </li>
          </ul>
        </section>
      </template>
    </UTabs>
  </main>
</template>

<script setup lang="ts">
import { getStickerPackAssetPath } from '~~/shared/constants/sticker-packs'
import type { StickerPack } from '~~/shared/types/sticker-pack'
import type { StickerPackTheme } from '~~/shared/types/sticker-pack-theme'

const props = defineProps<{
  pack: StickerPack
  theme: StickerPackTheme
  libraryPath?: string
}>()

const { t: $t } = useI18n()
const getStickerPackRoute = useStickerPackRoute()

// Carried in the payload, so hydration starts from the time the server rendered.
const now = useState('sticker-pack-now', () => new Date())
useLiveNow(now)

const isInLibrary = computed(() => now.value < new Date(props.theme.libraryEndsAt))

const deadlineLabel = computed(() => {
  const [, month, day] = props.theme.libraryEndsAt.slice(0, 10).split('-').map(Number)
  return $t('sticker_pack_theme_deadline', { month, day })
})

const heroCTA = computed(() => (
  isInLibrary.value
    ? { label: $t('sticker_pack_theme_cta_member'), to: getStickerPackRoute({ name: 'member' }, 'sticker-hero') }
    : {
        label: $t('sticker_pack_theme_cta_read', { name: props.pack.manifest.name }),
        to: getStickerPackRoute(props.libraryPath || '/library', 'sticker-hero'),
      }
))

const tabItems = computed(() => [
  { value: 'stickers', slot: 'stickers' as const, label: $t('sticker_pack_theme_tab_stickers') },
  { value: 'intro', slot: 'intro' as const, label: $t('sticker_pack_theme_tab_intro') },
  { value: 'books', slot: 'books' as const, label: $t('sticker_pack_theme_tab_books') },
])

const colorStyle = computed(() => Object.fromEntries(
  Object.entries(props.theme.colors).map(([name, value]) => [`--sticker-${name}`, value]),
))

function getAssetURL(fileName: string) {
  return `${props.theme.assetPath}/${fileName}`
}
</script>

<style scoped>
.sticker-hero {
  background: linear-gradient(160deg, var(--sticker-ink-soft) 0%, var(--sticker-ink) 58%, var(--sticker-ink-deep) 100%);
}

.sticker-hero::before {
  content: "";
  position: absolute;
  inset: 0;
  z-index: -30;
  background: radial-gradient(#ffffff29 1px, #0000 1.6px) 0 0 / 7px 7px;
  mask-image: radial-gradient(120% 90% at 100% 20%, #000 0%, #00000080 40%, #0000 72%);
}

.sticker-hero__ring {
  box-shadow:
    inset 0 0 0 30px color-mix(in oklab, var(--sticker-ink-soft) 85%, white 5%),
    inset 0 0 0 32px var(--sticker-accent),
    0 0 0 6px color-mix(in oklab, var(--sticker-accent) 12%, transparent);
}

/* Keeps the copy legible on phones, where the hero art runs behind it. */
@media (width < 48rem) {
  .sticker-hero__text::before {
    content: "";
    position: absolute;
    inset: -100px -56px -100px -16px;
    z-index: -1;
    background: linear-gradient(
      90deg,
      color-mix(in oklab, var(--sticker-ink) 82%, transparent) 0%,
      color-mix(in oklab, var(--sticker-ink) 55%, transparent) 62%,
      transparent 100%
    );
    pointer-events: none;
  }
}

.sticker-heading {
  display: flex;
  align-items: center;
  gap: 8px;
}

.sticker-heading::before {
  content: "";
  flex: none;
  width: 4px;
  height: 18px;
  border-radius: 2px;
  background: var(--sticker-accent);
}

.sticker-tile {
  background:
    radial-gradient(color-mix(in oklab, var(--sticker-accent) 35%, transparent) 1px, transparent 1.4px) 0 0 / 6px 6px,
    var(--sticker-accent-soft);
}

.sticker-agent {
  background: linear-gradient(150deg, var(--sticker-ink-soft), var(--sticker-ink));
}

.sticker-quote::before {
  content: "";
  position: absolute;
  inset: 14px auto 14px 0;
  width: 4px;
  border-radius: 0 2px 2px 0;
  background: var(--sticker-accent);
}
</style>
