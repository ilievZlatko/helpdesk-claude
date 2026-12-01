// Column definitions for the tickets table: how each column renders, sorts
// (on the server, by the sort field of the same id) and filters.
import {
  AssigneeFilter,
  CREATED_WITHIN_DAYS,
  TicketCategory,
  TicketPriority,
  TicketStatus,
  UNCLASSIFIED,
  type TicketAssignee,
  type TicketListItem,
} from '@helpdesk/shared';
import { createColumnHelper } from '@tanstack/react-table';
import type { ServerTableFeatures } from '@/lib/server-table';
import { formatDateTime, formatRelativeTime } from '../relative-time';
import {
  TicketCategoryBadge,
  TicketPriorityBadge,
  TicketStatusBadge,
} from '../ticket-badges';
import {
  categoryFilterLabel,
  ticketPriorityLabels,
  ticketStatusLabels,
} from '../ticket-labels';
import { TicketLink } from '../ticket-link';
import type { TicketColumnId } from '../ticket-list-params';
import {
  numericOptionsFilter,
  optionsFilter,
  searchFilter,
} from './ticket-filters';

const helper = createColumnHelper<ServerTableFeatures, TicketListItem>();

export const ticketColumnLabels: Record<TicketColumnId, string> = {
  subject: 'Ticket',
  status: 'Status',
  priority: 'Priority',
  category: 'Category',
  assignee: 'Assignee',
  createdAt: 'Created',
};

/**
 * Widths and breakpoints per column, shared by the table and its skeleton.
 * Fixed layout: Ticket takes what's left and truncates. Phones show Ticket
 * (with status and priority under it) and Created; tablets add Status and
 * Priority; desktops add Category and Assignee.
 */
export const ticketColumnClasses: Record<
  TicketColumnId,
  { head: string; cell: string }
> = {
  subject: { head: '', cell: '' },
  status: {
    head: 'hidden sm:table-cell sm:w-[8.5rem]',
    cell: 'hidden sm:table-cell',
  },
  priority: {
    head: 'hidden sm:table-cell sm:w-[8.5rem]',
    cell: 'hidden sm:table-cell',
  },
  category: {
    head: 'hidden lg:table-cell lg:w-[11.5rem]',
    cell: 'hidden lg:table-cell',
  },
  assignee: {
    head: 'hidden lg:table-cell lg:w-[10.5rem]',
    cell: 'hidden lg:table-cell',
  },
  createdAt: {
    head: 'w-[8.5rem] sm:w-[9.5rem]',
    cell: 'text-muted-foreground',
  },
};

const statusOptions = Object.values(TicketStatus).map((value) => ({
  value,
  label: ticketStatusLabels[value],
}));
// Most urgent first, like the sort.
const priorityOptions = Object.values(TicketPriority)
  .toReversed()
  .map((value) => ({ value, label: ticketPriorityLabels[value] }));
const categoryValues: (TicketCategory | typeof UNCLASSIFIED)[] = [
  ...Object.values(TicketCategory),
  UNCLASSIFIED,
];
const categoryOptions = categoryValues.map((value) => ({
  value,
  label: categoryFilterLabel(value),
}));
const createdOptions = CREATED_WITHIN_DAYS.map((days) => ({
  value: String(days),
  label: days === 1 ? 'Past 24 hours' : `Past ${days} days`,
}));

/** Me, the queue, then everyone else by name (not repeating the user). */
export function assigneeOptions(
  assignees: readonly TicketAssignee[],
  currentUserId?: string,
) {
  return [
    { value: AssigneeFilter.Me, label: 'Me' },
    { value: AssigneeFilter.Unassigned, label: 'Unassigned' },
    ...assignees
      .filter((assignee) => assignee.id !== currentUserId)
      .map((assignee) => ({ value: assignee.id, label: assignee.name })),
  ];
}

function meta(id: TicketColumnId) {
  return {
    label: ticketColumnLabels[id],
    headClassName: ticketColumnClasses[id].head,
    cellClassName: ticketColumnClasses[id].cell,
  };
}

/**
 * The columns. Every column sorts and filters; the assignee filter lists
 * `assignees` (with "Me" standing in for `currentUserId`).
 */
export function ticketColumns(
  assignees: readonly TicketAssignee[],
  currentUserId?: string,
) {
  return helper.columns([
    helper.accessor('subject', {
      // A–Z (or workflow order) first; set, not guessed from the value.
      sortDescFirst: false,
      meta: {
        ...meta('subject'),
        filter: searchFilter('Subject, name or email'),
      },
      cell: ({ row }) => {
        const ticket = row.original;
        return (
          <div className="min-w-0">
            <TicketLink
              ticketId={ticket.id}
              className="block truncate rounded-sm font-medium outline-none hover:text-tint hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/45"
            >
              {ticket.subject}
            </TicketLink>
            <div className="truncate text-muted-foreground">
              {ticket.requesterName ? (
                <>
                  {ticket.requesterName}{' '}
                  <span className="text-muted-foreground/80">
                    &lt;{ticket.requesterEmail}&gt;
                  </span>
                </>
              ) : (
                ticket.requesterEmail
              )}
            </div>
            {/* Phones: the status and priority columns are hidden. */}
            <div className="mt-1.5 flex flex-wrap gap-1.5 sm:hidden">
              <TicketStatusBadge status={ticket.status} />
              <TicketPriorityBadge priority={ticket.priority} />
            </div>
          </div>
        );
      },
    }),
    helper.accessor('status', {
      // A–Z (or workflow order) first; set, not guessed from the value.
      sortDescFirst: false,
      meta: {
        ...meta('status'),
        hiddenBelow: 'sm',
        filter: optionsFilter(statusOptions),
      },
      cell: ({ row }) => <TicketStatusBadge status={row.original.status} />,
    }),
    helper.accessor('priority', {
      // Most urgent first on the first click.
      sortDescFirst: true,
      meta: {
        ...meta('priority'),
        hiddenBelow: 'sm',
        filter: optionsFilter(priorityOptions),
      },
      cell: ({ row }) => (
        <TicketPriorityBadge priority={row.original.priority} />
      ),
    }),
    helper.accessor('category', {
      // A–Z (or workflow order) first; set, not guessed from the value.
      sortDescFirst: false,
      meta: {
        ...meta('category'),
        hiddenBelow: 'lg',
        filter: optionsFilter(categoryOptions),
      },
      cell: ({ row }) => (
        <TicketCategoryBadge category={row.original.category} />
      ),
    }),
    helper.accessor('assignee', {
      // A–Z (or workflow order) first; set, not guessed from the value.
      sortDescFirst: false,
      meta: {
        ...meta('assignee'),
        hiddenBelow: 'lg',
        filter: optionsFilter(assigneeOptions(assignees, currentUserId)),
      },
      cell: ({ row }) => {
        const { assignee } = row.original;
        return assignee ? (
          <span className="block truncate">{assignee.name}</span>
        ) : (
          <span className="text-muted-foreground">Unassigned</span>
        );
      },
    }),
    helper.accessor('createdAt', {
      // Newest first on the first click.
      sortDescFirst: true,
      meta: {
        ...meta('createdAt'),
        filter: numericOptionsFilter(createdOptions),
      },
      cell: ({ row }) => (
        <time
          dateTime={row.original.createdAt}
          title={formatDateTime(row.original.createdAt)}
        >
          {formatRelativeTime(row.original.createdAt)}
        </time>
      ),
    }),
  ]);
}
