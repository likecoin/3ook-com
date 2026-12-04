import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope } from 'vue'
import { useClaimDelivery } from '~/composables/use-claim-delivery'

function createDeferred<T = boolean>() {
  let resolve!: (value: T | PromiseLike<T>) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

describe('useClaimDelivery', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('completes without timeout or contract fallback when indexer delivers before timeout', async () => {
    let isDelivered = false
    const checkIndexer = vi.fn(async () => {
      if (checkIndexer.mock.calls.length === 2) {
        isDelivered = true
        return true
      }
      return false
    })
    const checkContract = vi.fn(async () => false)
    const onTimeout = vi.fn()
    const onRecoveryShown = vi.fn()
    const onRecovered = vi.fn()

    const delivery = useClaimDelivery({
      isDelivered: () => isDelivered,
      canAutoDeliver: () => true,
      checkIndexer,
      checkContract,
      timeoutMs: 30000,
      maxDurationMs: 60000,
      intervalMs: 3000,
      onTimeout,
      onRecoveryShown,
      onRecovered,
    })

    const promise = delivery.start()
    await vi.advanceTimersByTimeAsync(3000)
    await promise

    expect(checkIndexer).toHaveBeenCalledTimes(2)
    expect(checkContract).not.toHaveBeenCalled()
    expect(delivery.isChecking.value).toBe(false)
    expect(delivery.hasTimedOut.value).toBe(false)
    expect(delivery.hasBypassedIndexer.value).toBe(false)
    expect(onTimeout).not.toHaveBeenCalled()
    expect(onRecoveryShown).not.toHaveBeenCalled()
    expect(onRecovered).not.toHaveBeenCalled()
  })

  it('shows recovery state on timeout and recovers in the background before max duration', async () => {
    let isDelivered = false
    const checkIndexer = vi.fn(async () => false)
    const checkContract = vi.fn(async () => {
      if (checkContract.mock.calls.length === 2) {
        isDelivered = true
        return true
      }
      return false
    })
    const onTimeout = vi.fn()
    const onRecoveryShown = vi.fn()
    const onRecovered = vi.fn()

    const delivery = useClaimDelivery({
      isDelivered: () => isDelivered,
      canAutoDeliver: () => true,
      checkIndexer,
      checkContract,
      timeoutMs: 6000,
      maxDurationMs: 18000,
      intervalMs: 3000,
      onTimeout,
      onRecoveryShown,
      onRecovered,
    })

    const promise = delivery.start()
    await vi.advanceTimersByTimeAsync(6000)

    expect(delivery.hasTimedOut.value).toBe(true)
    expect(delivery.isChecking.value).toBe(true)
    expect(onTimeout).toHaveBeenCalledTimes(1)
    expect(onRecoveryShown).toHaveBeenCalledTimes(1)
    expect(onRecovered).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(3000)
    await promise

    expect(delivery.hasTimedOut.value).toBe(false)
    expect(delivery.isChecking.value).toBe(false)
    expect(delivery.hasBypassedIndexer.value).toBe(true)
    expect(onRecovered).toHaveBeenCalledWith({
      source: 'background',
      hasBypassedIndexer: true,
    })
  })

  it('stops polling once max duration elapses and stays in recovery state', async () => {
    const checkIndexer = vi.fn(async () => false)
    const checkContract = vi.fn(async () => false)
    const onTimeout = vi.fn()
    const onRecoveryShown = vi.fn()

    const delivery = useClaimDelivery({
      isDelivered: () => false,
      canAutoDeliver: () => true,
      checkIndexer,
      checkContract,
      timeoutMs: 6000,
      maxDurationMs: 12000,
      intervalMs: 3000,
      onTimeout,
      onRecoveryShown,
    })

    const promise = delivery.start()
    await vi.advanceTimersByTimeAsync(12000)
    await promise

    expect(delivery.isChecking.value).toBe(false)
    expect(delivery.hasTimedOut.value).toBe(true)
    expect(onTimeout).toHaveBeenCalledTimes(1)
    expect(onRecoveryShown).toHaveBeenCalledTimes(1)

    const indexerCallsAfterStop = checkIndexer.mock.calls.length
    const contractCallsAfterStop = checkContract.mock.calls.length

    await vi.advanceTimersByTimeAsync(30000)

    expect(checkIndexer).toHaveBeenCalledTimes(indexerCallsAfterStop)
    expect(checkContract).toHaveBeenCalledTimes(contractCallsAfterStop)
  })

  it('enforces timeout and max duration even when indexer and contract checks stall', async () => {
    const stalledIndexer = createDeferred()
    const stalledContract = createDeferred()
    let isDelivered = false
    let contractSignal: AbortSignal | undefined
    const checkIndexer = vi.fn(() => stalledIndexer.promise)
    const checkContract = vi.fn(async (signal: AbortSignal) => {
      contractSignal = signal
      const isFound = await stalledContract.promise
      if (signal.aborted) return false
      if (isFound) {
        isDelivered = true
      }
      return isFound
    })
    const onTimeout = vi.fn()
    const onRecoveryShown = vi.fn()
    const onRecovered = vi.fn()

    const delivery = useClaimDelivery({
      isDelivered: () => isDelivered,
      canAutoDeliver: () => true,
      checkIndexer,
      checkContract,
      timeoutMs: 6000,
      maxDurationMs: 12000,
      intervalMs: 3000,
      onTimeout,
      onRecoveryShown,
      onRecovered,
    })

    const promise = delivery.start()

    // Indexer hangs past the 6s timeout: recovery state still appears on time
    // and contract fallback starts without waiting for the stalled indexer.
    await vi.advanceTimersByTimeAsync(6000)
    expect(delivery.hasTimedOut.value).toBe(true)
    expect(delivery.isChecking.value).toBe(true)
    expect(onTimeout).toHaveBeenCalledTimes(1)
    expect(onRecoveryShown).toHaveBeenCalledTimes(1)
    expect(checkIndexer).toHaveBeenCalledTimes(1)
    expect(checkContract).toHaveBeenCalledTimes(1)
    expect(contractSignal?.aborted).toBe(false)

    // Both checks stay stalled past the 12s cap: polling stops and aborts the run signal.
    await vi.advanceTimersByTimeAsync(6000)
    await promise
    expect(delivery.isChecking.value).toBe(false)
    expect(delivery.hasTimedOut.value).toBe(true)
    expect(contractSignal?.aborted).toBe(true)

    // Late resolutions from the expired run see the aborted signal and skip state writes.
    stalledIndexer.resolve(false)
    stalledContract.resolve(true)
    await Promise.resolve()

    expect(isDelivered).toBe(false)
    expect(delivery.isChecking.value).toBe(false)
    expect(delivery.hasTimedOut.value).toBe(true)
    expect(delivery.hasBypassedIndexer.value).toBe(false)
    expect(onRecovered).not.toHaveBeenCalled()
  })

  it('recovers via contract fallback even while the indexer request is stalled', async () => {
    let isDelivered = false
    const stalledIndexer = createDeferred()
    const checkIndexer = vi.fn(() => stalledIndexer.promise)
    const checkContract = vi.fn(async () => {
      isDelivered = true
      return true
    })
    const onRecovered = vi.fn()

    const delivery = useClaimDelivery({
      isDelivered: () => isDelivered,
      canAutoDeliver: () => true,
      checkIndexer,
      checkContract,
      timeoutMs: 6000,
      maxDurationMs: 18000,
      intervalMs: 3000,
      onRecovered,
    })

    const promise = delivery.start()
    await vi.advanceTimersByTimeAsync(6000)
    await promise

    expect(delivery.isChecking.value).toBe(false)
    expect(delivery.hasTimedOut.value).toBe(false)
    expect(delivery.hasBypassedIndexer.value).toBe(true)
    expect(onRecovered).toHaveBeenCalledWith({
      source: 'background',
      hasBypassedIndexer: true,
    })
  })

  it('marks hasBypassedIndexer when contract writes the NFT before an overlapping empty indexer check finishes', async () => {
    let isDelivered = false
    const overlappingIndexer = createDeferred()
    const contractFinishing = createDeferred()
    let isRecoveryPhase = false

    const checkIndexer = vi.fn(() => {
      if (isRecoveryPhase) {
        return overlappingIndexer.promise
      }
      return Promise.resolve(false)
    })
    const checkContract = vi.fn(async () => {
      // Contract writes shared ownership state before the overlapping indexer check settles.
      isDelivered = true
      await contractFinishing.promise
      return true
    })
    const onRecovered = vi.fn()

    const delivery = useClaimDelivery({
      isDelivered: () => isDelivered,
      canAutoDeliver: () => true,
      checkIndexer,
      checkContract,
      timeoutMs: 6000,
      maxDurationMs: 18000,
      intervalMs: 3000,
      onRecovered,
    })

    const promise = delivery.start()
    isRecoveryPhase = true
    await vi.advanceTimersByTimeAsync(6000)

    // Indexer finishes first without finding the NFT even though shared state is now true.
    overlappingIndexer.resolve(false)
    await Promise.resolve()

    contractFinishing.resolve(true)
    await promise

    expect(delivery.hasBypassedIndexer.value).toBe(true)
    expect(delivery.hasTimedOut.value).toBe(false)
    expect(delivery.isChecking.value).toBe(false)
    expect(onRecovered).toHaveBeenCalledWith({
      source: 'background',
      hasBypassedIndexer: true,
    })
  })

  it('checks contract immediately on retry and reports retry recovery', async () => {
    let isDelivered = false
    let shouldDeliverOnRetry = false
    const checkIndexer = vi.fn(async () => false)
    const checkContract = vi.fn(async () => {
      if (shouldDeliverOnRetry) {
        isDelivered = true
        return true
      }
      return false
    })
    const onTimeout = vi.fn()
    const onRecoveryShown = vi.fn()
    const onRecovered = vi.fn()

    const delivery = useClaimDelivery({
      isDelivered: () => isDelivered,
      canAutoDeliver: () => true,
      checkIndexer,
      checkContract,
      timeoutMs: 6000,
      maxDurationMs: 12000,
      retryTimeoutMs: 6000,
      intervalMs: 3000,
      onTimeout,
      onRecoveryShown,
      onRecovered,
    })

    const initialPromise = delivery.start()
    await vi.advanceTimersByTimeAsync(12000)
    await initialPromise

    expect(delivery.hasTimedOut.value).toBe(true)
    expect(delivery.isChecking.value).toBe(false)

    shouldDeliverOnRetry = true
    await delivery.retry()

    expect(delivery.hasTimedOut.value).toBe(false)
    expect(delivery.isChecking.value).toBe(false)
    expect(delivery.hasBypassedIndexer.value).toBe(true)
    expect(onTimeout).toHaveBeenCalledTimes(1)
    expect(onRecoveryShown).toHaveBeenCalledTimes(1)
    expect(onRecovered).toHaveBeenCalledWith({
      source: 'retry',
      hasBypassedIndexer: true,
    })
  })

  it('does not mark hasBypassedIndexer when indexer delivers alongside contract on retry', async () => {
    let isDelivered = false
    let shouldDeliverViaIndexer = false
    const checkIndexer = vi.fn(async () => {
      if (shouldDeliverViaIndexer) {
        isDelivered = true
        return true
      }
      return false
    })
    const checkContract = vi.fn(async () => false)
    const onRecovered = vi.fn()

    const delivery = useClaimDelivery({
      isDelivered: () => isDelivered,
      canAutoDeliver: () => true,
      checkIndexer,
      checkContract,
      timeoutMs: 6000,
      maxDurationMs: 12000,
      retryTimeoutMs: 6000,
      intervalMs: 3000,
      onRecovered,
    })

    const initialPromise = delivery.start()
    await vi.advanceTimersByTimeAsync(12000)
    await initialPromise

    shouldDeliverViaIndexer = true
    await delivery.retry()

    expect(delivery.hasBypassedIndexer.value).toBe(false)
    expect(onRecovered).toHaveBeenCalledWith({
      source: 'retry',
      hasBypassedIndexer: false,
    })
  })

  it('enforces retry timeout even when retry checks stall and ignores late completions', async () => {
    const stalledIndexer = createDeferred()
    const stalledContract = createDeferred()
    let isRetryPhase = false
    let isDelivered = false
    let retryContractSignal: AbortSignal | undefined
    const checkIndexer = vi.fn(() => (isRetryPhase ? stalledIndexer.promise : Promise.resolve(false)))
    const checkContract = vi.fn(async (signal: AbortSignal) => {
      if (!isRetryPhase) return false
      retryContractSignal = signal
      const isFound = await stalledContract.promise
      if (signal.aborted) return false
      if (isFound) {
        isDelivered = true
      }
      return isFound
    })
    const onTimeout = vi.fn()
    const onRecoveryShown = vi.fn()
    const onRecovered = vi.fn()

    const delivery = useClaimDelivery({
      isDelivered: () => isDelivered,
      canAutoDeliver: () => true,
      checkIndexer,
      checkContract,
      timeoutMs: 6000,
      maxDurationMs: 12000,
      retryTimeoutMs: 6000,
      intervalMs: 3000,
      onTimeout,
      onRecoveryShown,
      onRecovered,
    })

    const initialPromise = delivery.start()
    await vi.advanceTimersByTimeAsync(12000)
    await initialPromise

    isRetryPhase = true
    const retryPromise = delivery.retry()
    expect(delivery.hasTimedOut.value).toBe(false)
    expect(delivery.isChecking.value).toBe(true)

    await vi.advanceTimersByTimeAsync(6000)
    await retryPromise

    expect(delivery.hasTimedOut.value).toBe(true)
    expect(delivery.isChecking.value).toBe(false)
    expect(retryContractSignal?.aborted).toBe(true)
    expect(onTimeout).toHaveBeenCalledTimes(1)
    expect(onRecoveryShown).toHaveBeenCalledTimes(1)

    stalledIndexer.resolve(false)
    stalledContract.resolve(true)
    await Promise.resolve()

    expect(isDelivered).toBe(false)
    expect(delivery.hasBypassedIndexer.value).toBe(false)
    expect(onRecovered).not.toHaveBeenCalled()
  })

  it('supersedes an active background recovery loop when retry is triggered', async () => {
    let isDelivered = false
    let shouldDeliver = false
    const checkIndexer = vi.fn(async () => false)
    const checkContract = vi.fn(async () => {
      if (shouldDeliver) {
        isDelivered = true
        return true
      }
      return false
    })
    const onRecovered = vi.fn()

    const delivery = useClaimDelivery({
      isDelivered: () => isDelivered,
      canAutoDeliver: () => true,
      checkIndexer,
      checkContract,
      timeoutMs: 6000,
      maxDurationMs: 30000,
      retryTimeoutMs: 6000,
      intervalMs: 3000,
      onRecovered,
    })

    const initialPromise = delivery.start()
    await vi.advanceTimersByTimeAsync(6000)
    expect(delivery.hasTimedOut.value).toBe(true)
    expect(delivery.isChecking.value).toBe(true)

    shouldDeliver = true
    await delivery.retry()
    await initialPromise

    expect(delivery.isChecking.value).toBe(false)
    expect(delivery.hasTimedOut.value).toBe(false)
    expect(onRecovered).toHaveBeenCalledTimes(1)
    expect(onRecovered).toHaveBeenCalledWith({
      source: 'retry',
      hasBypassedIndexer: true,
    })
  })

  it('continues polling when indexer or contract checks throw', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    let isDelivered = false
    const checkIndexer = vi.fn(async () => {
      throw new Error('indexer down')
    })
    const checkContract = vi.fn(async () => {
      if (checkContract.mock.calls.length === 1) {
        throw new Error('rpc timeout')
      }
      isDelivered = true
      return true
    })

    const delivery = useClaimDelivery({
      isDelivered: () => isDelivered,
      canAutoDeliver: () => true,
      checkIndexer,
      checkContract,
      timeoutMs: 3000,
      maxDurationMs: 12000,
      intervalMs: 3000,
    })

    const promise = delivery.start()
    await vi.advanceTimersByTimeAsync(6000)
    await promise

    expect(delivery.hasBypassedIndexer.value).toBe(true)
    expect(delivery.hasTimedOut.value).toBe(false)
    expect(delivery.isChecking.value).toBe(false)
  })

  it('stops polling when the owning effect scope is disposed', async () => {
    const checkIndexer = vi.fn(async () => false)
    const checkContract = vi.fn(async () => false)

    const scope = effectScope()
    const delivery = scope.run(() => useClaimDelivery({
      isDelivered: () => false,
      canAutoDeliver: () => true,
      checkIndexer,
      checkContract,
      timeoutMs: 30000,
      maxDurationMs: 60000,
      intervalMs: 3000,
    }))!

    const promise = delivery.start()
    await vi.advanceTimersByTimeAsync(3000)
    const callsBeforeDispose = checkIndexer.mock.calls.length

    scope.stop()
    await promise
    await vi.advanceTimersByTimeAsync(30000)

    expect(delivery.isChecking.value).toBe(false)
    expect(checkIndexer).toHaveBeenCalledTimes(callsBeforeDispose)
    expect(checkContract).not.toHaveBeenCalled()
  })

  it('does nothing when auto-delivery is disabled', async () => {
    const checkIndexer = vi.fn(async () => false)
    const checkContract = vi.fn(async () => false)

    const delivery = useClaimDelivery({
      isDelivered: () => false,
      canAutoDeliver: () => false,
      checkIndexer,
      checkContract,
    })

    await delivery.start()
    await delivery.retry()

    expect(checkIndexer).not.toHaveBeenCalled()
    expect(checkContract).not.toHaveBeenCalled()
    expect(delivery.isChecking.value).toBe(false)
  })
})
