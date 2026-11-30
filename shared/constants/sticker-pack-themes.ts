import { qAgentTheme } from '../sticker-pack-themes/q-agent'
import type { StickerPackTheme } from '../types/sticker-pack-theme'

// Packs without a theme here keep the plain sticker page.
const stickerPackThemes: StickerPackTheme[] = [qAgentTheme]

export function getStickerPackTheme(packId: string): StickerPackTheme | undefined {
  return stickerPackThemes.find(theme => theme.packId === packId)
}
