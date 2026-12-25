import type { InjectionKey } from 'vue'

const CLASS_OWNER_PREVIEW_KEY: InjectionKey<Readonly<Ref<boolean>>> = Symbol('class-owner-preview')

/**
 * Whether the reader is open for the book's publisher to check their own file:
 * the gate in reader.vue decides it once, and the EPUB and PDF pages under it read it.
 * It only shapes the UI — ebook-cors checks the on-chain owner on every file request.
 */
export function provideClassOwnerPreview() {
  const isClassOwnerPreview = ref(false)
  provide(CLASS_OWNER_PREVIEW_KEY, readonly(isClassOwnerPreview))
  return isClassOwnerPreview
}

export function useClassOwnerPreview() {
  return inject(CLASS_OWNER_PREVIEW_KEY, () => readonly(ref(false)), true)
}
