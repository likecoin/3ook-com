import type { BookshelfItem } from '~/stores/bookshelf'

type ReadingStateItem = Pick<BookshelfItem, 'completedAt' | 'didNotFinishAt' | 'archivedAt'>

export function getIsInReadingState(item: ReadingStateItem): boolean {
  return item.archivedAt == null && item.completedAt == null && item.didNotFinishAt == null
}

type ResumableItem = ReadingStateItem & Pick<BookshelfItem, 'lastOpenedTime' | 'progress'>

// Opened but unfinished books, most recently opened first.
export function getResumeReadingItems<T extends ResumableItem>(items: T[], limit: number): T[] {
  return items
    .filter(item => (
      item.lastOpenedTime > 0
      // Readers rarely mark a book finished, so one that rounds to 100% counts as done.
      && Math.round(item.progress * 100) < 100
      && getIsInReadingState(item)
    ))
    .sort((a, b) => b.lastOpenedTime - a.lastOpenedTime)
    .slice(0, limit)
}
