interface PostHogScriptConfig {
  apiKey?: string
  apiHost?: string
  config?: { bootstrap?: { distinctID?: string }, [key: string]: unknown }
}

// Nuxt Scripts keeps its registry options here,
// but only types them when the key was present at `nuxt prepare`.
export function getPostHogScriptConfig(publicConfig: { scripts?: unknown }) {
  return (publicConfig.scripts as { posthog?: PostHogScriptConfig } | undefined)?.posthog
}

// The name posthog-js gives both its cookie and its localStorage entry.
export function getPostHogPersistenceKey(apiKey: string) {
  return `ph_${apiKey}_posthog`
}
