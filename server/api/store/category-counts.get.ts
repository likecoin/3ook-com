// Counts walk the whole table, so share one result per instance for a day.
const fetchCachedGenreCounts = defineCachedFunction(
  () => fetchAirtableCMSGenreCounts(),
  {
    name: 'store-genre-counts',
    group: 'store',
    swr: true,
    maxAge: 86400, // seconds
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
    throw createAirtableListingError(error)
  }
})
