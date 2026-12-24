import { createHash, randomUUID } from 'node:crypto'
import { getCookie, getRequestHeader, setCookie, type H3Event } from 'h3'
import {
  STORE_CATEGORY_EXPERIMENT_KEY,
  type StoreCategoryExperimentAssignment,
  type StoreCategoryExperimentVariant,
} from '~~/shared/constants/store-category-experiment'
import { getPostHogPersistenceKey } from '~~/shared/utils/posthog-config'

const STATUS_TTL_MS = 60 * 1000
// Short, since a cold instance whose first check fails shows everyone the old version until the next.
const STATUS_RETRY_MS = 5 * 1000
const STATUS_TIMEOUT_MS = 1000
// Holds a new visitor's device ID until PostHog stores it,
// so a redirect on the first visit lands on the variant that caused it.
const PENDING_DEVICE_COOKIE = 'store_category_device'
const PENDING_DEVICE_COOKIE_MAX_AGE = 10 * 60

let isRunning: boolean | undefined
let statusExpiresAt = 0
let pendingStatus: Promise<void> | undefined

// PostHog's own bucketing hash, so the browser SDK resolves the same variant for this device.
// It assumes the flag keeps a full rollout and an even control/test split, in that order;
// a visitor PostHog disagrees on is never counted.
export function getStoreCategoryExperimentVariant(deviceId: string): StoreCategoryExperimentVariant {
  const digest = createHash('sha1').update(`${STORE_CATEGORY_EXPERIMENT_KEY}.${deviceId}variant`).digest('hex')
  return parseInt(digest.slice(0, 15), 16) / 2 ** 60 < 0.5 ? 'control' : 'test'
}

async function refreshStatus(host: string, apiKey: string) {
  try {
    const probeId = 'store-category-experiment-status'
    const { flags } = await $fetch<{ flags?: Record<string, { enabled?: boolean }> }>('/flags/?v=2', {
      baseURL: host,
      method: 'POST',
      body: {
        api_key: apiKey,
        distinct_id: probeId,
        $device_id: probeId,
        flag_keys_to_evaluate: [STORE_CATEGORY_EXPERIMENT_KEY],
      },
      timeout: STATUS_TIMEOUT_MS,
      retry: 0,
    })
    isRunning = !!flags?.[STORE_CATEGORY_EXPERIMENT_KEY]?.enabled
    statusExpiresAt = Date.now() + STATUS_TTL_MS
  }
  catch (error) {
    // Keep the last known status: flipping every visitor back over a blip would mix the groups.
    // Without one, assume it is off, so no later page waits for an answer either.
    isRunning ??= false
    statusExpiresAt = Date.now() + STATUS_RETRY_MS
    console.warn('[store-category-experiment] Failed to refresh status:', error)
  }
  finally {
    pendingStatus = undefined
  }
}

// Pausing the experiment in PostHog reaches every page within the TTL.
// Only a cold instance waits for the answer; later refreshes happen in the background.
async function fetchIsExperimentRunning(host: string, apiKey: string) {
  if (Date.now() >= statusExpiresAt) pendingStatus ??= refreshStatus(host, apiKey)
  if (isRunning === undefined) await pendingStatus
  return isRunning ?? false
}

function getPostHogDeviceId(event: H3Event, apiKey: string): string | null | undefined {
  const cookie = getCookie(event, getPostHogPersistenceKey(apiKey))
  if (!cookie) return undefined
  try {
    const { $device_id: deviceId } = JSON.parse(cookie)
    return typeof deviceId === 'string' && deviceId ? deviceId : null
  }
  catch {
    return null
  }
}

export async function assignStoreCategoryExperiment(
  event: H3Event,
  { apiKey, apiHost }: { apiKey: string, apiHost: string },
): Promise<StoreCategoryExperimentAssignment | undefined> {
  // Crawlers carry no identity, so they would see a different version on every visit.
  // App Hosting replaces the user agent with its own,
  // but Googlebot, unlike browsers, sends no Accept-Language.
  if (!getRequestHeader(event, 'accept-language')) return undefined

  const existingDeviceId = getPostHogDeviceId(event, apiKey)
  // An identity without a device ID can't be bucketed the way PostHog would.
  if (existingDeviceId === null) return undefined
  if (!await fetchIsExperimentRunning(apiHost, apiKey)) return undefined

  const deviceId = existingDeviceId ?? (getCookie(event, PENDING_DEVICE_COOKIE) || randomUUID())
  if (!existingDeviceId) {
    setCookie(event, PENDING_DEVICE_COOKIE, deviceId, {
      maxAge: PENDING_DEVICE_COOKIE_MAX_AGE,
      httpOnly: true,
      sameSite: 'lax',
      secure: !import.meta.dev,
    })
  }
  return {
    variant: getStoreCategoryExperimentVariant(deviceId),
    deviceId,
    isNewDevice: !existingDeviceId,
  }
}
