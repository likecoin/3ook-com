import { registerEndpoint } from '@nuxt/test-utils/runtime'
import { createError } from 'h3'
import { beforeEach, describe, expect, it } from 'vitest'
import { useCustomVoice } from '~/composables/use-custom-voice'

let deleteStatusCode = 200
registerEndpoint('/api/user/custom-voice', {
  method: 'DELETE',
  handler: () => {
    if (deleteStatusCode !== 200) {
      throw createError({ statusCode: deleteStatusCode })
    }
    return { success: true }
  },
})

beforeEach(() => {
  deleteStatusCode = 200
  useCustomVoice().customVoice.value = { voiceId: 'voice-1', voiceName: 'Voice' }
})

describe('removeCustomVoice', () => {
  it('clears the voice once deleted', async () => {
    const { customVoice, removeCustomVoice } = useCustomVoice()
    await removeCustomVoice()
    expect(customVoice.value).toBeNull()
  })

  it('treats a 404 as already deleted', async () => {
    deleteStatusCode = 404
    const { customVoice, isLoading, removeCustomVoice } = useCustomVoice()
    await expect(removeCustomVoice()).resolves.toBeUndefined()
    expect(customVoice.value).toBeNull()
    expect(isLoading.value).toBe(false)
  })

  it('keeps the voice and rethrows on other errors', async () => {
    deleteStatusCode = 500
    const { customVoice, isLoading, removeCustomVoice } = useCustomVoice()
    await expect(removeCustomVoice()).rejects.toMatchObject({ statusCode: 500 })
    expect(customVoice.value?.voiceId).toBe('voice-1')
    expect(isLoading.value).toBe(false)
  })
})
