<template>
  <main class="relative">
    <Transition
      name="book-open"
      @after-leave="handleLoadingScreenAfterLeave"
    >
      <BookLoadingScreen
        v-if="isReaderLoading"
        class="absolute inset-0 z-10 bg-background"
        cover-class="mt-[8vh]"
        is-back-to-shelf-button-visible
        :back-to="backRoute"
        :book-name="bookInfo.name.value"
        :book-cover-src="bookCoverSrc"
        :loading-label="loadingLabel"
        :loading-progress="loadingPercentage"
      />
    </Transition>
    <ClientOnly v-if="(fileBuffer || isPDFReady) && !isReaderLoading">
      <PDFReader
        ref="pdfReaderRef"
        class="grow w-full"
        :book-name="bookInfo.name.value"
        :nft-class-id="nftClassId"
        :pdf-buffer="fileBuffer"
        :is-audio-hidden="isAudioHidden"
        :is-audio-pending="isAudioPending"
        :is-audio-plus-required="isAudioPlusRequired"
        :is-tts-extracting="isTTSExtracting"
        :is-preview="isPreviewMode"
        :back-to="backRoute"
        :book-file-cache-key="bookFileCacheKey"
        :book-progress-key-prefix="bookProgressKeyPrefix"
        @error="handlePDFError"
        @pdf-loaded="handlePDFLoaded"
        @tts-play="handleTTSPlay"
        @tts-plus-required="handleTTSPlusRequired"
        @page-changed="handlePageChanged"
        @navigate="recordNavigation"
      />
    </ClientOnly>
    <TTSPlusPaywallHost
      v-if="isAudioPlusRequired"
      ref="ttsPlusPaywallHost"
    />
  </main>
</template>

<script setup lang="ts">
import type { PDFDocumentProxy } from 'pdfjs-dist'
import type { TextItem, TextMarkedContent } from 'pdfjs-dist/types/src/display/api'
import type { PDFDisplayContext } from '~/components/PDFReader.props'

// Remount when `source` or `preview` changes in place, since both are read once:
// useReader() picks its composable from `source` at setup,
// and the book file (preview or full) loads only on mount.
definePageMeta({
  key: route => `reader-pdf-${route.query.source === 'upload' ? 'upload' : 'nft'}${route.query.preview === '1' ? '-preview' : ''}`,
})

const { loggedIn: hasLoggedIn } = useUserSession()
const route = useRoute()
const localeRoute = useLocaleRoute()
if (!hasLoggedIn.value) {
  await navigateTo(localeRoute({ name: 'account', query: route.query }))
}

const { t: $t } = useI18n()
const toast = useToast()
const queryCache = useQueryCache()
const {
  nftClassId,
  nftId,
  isUploadedBook,
  isPreviewMode,
  isClassOwnerPreview,
  backRoute,
  bookInfo,
  bookCoverSrc,
  bookFileURLWithCORS,
  bookFileCacheKey,
  isCustomMessageEnabled,
  bookProgressKeyPrefix,
  replaceStaleNFTId,
} = useReader()

// A publisher checking their own book must not count as its reader:
// borrows and reading time feed the statistics and revenue share they receive.
const isUntrackedRead = computed(() => isUploadedBook.value || isClassOwnerPreview.value)

const { isLibraryBook, libraryBookCheck } = usePlusReadingTracker({
  nftClassId,
  isUploadedBook: isUntrackedRead,
  isPlusReadingEnabled: bookInfo.isPlusReadingEnabled,
  hasFreeEdition: bookInfo.hasFreeEdition,
  nftId,
})
const { isLikerPlus } = useSubscription()
const isAudioHidden = computed(() => bookInfo.getIsAudioHiddenForRead({
  isLibraryBook: isLibraryBook.value,
  isLikerPlus: isLikerPlus.value,
}))
const isLibraryBookChecked = ref(false)
libraryBookCheck.then(() => isLibraryBookChecked.value = true)
const isAudioPlusRequiredForRead = computed(() => bookInfo.getIsAudioPlusRequiredForRead({
  isLibraryBook: isLibraryBook.value,
  isLikerPlus: isLikerPlus.value,
}))
// A free borrow looks like a non-Plus owner until the borrow check settles.
const isAudioPending = computed(() => !isLibraryBookChecked.value && isAudioPlusRequiredForRead.value)
const isAudioPlusRequired = computed(() => isLibraryBookChecked.value && isAudioPlusRequiredForRead.value)
const ttsPlusPaywallHost = useTemplateRef('ttsPlusPaywallHost')

const { handlePreviewEndBoundary } = usePreviewEndModal({
  nftClassId,
  isEnabled: isPreviewMode.value,
})

const { handleBookEndBoundary } = useBookEndModal({
  nftClassId,
  isLibraryBook,
  isEnabled: !isPreviewMode.value && !isUntrackedRead.value,
})

const { fetchCustomVoice } = useCustomVoice()
const { fetchConfig: fetchPlusAffiliateConfig } = usePlusAffiliate()
onMounted(() => {
  if (hasLoggedIn.value) {
    fetchCustomVoice()
    fetchPlusAffiliateConfig()
  }
})
const { handleError } = useErrorHandler()

const pdfProgress = ref(0)
function updatePDFProgress(page: number) {
  const totalPages = loadedPDFDocument.value?.numPages || 1
  pdfProgress.value = Math.round((page / totalPages) * 100)
}
const currentPageIndex = ref(1)
const { isTTSPlaying } = useTTSPlayingState()
const { recordNavigation } = useReadingSession({
  nftClassId,
  bookName: bookInfo.name,
  readerType: 'pdf',
  progress: pdfProgress,
  isTextToSpeechPlaying: isTTSPlaying,
  pageIndex: currentPageIndex,
  isLibraryBook,
  isPreview: isPreviewMode,
  isEnabled: !isUntrackedRead.value,
})

const fileBuffer = ref<ArrayBuffer | null>(null)
const isPDFReady = ref(false)
const loadedPDFDocument = shallowRef<PDFDocumentProxy>()
const isTTSExtracting = ref(false)
const activeTTSElementIndex = ref<number | undefined>()
const pdfReaderRef = ref()

const { isTTSQueryParam, setTTSQueryParam } = useTTSQueryParam()

const { setTTSSegments, setChapterTitles, openPlayer } = useTTSPlayerModal({
  nftClassId: nftClassId.value,
  isLibraryBook,
  onClose: () => setTTSQueryParam(false),
  onSegmentChange: (segment) => {
    if (segment) {
      const newPageIndex = segment.sectionIndex
      if (newPageIndex !== currentPageIndex.value) {
        currentPageIndex.value = newPageIndex
        activeTTSElementIndex.value = segment.index
        if (pdfReaderRef.value?.goToPage) {
          pdfReaderRef.value.goToPage(newPageIndex)
        }
      }
      if (segment.isResync) {
        useBookSettingsStore().flushBatch(nftClassId.value)
      }
    }
  },
})
const isReaderLoading = ref(true)

const { loadingLabel, loadingPercentage, loadFileAsBuffer, abortLoad } = useBookFileLoader()

const isOnline = useOnline()

const { getBookLoadErrorActions } = useReaderErrorActions({
  readerType: 'pdf',
  nftClassId,
  nftId,
  bookName: bookInfo.name,
  isUploadedBook,
  backRoute,
})

const { startReaderLoad, afterLoadingScreen, handleLoadingScreenAfterLeave } = useReaderFileLoad({
  isReaderLoading,
  readerType: 'pdf',
  load: () => loadPDF(),
  getErrorTitle: () => isOnline.value
    ? $t('error_reader_load_pdf_failed')
    : $t('error_reader_book_not_available_offline'),
  getErrorActions: getBookLoadErrorActions,
  handleError,
  recoverLoadError: replaceStaleNFTId,
  abortLoad,
  backRoute,
})

onMounted(() => {
  // Fire-and-forget background metadata fetch so offline / slow API calls
  // don't block the cache-first PDF load.
  if (isUploadedBook.value) {
    const uploadedBooksStore = useUploadedBooksStore()
    if (!uploadedBooksStore.hasFetched) {
      uploadedBooksStore.fetchItems()
    }
  }
  else {
    ensureNFTClassAggregatedMetadataThroughCache(queryCache, nftClassId.value)
      .catch(error => console.warn('Failed to fetch NFT metadata:', error))
  }

  startReaderLoad()
})

async function loadPDF() {
  const buffer = await loadFileAsBuffer(bookFileURLWithCORS.value, {
    // A replaced file keeps its index, so a stored copy would show the publisher the old one.
    cacheKey: isClassOwnerPreview.value ? undefined : bookFileCacheKey.value,
    isCustomMessageEnabled: isCustomMessageEnabled.value,
  })
  if (!buffer) {
    return
  }
  fileBuffer.value = buffer
}

async function handlePDFLoaded(pdfDocument: PDFDocumentProxy) {
  isPDFReady.value = true
  loadedPDFDocument.value = pdfDocument
  currentPageIndex.value = pdfReaderRef.value?.currentPage || 1
  updatePDFProgress(currentPageIndex.value)
  // PDFReader emits no page change for a restored position it doesn't clamp.
  handleBookEndBoundary(getIsAtLastPage())
  // Release the ArrayBuffer — PDF.js has its own internal copy
  fileBuffer.value = null

  if (isTTSQueryParam.value) {
    // A free borrow, confirmed only after mount, can unlock TTS on a Plus-reading-only book.
    if (isAudioHidden.value) await libraryBookCheck
    if (isAudioHidden.value) {
      setTTSQueryParam(false)
      if (isAudioPlusRequired.value) {
        afterLoadingScreen(async () => {
          await nextTick()
          ttsPlusPaywallHost.value?.showNoticeWithPlusAction(getTTSPlusPaywallOptions())
        })
      }
    }
    else {
      // Extraction is the slow part, so start it against the animation instead
      // of after it. It memoises, so the deferred play reuses this same run.
      ensureTTSExtracted()
      afterLoadingScreen(handleTTSPlay)
    }
  }
}

async function extractTTSSegmentsFromPDF(pdfDocument: PDFDocumentProxy) {
  const segments: TTSSegment[] = []
  const chapterTitles: Record<number, string> = {}
  const numPages = pdfDocument.numPages
  let pagesWithText = 0
  let garbledPages = 0
  let isUnreadable = false

  for (let pageNum = 1; pageNum <= numPages; pageNum++) {
    try {
      const page = await pdfDocument.getPage(pageNum)
      const textContent = await page.getTextContent()
      const viewport = page.getViewport({ scale: 1.0 })
      const pageHeight = viewport.height

      const headerThreshold = pageHeight * 0.9
      const footerThreshold = pageHeight * 0.1

      const mainContentItems = textContent.items
        .filter((item: TextItem | TextMarkedContent) => {
          if (!('str' in item) || !item.transform) return false
          // item.transform[5] is the Y coordinate (from bottom of page)
          const yPosition = item.transform[5]
          return yPosition < headerThreshold && yPosition > footerThreshold
        })

      const pageText = removeRedundantCJKSpaces(
        mainContentItems
          .filter((item: (TextItem | TextMarkedContent)) => 'str' in item)
          .map((item: TextItem) => item.str)
          .join(' '),
      ).trim()

      if (pageText) {
        pagesWithText++
        if (isLikelyGarbledPDFText(pageText)) garbledPages++
        const textSegments = splitTextIntoSegments(pageText)
        const pageSegments = textSegments.map((segment: string, index: number) => ({
          id: `page-${pageNum}-segment-${index}`,
          text: segment,
          sectionIndex: pageNum,
        }))
        segments.push(...pageSegments)

        // Use page number as chapter title for PDFs
        chapterTitles[pageNum] = `Page ${pageNum}`
      }

      page.cleanup()

      // Once the verdict is locked unreadable even if every remaining page
      // turns out to be clean prose, stop pulling text content for the tail.
      if (isPDFCorpusUnreadable({ pagesWithText: numPages, garbledPages })) {
        isUnreadable = true
        break
      }
    }
    catch (error) {
      console.warn(`Failed to extract text from PDF page ${pageNum}:`, error)
    }
  }

  if (!isUnreadable) {
    isUnreadable = isPDFCorpusUnreadable({ pagesWithText, garbledPages })
  }
  return { segments: mergeShortTTSSegments(segments), chapterTitles, isUnreadable }
}

// In dual-page mode the last spread's left page sits one before the end.
function getIsAtLastPage() {
  return !!loadedPDFDocument.value && !!pdfReaderRef.value?.isAtLastPage
}

function handlePageChanged(pageNumber: number) {
  currentPageIndex.value = pageNumber
  activeTTSElementIndex.value = undefined
  updatePDFProgress(pageNumber)
  const isAtLastPage = getIsAtLastPage()
  if (isPreviewMode.value) {
    // A truncated preview PDF has no appended end page, so its last page is
    // the end-of-preview boundary.
    handlePreviewEndBoundary(isAtLastPage)
  }
  else {
    handleBookEndBoundary(isAtLastPage)
  }
}

let ttsExtractionPromise: Promise<{ isUnreadable: boolean }> | undefined
async function ensureTTSExtracted(): Promise<{ isUnreadable: boolean }> {
  if (!loadedPDFDocument.value) return { isUnreadable: false }
  if (!ttsExtractionPromise) {
    isTTSExtracting.value = true
    ttsExtractionPromise = extractTTSSegmentsFromPDF(loadedPDFDocument.value)
      .then(({ segments, chapterTitles, isUnreadable }) => {
        if (!isUnreadable) {
          setTTSSegments(segments)
          setChapterTitles(chapterTitles)
        }
        return { isUnreadable }
      })
      .catch((error) => {
        console.warn('Failed to extract TTS segments from PDF:', error)
        ttsExtractionPromise = undefined
        return { isUnreadable: false }
      })
      .finally(() => {
        isTTSExtracting.value = false
      })
  }
  return ttsExtractionPromise
}

function getTTSPlusPaywallOptions() {
  return {
    nftClassId: nftClassId.value,
    utmSource: 'reader',
  }
}

function handleTTSPlusRequired() {
  useLogEvent('reader_tts_plus_reading_only_click', {
    nft_class_id: nftClassId.value,
    trigger: 'tts_button',
  })
  ttsPlusPaywallHost.value?.openPlusPaywall(getTTSPlusPaywallOptions())
}

async function handleTTSPlay() {
  if (!loadedPDFDocument.value) return
  const { isUnreadable } = await ensureTTSExtracted()
  if (isUnreadable) {
    setTTSQueryParam(false)
    toast.add({
      title: $t('reader_text_to_speech_pdf_unreadable'),
      description: $t('reader_text_to_speech_pdf_unreadable_description'),
      color: 'error',
      duration: 5000,
      progress: false,
    })
    useLogEvent('reader_tts_pdf_unreadable', { nft_class_id: nftClassId.value })
    return
  }
  setTTSQueryParam(true)
  openPlayer({
    ttsIndex: activeTTSElementIndex.value,
    sectionIndex: currentPageIndex.value,
  })
}

// Mirrors reader_epub_display_failed.
function handlePDFError(error: Error, context: PDFDisplayContext) {
  useLogEvent('reader_pdf_display_failed', {
    nft_class_id: nftClassId.value,
    error_message: getErrorEventMessage(error),
    stage: context.stage,
    page_number: context.pageNumber,
    scale: context.scale,
    pixel_ratio: context.pixelRatio,
    canvas_width: context.canvasWidth,
    canvas_height: context.canvasHeight,
    is_preview: isPreviewMode.value,
  })
  handleError(error, {
    title: $t('error_reader_load_pdf_failed'),
    actions: getBookLoadErrorActions(error),
    onClose: () => {
      navigateTo(localeRoute({ name: 'shelf' }))
    },
  })
}
</script>
