import type { InjectionKey } from 'vue'

const CLASS_OWNER_PREVIEW_KEY: InjectionKey<Readonly<Ref<string>>> = Symbol('class-owner-preview')

/**
 * The book the reader is open on for its publisher to check their own file:
 * the gate in reader.vue decides it once, and the EPUB and PDF pages under it read it.
 * It only shapes the UI — ebook-cors checks the on-chain owner on every file request.
 */
export function provideClassOwnerPreview() {
  const previewNFTClassId = ref('')
  provide(CLASS_OWNER_PREVIEW_KEY, readonly(previewNFTClassId))
  return previewNFTClassId
}

// Compared by book, since reader.vue stays mounted when its route moves on to another one.
export function useIsClassOwnerPreview(nftClassId: Ref<string>) {
  const previewNFTClassId = inject(CLASS_OWNER_PREVIEW_KEY, () => ref(''), true)
  return computed(() => (
    !!previewNFTClassId.value
    && previewNFTClassId.value === normalizeNFTClassId(nftClassId.value)
  ))
}
