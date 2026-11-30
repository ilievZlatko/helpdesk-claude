import { useCallback, useMemo } from 'react';
import {
  SortOrder,
  TicketSortField,
  ticketListQuerySchema,
  type TicketListQuery,
} from '@helpdesk/shared';
import type {
  ColumnFiltersState,
  PaginationState,
  SortingState,
} from '@tanstack/react-table';
import { useSearchParams } from 'react-router';
import { PAGE_SIZE_OPTIONS } from '@/lib/table';

/** The list's state with nothing in the URL: page 1, newest first. */
export const defaultTicketListQuery: TicketListQuery =
  ticketListQuerySchema.parse({});

const filterKeys = [
  'status',
  'priority',
  'category',
  'assignee',
  'createdWithin',
  'search',
] as const satisfies readonly (keyof TicketListQuery)[];

type FilterKey = (typeof filterKeys)[number];

/**
 * The query key each table column filters. Columns sort by the sort field of
 * the same name (`subject`, `status`, …, `createdAt`).
 */
export const filterKeyByColumn = {
  subject: 'search',
  status: 'status',
  priority: 'priority',
  category: 'category',
  assignee: 'assignee',
  createdAt: 'createdWithin',
} as const satisfies Record<string, FilterKey>;

export type TicketColumnId = keyof typeof filterKeyByColumn;

const sortFields = new Set<string>(Object.values(TicketSortField));

/** The table's sorting, filters and paging for a query. */
export function ticketTableState(query: TicketListQuery): {
  sorting: SortingState;
  columnFilters: ColumnFiltersState;
  pagination: PaginationState;
} {
  return {
    sorting: [{ id: query.sort, desc: query.order === SortOrder.Desc }],
    columnFilters: Object.entries(filterKeyByColumn).flatMap(([id, key]) =>
      query[key] === undefined ? [] : [{ id, value: query[key] }],
    ),
    pagination: { pageIndex: query.page - 1, pageSize: query.pageSize },
  };
}

/** The query change for new table sorting. */
export function sortingToQuery(
  sorting: SortingState,
): Partial<TicketListQuery> {
  const [sort] = sorting;
  if (!sort || !sortFields.has(sort.id)) return {};
  return {
    sort: sort.id as TicketListQuery['sort'],
    order: sort.desc ? SortOrder.Desc : SortOrder.Asc,
  };
}

/** The query change for new column filters: every filter, set or cleared. */
export function filtersToQuery(
  filters: ColumnFiltersState,
): Partial<TicketListQuery> {
  return Object.fromEntries(
    Object.entries(filterKeyByColumn).map(([id, key]) => [
      key,
      filters.find((filter) => filter.id === id)?.value,
    ]),
  ) as Partial<TicketListQuery>;
}

/** The query change for new paging. */
export function paginationToQuery({
  pageIndex,
  pageSize,
}: PaginationState): Partial<TicketListQuery> {
  return { page: pageIndex + 1, pageSize };
}

/**
 * Reads the ticket list's state from the URL. Values that aren't valid (a
 * hand-edited or outdated link) are ignored rather than failing the page, and
 * so are page sizes the "Rows per page" menu doesn't offer.
 */
export function parseTicketListParams(
  params: URLSearchParams,
): TicketListQuery {
  const raw: Record<string, string> = Object.fromEntries(params);
  if (!PAGE_SIZE_OPTIONS.some((size) => String(size) === raw['pageSize'])) {
    delete raw['pageSize'];
  }
  const result = ticketListQuerySchema.safeParse(raw);
  if (result.success) return result.data;
  for (const issue of result.error.issues) {
    delete raw[String(issue.path[0])];
  }
  return ticketListQuerySchema.parse(raw);
}

/** The URL query for a state; defaults are left out to keep links short. */
export function ticketListSearchParams(
  query: TicketListQuery,
): URLSearchParams {
  const params = new URLSearchParams();
  for (const key of Object.keys(query) as (keyof TicketListQuery)[]) {
    const value = query[key];
    if (value !== undefined && value !== defaultTicketListQuery[key]) {
      params.set(key, String(value));
    }
  }
  return params;
}

/** Whether any filter (not sorting or paging) is applied. */
export function hasTicketFilters(query: TicketListQuery): boolean {
  return filterKeys.some((key) => query[key] !== undefined);
}

/**
 * The ticket list's state, kept in the URL query string so a filtered view
 * can be bookmarked, shared and reached with Back. `update` merges a change;
 * any change other than the page itself goes back to page 1.
 */
export function useTicketListParams() {
  const [searchParams, setSearchParams] = useSearchParams();
  const query = useMemo(
    () => parseTicketListParams(searchParams),
    [searchParams],
  );

  const update = useCallback(
    (change: Partial<TicketListQuery>) => {
      setSearchParams((current) => {
        const previous = parseTicketListParams(current);
        const next = { ...previous, ...change };
        if (!('page' in change)) next.page = 1;
        return ticketListSearchParams(next);
      });
    },
    [setSearchParams],
  );

  const clearFilters = useCallback(() => {
    update(Object.fromEntries(filterKeys.map((key) => [key, undefined])));
  }, [update]);

  return { query, update, clearFilters };
}
