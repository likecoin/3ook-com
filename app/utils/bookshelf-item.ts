import type { BookshelfItem } from '~/stores/bookshelf'

type ReadingStateItem = Pick<BookshelfItem, 'completedAt' | 'didNotFinishAt' | 'archivedAt'>

export function getIsInReadingState(item: ReadingStateItem): boolean {
  return item.archivedAt == null && item.completedAt == null && item.didNotFinishAt == null
}
