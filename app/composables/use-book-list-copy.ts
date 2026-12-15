import type { ComputedRef } from 'vue'

export interface BookListCopy {
  title: string
  description: string
  emptyDescription: string
  loadingDescription: string
  loginPrompt: string
  addLabel: string
  removeLabel: string
  addedToast: string
  removedToast: string
  addErrorTitle: string
  removeErrorTitle: string
  loadErrorTitle: string
  listIcon: string
  addIcon: string
  savedIcon: string
  removedIcon: string
}

// App Store guideline 3.1.1: the app must never present the book list as a cart,
// so the app reads reading-list copy and hearts, chosen on `isApp` alone.
export function useBookListCopy(): ComputedRef<BookListCopy> {
  const { t: $t } = useI18n()
  const { isApp } = useAppDetection()

  return computed<BookListCopy>(() => isApp.value
    ? {
        title: $t('book_list_app_title'),
        description: $t('book_list_app_description'),
        emptyDescription: $t('book_list_app_empty_description'),
        loadingDescription: $t('book_list_app_loading_description'),
        loginPrompt: $t('book_list_app_please_login'),
        addLabel: $t('product_page_app_add_to_book_list_button_label'),
        removeLabel: $t('product_page_app_remove_from_book_list_button_label'),
        addedToast: $t('book_list_app_item_added_toast_description'),
        removedToast: $t('book_list_app_item_removed_toast_description'),
        addErrorTitle: $t('error_book_list_app_add'),
        removeErrorTitle: $t('error_book_list_app_remove'),
        loadErrorTitle: $t('error_book_list_app_load'),
        listIcon: 'i-material-symbols-favorite-outline-rounded',
        addIcon: 'i-material-symbols-favorite-outline-rounded',
        savedIcon: 'i-material-symbols-favorite-rounded',
        removedIcon: 'i-material-symbols-heart-minus-rounded',
      }
    : {
        title: $t('book_list_title'),
        description: $t('book_list_description'),
        emptyDescription: $t('book_list_empty_description'),
        loadingDescription: $t('book_list_loading_description'),
        loginPrompt: $t('book_list_please_login'),
        addLabel: $t('product_page_add_to_book_list_button_label'),
        removeLabel: $t('product_page_remove_from_book_list_button_label'),
        addedToast: $t('book_list_item_added_toast_description'),
        removedToast: $t('book_list_item_removed_toast_description'),
        addErrorTitle: $t('error_book_list_add'),
        removeErrorTitle: $t('error_book_list_remove'),
        loadErrorTitle: $t('error_book_list_load'),
        listIcon: 'i-material-symbols-shopping-cart-outline-rounded',
        addIcon: 'i-material-symbols-add-shopping-cart-rounded',
        savedIcon: 'i-material-symbols-shopping-cart-rounded',
        removedIcon: 'i-material-symbols-remove-shopping-cart-rounded',
      })
}
