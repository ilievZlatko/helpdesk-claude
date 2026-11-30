import { useMemo } from 'react';
import { WarningCircleIcon } from '@phosphor-icons/react';
import { ServerDataTable } from '@/components/server-data-table';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { columnHeaderLabelClass } from '@/lib/table';
import type { ViewMode } from '@/lib/view-mode';
import { TicketCard } from './components/ticket-card';
import {
  ticketColumnClasses,
  ticketColumnLabels,
  ticketColumns,
} from './components/tickets-table-columns';
import {
  filtersToQuery,
  hasTicketFilters,
  paginationToQuery,
  sortingToQuery,
  ticketTableState,
  useTicketListParams,
  type TicketColumnId,
} from './ticket-list-params';
import { useTicketAssignees, useTickets } from './tickets-api';

type TicketsListProps = {
  /** Table rows or cards (see `useTicketsView`). */
  view: ViewMode;
  /** The signed-in user, shown as "Me" in the assignee filter. */
  currentUserId?: string;
};

/**
 * The ticket list: newest first by default, with sorting and filters on
 * every column and paging, all done by the API and kept in the URL. Shows as
 * a table or a grid of cards, with loading, error and empty states; while
 * another page or filter loads, the current rows stay (dimmed). Nothing
 * frames it: the page puts the table in a card and the cards on the page.
 */
export function TicketsList({ view, currentUserId }: TicketsListProps) {
  const { query, update, clearFilters } = useTicketListParams();
  const tickets = useTickets(query);
  const assignees = useTicketAssignees();
  const columns = useMemo(
    () => ticketColumns(assignees.data ?? [], currentUserId),
    [assignees.data, currentUserId],
  );
  const state = useMemo(() => ticketTableState(query), [query]);

  if (tickets.isPending) {
    return view === 'table' ? (
      <TicketsTableSkeleton />
    ) : (
      <TicketCardsSkeleton />
    );
  }

  if (tickets.isError) {
    return (
      <Alert variant="destructive">
        <WarningCircleIcon aria-hidden />
        <AlertTitle>Could not load tickets.</AlertTitle>
        <AlertDescription className="flex flex-wrap items-center gap-3">
          Check your connection and try again.
          <Button
            variant="outline"
            size="sm"
            onClick={() => void tickets.refetch()}
            disabled={tickets.isFetching}
          >
            Try again
          </Button>
        </AlertDescription>
      </Alert>
    );
  }

  const { total } = tickets.data;

  let empty: React.ReactNode;
  if (total > 0) {
    // A link to a page past the end (e.g. after tickets were closed).
    empty = (
      <>
        There are no tickets on this page.{' '}
        <Button
          variant="link"
          className="h-auto p-0"
          onClick={() => update({ page: 1 })}
        >
          Go to the first page
        </Button>
      </>
    );
  } else if (hasTicketFilters(query)) {
    empty = (
      <>
        No tickets match these filters.{' '}
        <Button variant="link" className="h-auto p-0" onClick={clearFilters}>
          Clear filters
        </Button>
      </>
    );
  } else {
    empty = 'No tickets yet. Email sent to the support address shows up here.';
  }

  return (
    <ServerDataTable
      columns={columns}
      data={tickets.data.tickets}
      getRowId={(ticket) => ticket.id}
      rowCount={total}
      {...state}
      onSortingChange={(sorting) => update(sortingToQuery(sorting))}
      onColumnFiltersChange={(filters) => update(filtersToQuery(filters))}
      onPaginationChange={(pagination) => update(paginationToQuery(pagination))}
      onClearFilters={clearFilters}
      view={view}
      renderCard={(ticket) => <TicketCard ticket={ticket} />}
      itemLabel="tickets"
      empty={empty}
      stale={tickets.isPlaceholderData}
    />
  );
}

const columnIds = Object.keys(ticketColumnLabels) as TicketColumnId[];

/** Placeholder widths per row, so the rows don't all look the same. */
const skeletonRows = [
  { subject: 'w-64', requester: 'w-48' },
  { subject: 'w-48', requester: 'w-56' },
  { subject: 'w-72', requester: 'w-40' },
  { subject: 'w-56', requester: 'w-52' },
  { subject: 'w-60', requester: 'w-44' },
];

/**
 * The table's shape while tickets load: the real header and columns with
 * placeholder cells, so nothing shifts when the data arrives.
 */
function TicketsTableSkeleton() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading tickets">
      <Table className="table-fixed" aria-hidden>
        <TableHeader>
          <TableRow>
            {columnIds.map((id) => (
              <TableHead key={id} className={ticketColumnClasses[id].head}>
                <span className={columnHeaderLabelClass}>
                  {ticketColumnLabels[id]}
                </span>
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {skeletonRows.map((row, i) => (
            <TableRow key={i} className="hover:bg-transparent">
              <TableCell>
                <div className="space-y-1.5">
                  <Skeleton className={`h-4 max-w-full ${row.subject}`} />
                  <Skeleton className={`h-3.5 max-w-full ${row.requester}`} />
                </div>
              </TableCell>
              <TableCell className={ticketColumnClasses.status.cell}>
                <Skeleton className="h-5 w-16 rounded-full" />
              </TableCell>
              <TableCell className={ticketColumnClasses.priority.cell}>
                <Skeleton className="h-5 w-16 rounded-full" />
              </TableCell>
              <TableCell className={ticketColumnClasses.category.cell}>
                <Skeleton className="h-5 w-28 rounded-full" />
              </TableCell>
              <TableCell className={ticketColumnClasses.assignee.cell}>
                <Skeleton className="h-4 w-24" />
              </TableCell>
              <TableCell>
                <Skeleton className="h-4 w-20" />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

/** Card view while tickets load: placeholder cards in the same grid. */
function TicketCardsSkeleton() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading tickets">
      <div className="mb-4 flex flex-wrap gap-2" aria-hidden>
        {[20, 20, 24, 24, 24, 20].map((width, i) => (
          <Skeleton
            key={i}
            className="h-8 rounded-md"
            style={{ width: `${width * 0.25}rem` }}
          />
        ))}
      </div>
      <div
        className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
        aria-hidden
      >
        {skeletonRows.map((row, i) => (
          <div
            key={i}
            className="flex flex-col gap-3 rounded-2xl bg-card p-4 shadow-apple dark:shadow-none dark:ring-1 dark:ring-white/[0.06]"
          >
            <div className="flex gap-1.5">
              <Skeleton className="h-5 w-14 rounded-full" />
              <Skeleton className="h-5 w-16 rounded-full" />
              <Skeleton className="h-5 w-28 rounded-full" />
            </div>
            <Skeleton className={`h-4 max-w-full ${row.subject}`} />
            <Skeleton className={`h-3.5 max-w-full ${row.requester}`} />
            <div className="flex justify-between border-t pt-3">
              <Skeleton className="h-3.5 w-24" />
              <Skeleton className="h-3.5 w-20" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
