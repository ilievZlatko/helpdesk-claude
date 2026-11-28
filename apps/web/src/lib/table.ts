// Helpers shared by the app's data tables (TanStack Table).

/** The choices in a table's "Rows per page" dropdown. */
export const PAGE_SIZE_OPTIONS = [10, 20, 50, 100] as const;

/** Sort direction of a column, or false when it isn't sorted. */
export type ColumnSortState = false | 'asc' | 'desc';

/** The `aria-sort` value for a `<th>` whose column is sorted `sorted`. */
export function ariaSort(
  sorted: ColumnSortState,
): 'ascending' | 'descending' | 'none' {
  if (sorted === 'asc') return 'ascending';
  if (sorted === 'desc') return 'descending';
  return 'none';
}

/**
 * Classes that line a header's label up with a `SortableColumnHeader` button,
 * for headers that aren't interactive (e.g. a loading skeleton's).
 */
export const columnHeaderLabelClass = 'inline-flex h-8 items-center';
