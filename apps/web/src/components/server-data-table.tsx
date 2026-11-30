// A data table whose rows are sorted, filtered and paged by the server
// (TanStack Table v9 in manual mode). The caller owns the state (e.g. in the
// URL) and fetches the matching page; this component renders it as a table or
// a grid of cards, with the column filters and sorting in both.
import type { ReactNode } from 'react';
import {
  functionalUpdate,
  useTable,
  type ColumnFiltersState,
  type PaginationState,
  type RowData,
  type SortingState,
  type TableOptions,
} from '@tanstack/react-table';
import {
  SortAscendingIcon,
  SortDescendingIcon,
  XIcon,
} from '@phosphor-icons/react';
import { DataTablePagination } from '@/components/data-table-pagination';
import { SortableColumnHeader } from '@/components/sortable-column-header';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  serverTableFeatures,
  type ServerTableFeatures,
} from '@/lib/server-table';
import { ariaSort, columnHeaderLabelClass } from '@/lib/table';
import { cn } from '@/lib/utils';
import type { ViewMode } from '@/lib/view-mode';

/** Toolbar classes that show an item only where its column is hidden. */
const shownBelow = { sm: 'sm:hidden', lg: 'lg:hidden' } as const;

type ServerDataTableProps<TData extends RowData> = {
  columns: TableOptions<ServerTableFeatures, TData>['columns'];
  data: TData[];
  getRowId: (row: TData) => string;
  /** Rows across all pages, as reported by the server. */
  rowCount: number;
  /** One column at most. */
  sorting: SortingState;
  columnFilters: ColumnFiltersState;
  pagination: PaginationState;
  onSortingChange: (sorting: SortingState) => void;
  onColumnFiltersChange: (filters: ColumnFiltersState) => void;
  onPaginationChange: (pagination: PaginationState) => void;
  /** Clears every filter (shown while any is applied). */
  onClearFilters: () => void;
  /** Table rows, or a grid of cards (the switch lives with the page). */
  view: ViewMode;
  /** One item in card view. */
  renderCard: (row: TData) => ReactNode;
  /** What the rows are, e.g. "tickets". */
  itemLabel: string;
  /** Shown instead of rows when the page is empty. */
  empty: ReactNode;
  /** The rows are from the previous query while the next one loads. */
  stale?: boolean;
};

/**
 * A server-driven data table: a toolbar, the rows as a table or a grid of
 * cards, and pagination. In card view the toolbar holds every filter and the
 * sort; in table view, the headers do, and the toolbar only repeats what
 * hidden columns can't show on small screens. Sorting and filtering change
 * the caller's state; nothing is sorted or filtered here.
 *
 * In card view nothing frames the cards, so they can sit right on the page.
 */
export function ServerDataTable<TData extends RowData>({
  columns,
  data,
  getRowId,
  rowCount,
  sorting,
  columnFilters,
  pagination,
  onSortingChange,
  onColumnFiltersChange,
  onPaginationChange,
  onClearFilters,
  view,
  renderCard,
  itemLabel,
  empty,
  stale,
}: ServerDataTableProps<TData>) {
  const table = useTable({
    features: serverTableFeatures,
    columns,
    data,
    getRowId,
    state: { sorting, columnFilters, pagination },
    manualSorting: true,
    manualFiltering: true,
    manualPagination: true,
    rowCount,
    // Always sorted by one column: clicking toggles asc/desc.
    enableSortingRemoval: false,
    enableMultiSort: false,
    onSortingChange: (updater) =>
      onSortingChange(functionalUpdate(updater, sorting)),
    onColumnFiltersChange: (updater) =>
      onColumnFiltersChange(functionalUpdate(updater, columnFilters)),
    onPaginationChange: (updater) =>
      onPaginationChange(functionalUpdate(updater, pagination)),
  });

  const leafColumns = table.getAllLeafColumns();
  const rows = table.getRowModel().rows;
  const filtered = columnFilters.some((filter) => filter.value !== undefined);
  const pageCount = Math.max(Math.ceil(rowCount / pagination.pageSize), 1);
  // In table view the toolbar repeats what hidden columns can't show.
  const hiddenColumns = leafColumns.filter(
    (c) => c.columnDef.meta?.hiddenBelow,
  );
  const sortHiddenBelow = hiddenColumns.some(
    (c) => c.columnDef.meta?.hiddenBelow === 'lg' && c.getCanSort(),
  )
    ? 'lg'
    : hiddenColumns.some((c) => c.getCanSort())
      ? 'sm'
      : undefined;

  const toolbarFilters = leafColumns.flatMap((column) => {
    const meta = column.columnDef.meta;
    if (!meta?.filter) return [];
    if (view === 'table' && !meta.hiddenBelow) return [];
    return [
      <div key={column.id} className="contents">
        {meta.filter({
          label: meta.label,
          value: column.getFilterValue(),
          onChange: (value) => column.setFilterValue(value),
          trigger: 'button',
          triggerClassName:
            view === 'table' && meta.hiddenBelow
              ? shownBelow[meta.hiddenBelow]
              : undefined,
        })}
      </div>,
    ];
  });

  const sortable = leafColumns.filter((column) => column.getCanSort());
  const sorted = sorting[0];
  const showSort =
    sortable.length > 0 && (view === 'grid' || sortHiddenBelow !== undefined);
  const showToolbar = toolbarFilters.length > 0 || showSort || filtered;
  // In table view without filters, everything in the toolbar is for small
  // screens; hide the (empty) bar above the widest such breakpoint.
  const toolbarHiddenAbove =
    view === 'table' && !filtered
      ? hiddenColumns.some((c) => c.columnDef.meta?.hiddenBelow === 'lg')
        ? 'lg'
        : 'sm'
      : undefined;

  return (
    <div className="flex flex-col gap-4">
      {showToolbar && (
        <div
          className={cn(
            'flex flex-wrap items-center gap-2',
            toolbarHiddenAbove && shownBelow[toolbarHiddenAbove],
          )}
        >
          {toolbarFilters}
          {showSort && (
            <div
              className={cn(
                'flex items-center gap-1',
                view === 'table' &&
                  sortHiddenBelow &&
                  shownBelow[sortHiddenBelow],
              )}
            >
              <Select
                value={sorted?.id ?? ''}
                onValueChange={(id) => {
                  const column = table.getColumn(id);
                  onSortingChange([
                    { id, desc: column?.columnDef.sortDescFirst ?? false },
                  ]);
                }}
              >
                <SelectTrigger
                  size="sm"
                  aria-label="Sort by"
                  className="h-8 bg-background/60"
                >
                  <span className="text-muted-foreground">Sort:</span>
                  <SelectValue placeholder="Choose" />
                </SelectTrigger>
                <SelectContent>
                  {sortable.map((column) => (
                    <SelectItem key={column.id} value={column.id}>
                      {column.columnDef.meta?.label ?? column.id}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {sorted && (
                <Button
                  type="button"
                  variant="outline"
                  size="icon-sm"
                  className="bg-background/60"
                  aria-label={
                    sorted.desc ? 'Sorted descending' : 'Sorted ascending'
                  }
                  title={sorted.desc ? 'Descending' : 'Ascending'}
                  onClick={() =>
                    onSortingChange([{ id: sorted.id, desc: !sorted.desc }])
                  }
                >
                  {sorted.desc ? (
                    <SortDescendingIcon aria-hidden />
                  ) : (
                    <SortAscendingIcon aria-hidden />
                  )}
                </Button>
              )}
            </div>
          )}
          {filtered && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-8 text-muted-foreground"
              onClick={onClearFilters}
            >
              <XIcon aria-hidden />
              Clear filters
            </Button>
          )}
        </div>
      )}

      {view === 'table' ? (
        <Table className="table-fixed">
          <TableHeader>
            {table.getHeaderGroups().map((group) => (
              <TableRow key={group.id}>
                {group.headers.map((header) => {
                  const { column } = header;
                  const meta = column.columnDef.meta;
                  const label = meta?.label ?? column.id;
                  const canSort = column.getCanSort();
                  const columnSorted = column.getIsSorted();
                  return (
                    <TableHead
                      key={header.id}
                      className={meta?.headClassName}
                      aria-sort={canSort ? ariaSort(columnSorted) : undefined}
                    >
                      <div className="flex items-center justify-between gap-1">
                        {canSort ? (
                          <SortableColumnHeader
                            label={label}
                            sorted={columnSorted}
                            onToggle={() => column.toggleSorting()}
                          />
                        ) : (
                          <span className={columnHeaderLabelClass}>
                            {label}
                          </span>
                        )}
                        {meta?.filter?.({
                          label,
                          value: column.getFilterValue(),
                          onChange: (value) => column.setFilterValue(value),
                          trigger: 'icon',
                        })}
                      </div>
                    </TableHead>
                  );
                })}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody
            aria-busy={stale || undefined}
            className={cn('transition-opacity', stale && 'opacity-60')}
          >
            {rows.length === 0 ? (
              <TableRow className="hover:bg-transparent">
                <TableCell
                  colSpan={leafColumns.length}
                  className="py-10 text-center whitespace-normal text-muted-foreground"
                >
                  {empty}
                </TableCell>
              </TableRow>
            ) : (
              rows.map((row) => (
                <TableRow key={row.id}>
                  {row.getAllCells().map((cell) => (
                    <TableCell
                      key={cell.id}
                      className={cell.column.columnDef.meta?.cellClassName}
                    >
                      <table.FlexRender cell={cell} />
                    </TableCell>
                  ))}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      ) : rows.length === 0 ? (
        <p className="rounded-lg border border-dashed py-10 text-center text-sm text-muted-foreground">
          {empty}
        </p>
      ) : (
        <ul
          aria-label={itemLabel}
          aria-busy={stale || undefined}
          className={cn(
            'grid gap-3 transition-opacity sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4',
            stale && 'opacity-60',
          )}
        >
          {rows.map((row) => (
            <li key={row.id} className="flex">
              {renderCard(row.original)}
            </li>
          ))}
        </ul>
      )}

      <DataTablePagination
        pageIndex={pagination.pageIndex}
        pageSize={pagination.pageSize}
        pageCount={pageCount}
        rowCount={rowCount}
        itemLabel={itemLabel}
        onPageIndexChange={(pageIndex) =>
          onPaginationChange({ ...pagination, pageIndex })
        }
        onPageSizeChange={(pageSize) =>
          onPaginationChange({ pageIndex: 0, pageSize })
        }
      />
    </div>
  );
}
