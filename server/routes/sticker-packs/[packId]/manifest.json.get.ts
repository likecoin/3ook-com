import { getStickerPack } from '~~/shared/constants/sticker-packs'

export default defineEventHandler((event) => {
  const pack = getStickerPack(getRouterParam(event, 'packId') || '')
  if (!pack) throw createError({ statusCode: 404, statusMessage: 'Sticker pack not found' })
  setHeader(event, 'Cache-Control', 'public, max-age=300')
  return pack.manifest
})
