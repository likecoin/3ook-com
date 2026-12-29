function getDetectedCountryFromHeaders(): string | null {
  const headers = useRequestHeaders()
  return headers['cf-ipcountry']?.toUpperCase() || null
}

function getDetectedCountryFromBrowserLocale(): string {
  if (import.meta.client) {
    const locale = navigator.language || navigator.languages?.[0]
    if (locale) {
      // Extract country code from locale (e.g., "zh-TW" -> "TW", "en-US" -> "US")
      const parts = locale.split('-')
      if (parts.length > 1) {
        return parts[1]!.toUpperCase()
      }
      if (locale.toLowerCase().startsWith('zh')) {
        return 'HK'
      }
    }
  }
  return 'US'
}

export function useDetectedGeolocation() {
  // Split by trust, and derived rather than hand-synced: the header is where the
  // reader is, the locale is a language preference that reads as 'US' when it
  // carries no region, so it is only ever consulted with no header to trust.
  const ipCountry = useState<string | null>('ip-country', () => null)
  const localeCountry = useState<string | null>('locale-country', () => null)
  const detectedCountry = computed(() => ipCountry.value || localeCountry.value)

  function initializeServerGeolocation() {
    // The header never reaches the client, so running there would only erase the payload's value.
    if (!import.meta.server) return
    ipCountry.value = getDetectedCountryFromHeaders()
  }

  function initializeClientGeolocation() {
    if (!detectedCountry.value) {
      localeCountry.value = getDetectedCountryFromBrowserLocale()
    }
  }

  return {
    detectedCountry,
    initializeServerGeolocation,
    initializeClientGeolocation,
  }
}
