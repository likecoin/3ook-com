export const CLAIM_DELIVERY_POLL_INTERVAL_MS = 3000
export const CLAIM_DELIVERY_TIMEOUT_MS = 30000
export const CLAIM_DELIVERY_MAX_DURATION_MS = 60000
export const CLAIM_DELIVERY_RETRY_TIMEOUT_MS = 15000

export type ClaimDeliveryRecoverySource = 'background' | 'retry'

export interface UseClaimDeliveryOptions {
  isDelivered: () => boolean
  canAutoDeliver: () => boolean
  checkIndexer: (signal: AbortSignal) => Promise<boolean>
  checkContract: (signal: AbortSignal) => Promise<boolean>
  timeoutMs?: number
  maxDurationMs?: number
  retryTimeoutMs?: number
  intervalMs?: number
  onTimeout?: () => void
  onRecoveryShown?: () => void
  onRecovered?: (details: {
    source: ClaimDeliveryRecoverySource
    hasBypassedIndexer: boolean
  }) => void
}

export function useClaimDelivery(options: UseClaimDeliveryOptions) {
  const timeoutMs = options.timeoutMs ?? CLAIM_DELIVERY_TIMEOUT_MS
  const maxDurationMs = options.maxDurationMs ?? CLAIM_DELIVERY_MAX_DURATION_MS
  const retryTimeoutMs = options.retryTimeoutMs ?? CLAIM_DELIVERY_RETRY_TIMEOUT_MS
  const intervalMs = options.intervalMs ?? CLAIM_DELIVERY_POLL_INTERVAL_MS

  const isChecking = ref(false)
  const hasTimedOut = ref(false)
  const hasBypassedIndexer = ref(false)

  // Monotonic token so a retry, deadline expiry, or unmount invalidates any in-flight poll.
  let runId = 0
  let activeAbortController: AbortController | null = null
  const activeTimers = new Set<ReturnType<typeof setTimeout>>()
  let activeWake: (() => void) | null = null
  let hasLoggedTimeout = false
  let hasShownRecovery = false

  function clearActiveTimers() {
    for (const timer of activeTimers) {
      clearTimeout(timer)
    }
    activeTimers.clear()
  }

  function scheduleTimer(callback: () => void, ms: number) {
    const timer = setTimeout(() => {
      activeTimers.delete(timer)
      callback()
    }, Math.max(0, ms))
    activeTimers.add(timer)
    return timer
  }

  function wakeActiveWaiter() {
    const wake = activeWake
    activeWake = null
    wake?.()
  }

  function cancelActiveRun() {
    runId++
    const abortController = activeAbortController
    activeAbortController = null
    abortController?.abort()
    clearActiveTimers()
    wakeActiveWaiter()
  }

  function stop() {
    cancelActiveRun()
    isChecking.value = false
  }

  function markTimedOut() {
    if (!hasLoggedTimeout) {
      hasLoggedTimeout = true
      options.onTimeout?.()
    }
    hasTimedOut.value = true
    if (!hasShownRecovery) {
      hasShownRecovery = true
      options.onRecoveryShown?.()
    }
  }

  function settleDelivered(source: ClaimDeliveryRecoverySource) {
    hasTimedOut.value = false
    if (hasShownRecovery) {
      hasShownRecovery = false
      options.onRecovered?.({
        source,
        hasBypassedIndexer: hasBypassedIndexer.value,
      })
    }
  }

  function wait(ms: number, currentRunId: number) {
    if (currentRunId !== runId) return Promise.resolve()
    return new Promise<void>((resolve) => {
      let isSettled = false
      const finish = () => {
        if (isSettled) return
        isSettled = true
        clearTimeout(timer)
        activeTimers.delete(timer)
        if (activeWake === finish) {
          activeWake = null
        }
        resolve()
      }
      const timer = scheduleTimer(finish, ms)
      activeWake = finish
    })
  }

  function createRunChecks(currentRunId: number, signal: AbortSignal) {
    let isIndexerPending = false
    let isContractPending = false
    let hasResolvedDelivery = false

    function markDelivered(isFromContract: boolean) {
      if (hasResolvedDelivery || currentRunId !== runId) return
      hasResolvedDelivery = true
      if (isFromContract) {
        hasBypassedIndexer.value = true
      }
      wakeActiveWaiter()
    }

    async function launchIndexer() {
      if (isIndexerPending || currentRunId !== runId) return
      isIndexerPending = true
      try {
        const isFound = await options.checkIndexer(signal)
        if (isFound) {
          markDelivered(false)
        }
      }
      catch (error) {
        console.error('Error checking items delivery through indexer:', error)
      }
      finally {
        isIndexerPending = false
      }
    }

    async function launchContract() {
      if (isContractPending || currentRunId !== runId) return
      isContractPending = true
      try {
        const isFound = await options.checkContract(signal)
        if (isFound) {
          markDelivered(true)
        }
      }
      catch (error) {
        console.error('Error fetching NFT by class ID and owner wallet address:', error)
      }
      finally {
        isContractPending = false
      }
    }

    function getHasResolvedDelivery() {
      return hasResolvedDelivery
    }

    function getIsAnyCheckPending() {
      return isIndexerPending || isContractPending
    }

    return {
      launchIndexer,
      launchContract,
      getHasResolvedDelivery,
      getIsAnyCheckPending,
    }
  }

  async function start() {
    if (isChecking.value || !options.canAutoDeliver()) return
    if (options.isDelivered()) {
      settleDelivered('background')
      return
    }

    cancelActiveRun()
    const currentRunId = runId
    const abortController = new AbortController()
    activeAbortController = abortController
    const {
      launchIndexer,
      launchContract,
      getHasResolvedDelivery,
      getIsAnyCheckPending,
    } = createRunChecks(currentRunId, abortController.signal)
    let isPastTimeout = false
    isChecking.value = true

    // Deadlines run independently of pending fetches so a stalled indexer or RPC
    // never delays recovery controls or extends polling past its cap.
    scheduleTimer(() => {
      if (currentRunId !== runId || getHasResolvedDelivery() || options.isDelivered()) return
      isPastTimeout = true
      markTimedOut()
      wakeActiveWaiter()
    }, timeoutMs)

    scheduleTimer(() => {
      if (currentRunId !== runId) return
      cancelActiveRun()
      isChecking.value = false
      if (getHasResolvedDelivery() || options.isDelivered()) {
        settleDelivered('background')
      }
      else {
        markTimedOut()
      }
    }, maxDurationMs)

    try {
      while (!getHasResolvedDelivery() && currentRunId === runId) {
        if (!getIsAnyCheckPending() && options.isDelivered()) break
        launchIndexer()
        if (getHasResolvedDelivery() || currentRunId !== runId) break
        if (isPastTimeout) {
          launchContract()
        }
        if (getHasResolvedDelivery() || currentRunId !== runId) break
        await wait(intervalMs, currentRunId)
      }
    }
    finally {
      if (currentRunId === runId) {
        cancelActiveRun()
        isChecking.value = false
        if (getHasResolvedDelivery() || options.isDelivered()) {
          settleDelivered('background')
        }
      }
    }
  }

  async function retry() {
    if (!options.canAutoDeliver()) return
    if (options.isDelivered()) {
      settleDelivered('retry')
      return
    }

    cancelActiveRun()
    const currentRunId = runId
    const abortController = new AbortController()
    activeAbortController = abortController
    const {
      launchIndexer,
      launchContract,
      getHasResolvedDelivery,
      getIsAnyCheckPending,
    } = createRunChecks(currentRunId, abortController.signal)
    hasTimedOut.value = false
    isChecking.value = true

    scheduleTimer(() => {
      if (currentRunId !== runId) return
      cancelActiveRun()
      isChecking.value = false
      if (getHasResolvedDelivery() || options.isDelivered()) {
        settleDelivered('retry')
      }
      else {
        hasTimedOut.value = true
      }
    }, retryTimeoutMs)

    try {
      while (!getHasResolvedDelivery() && currentRunId === runId) {
        if (!getIsAnyCheckPending() && options.isDelivered()) break
        launchIndexer()
        if (getHasResolvedDelivery() || currentRunId !== runId) break
        launchContract()
        if (getHasResolvedDelivery() || currentRunId !== runId) break
        await wait(intervalMs, currentRunId)
      }
    }
    finally {
      if (currentRunId === runId) {
        cancelActiveRun()
        isChecking.value = false
        if (getHasResolvedDelivery() || options.isDelivered()) {
          settleDelivered('retry')
        }
        else {
          hasTimedOut.value = true
        }
      }
    }
  }

  if (getCurrentScope()) {
    onScopeDispose(stop)
  }

  return {
    isChecking,
    hasTimedOut,
    hasBypassedIndexer,
    start,
    retry,
    stop,
  }
}
