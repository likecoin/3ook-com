// Each call counts every genre upstream, so share one result per instance for an hour.
const fetchCachedGenreCounts = defineCachedFunction(
  () => fetchBookstoreGenreCounts(),
  {
    name: 'store-genre-counts',
    group: 'store',
    swr: true,
    maxAge: 3600, // seconds
    getKey: () => 'all',
  },
)

export default defineEventHandler(async (event) => {
  try {
    const counts = await fetchCachedGenreCounts()
    setHeader(event, 'cache-control', 'public, max-age=3600, stale-while-revalidate=86400')
    return { counts }
  }
  catch (error) {
    console.error(error)
    throw createError({ statusCode: 500, statusMessage: 'UNEXPECTED_ERROR' })
  }
})
