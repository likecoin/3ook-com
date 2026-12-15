import { mountSuspended } from '@nuxt/test-utils/runtime'
import { TooltipProvider } from 'reka-ui'
import { describe, expect, it } from 'vitest'
import { defineComponent, h } from 'vue'
import ProductActionButtons from '~/components/ProductActionButtons.vue'
import type { ProductActionButtonsProps } from '~/components/ProductActionButtons.props'
import { getSavePriceIndex } from '~/utils/save-price-index'

const SAVE_LABEL = 'Save to list'
const BORROW_LABEL = 'Borrow'
const CHECKOUT_LABEL = 'Buy'

function getProps(overrides: Partial<ProductActionButtonsProps> = {}): ProductActionButtonsProps {
  return {
    isLibrary: false,
    isUserBookOwner: false,
    isCheckoutVisible: false,
    checkoutButtonProps: { variant: 'solid', label: CHECKOUT_LABEL },
    canBePurchased: true,
    isPurchasing: false,
    isCartCtaVisible: false,
    bookListButtonProps: {
      icon: 'i-material-symbols-add-shopping-cart-rounded',
      label: SAVE_LABEL,
      isDisabled: false,
    },
    isBookListLoading: false,
    isGiftCtaVisible: false,
    readButtonVariant: 'solid',
    isPlusReadingCtaVisible: false,
    plusReadingCtaLabel: BORROW_LABEL,
    plusReadingCtaVariant: 'solid',
    isPreviewCtaVisible: false,
    isSaveCtaVisible: true,
    ...overrides,
  }
}

// UTooltip needs the provider that UApp mounts at the app root.
async function mountButtons(overrides: Partial<ProductActionButtonsProps> = {}) {
  const host = defineComponent({
    setup: () => () => h(TooltipProvider, null, () => h(ProductActionButtons, getProps(overrides))),
  })
  const wrapper = await mountSuspended(host)
  return { wrapper, buttons: wrapper.findComponent(ProductActionButtons) }
}

type Wrapper = Awaited<ReturnType<typeof mountSuspended>>

const findSaveButton = (wrapper: Wrapper) => wrapper.find(`button[aria-label="${SAVE_LABEL}"]`)
const findButtonByText = (wrapper: Wrapper, text: string) =>
  wrapper.findAll('button').find(button => button.text() === text)
// Nuxt UI renders an outline button as an inset ring and a solid one as a filled background.
const getIsOutline = (button: ReturnType<Wrapper['find']>) => button.classes().includes('ring-inset')
const getIsSolid = (button: ReturnType<Wrapper['find']>) => button.classes().includes('bg-primary')

describe('ProductActionButtons save button', () => {
  it('renders an icon-only outline Save button beside Preview', async () => {
    const { wrapper } = await mountButtons({ isPreviewCtaVisible: true })
    const saveButton = findSaveButton(wrapper)
    expect(saveButton.exists()).toBe(true)
    expect(saveButton.text()).toBe('')
    expect(getIsOutline(saveButton)).toBe(true)
    expect(findButtonByText(wrapper, CHECKOUT_LABEL)).toBeUndefined()
  })

  it('renders a full-width labelled Save button when it is alone in the row', async () => {
    const { wrapper } = await mountButtons()
    const saveButton = findButtonByText(wrapper, SAVE_LABEL)
    expect(saveButton).toBeDefined()
    expect(saveButton!.classes()).toContain('flex-1')
    expect(getIsOutline(saveButton!)).toBe(true)
    expect(wrapper.findAll('button')).toHaveLength(1)
  })

  it('keeps Borrow solid with Preview and Save outline', async () => {
    const { wrapper } = await mountButtons({ isPlusReadingCtaVisible: true, isPreviewCtaVisible: true })
    const buttons = wrapper.findAll('button')
    expect(buttons).toHaveLength(3)
    const [borrowButton, previewButton, saveButton] = buttons
    expect(borrowButton!.text()).toBe(BORROW_LABEL)
    expect(getIsSolid(borrowButton!)).toBe(true)
    expect(getIsOutline(previewButton!)).toBe(true)
    expect(saveButton!.attributes('aria-label')).toBe(SAVE_LABEL)
    expect(getIsOutline(saveButton!)).toBe(true)
  })

  it('emits bookList when Save is clicked', async () => {
    const { wrapper, buttons } = await mountButtons()
    await findButtonByText(wrapper, SAVE_LABEL)!.trigger('click')
    expect(buttons.emitted('bookList')).toHaveLength(1)
  })

  it('renders no Save button when isSaveCtaVisible is false', async () => {
    const { wrapper } = await mountButtons({ isSaveCtaVisible: false, isPreviewCtaVisible: true })
    expect(findSaveButton(wrapper).exists()).toBe(false)
    expect(findButtonByText(wrapper, SAVE_LABEL)).toBeUndefined()
  })

  it('never renders the checkout group for Save', async () => {
    const { wrapper } = await mountButtons({ isPreviewCtaVisible: true })
    expect(findButtonByText(wrapper, CHECKOUT_LABEL)).toBeUndefined()
    // Cart and Gift are icon-only too, so Save must be the only labelled icon button.
    expect(wrapper.findAll('button[aria-label]').map(button => button.attributes('aria-label')))
      .toEqual([SAVE_LABEL])
  })
})

describe('ProductActionButtons list controls', () => {
  it('never renders Save beside the checkout group\'s cart button', async () => {
    const { wrapper } = await mountButtons({
      isCheckoutVisible: true,
      isCartCtaVisible: true,
      isPreviewCtaVisible: true,
    })
    expect(wrapper.findAll(`button[aria-label="${SAVE_LABEL}"]`)).toHaveLength(1)
    // The one list button is the checkout group's, right after Buy; Preview ends the row.
    const [buyButton, cartButton, previewButton] = wrapper.findAll('button')
    expect(buyButton!.text()).toBe(CHECKOUT_LABEL)
    expect(cartButton!.attributes('aria-label')).toBe(SAVE_LABEL)
    expect(previewButton!.attributes('aria-label')).toBeUndefined()
    expect(wrapper.findAll('button')).toHaveLength(3)
  })
})

describe('getSavePriceIndex', () => {
  it('returns the store-facing index of the first paid edition', () => {
    expect(getSavePriceIndex([{ index: 0, price: 0 }, { index: 1, price: 12 }])).toBe(1)
  })

  it('reads the item index, not the array position', () => {
    expect(getSavePriceIndex([{ index: 3, price: 0 }, { index: 5, price: 8 }, { index: 2, price: 4 }])).toBe(5)
  })

  it('returns undefined when every edition is free', () => {
    expect(getSavePriceIndex([{ index: 0, price: 0 }, { index: 1, price: 0 }])).toBeUndefined()
    expect(getSavePriceIndex([])).toBeUndefined()
  })
})
