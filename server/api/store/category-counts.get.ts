// Each call counts every genre upstream, so share one result per scope and instance for an hour.
const fetchCachedGenreCounts = defineCachedFunction(
  (isLibrary: boolean) => fetchBookstoreGenreCounts({ isLibrary }),
  {
    name: 'store-genre-counts',
    group: 'store',
    swr: true,
    maxAge: 3600, // seconds
    getKey: isLibrary => (isLibrary ? 'library' : 'store'),
  },
)

export default defineEventHandler(async (event) => {
  const query = getQuery(event)
  const isLibrary = parseIsLibraryQuery(query.library as string | string[] | undefined)
  try {
    const counts = await fetchCachedGenreCounts(isLibrary)
    setHeader(event, 'cache-control', 'public, max-age=3600, stale-while-revalidate=86400')
    return { counts }
  }
  catch (error) {
    console.error(error)
    throw createError({ statusCode: 500, statusMessage: 'UNEXPECTED_ERROR' })
  }
})
