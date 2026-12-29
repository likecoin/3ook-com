import { describe, expect, it } from 'vitest'

describe('useDetectedGeolocation', () => {
  it('keeps the IP country from the payload when initialized again on the client', () => {
    useState<string | null>('ip-country').value = 'CN'
    const { detectedCountry, initializeServerGeolocation } = useDetectedGeolocation()

    initializeServerGeolocation()

    expect(detectedCountry.value).toBe('CN')
  })
})
