import type { DashboardStats } from '@helpdesk/shared';
import { CheckCircleIcon } from '@phosphor-icons/react';
import { Link } from 'react-router';
import { formatRelativeTime } from '@/modules/tickets/relative-time';
import { TicketPriorityBadge } from '@/modules/tickets/ticket-badges';

type Tickets = DashboardStats['needsAttention'];

/**
 * Open urgent and high-priority tickets nobody has answered yet, most
 * urgent and oldest first. Each opens the ticket list searched for it.
 */
export function NeedsAttention({ tickets }: { tickets: Tickets }) {
  if (tickets.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 py-8 text-center text-sm text-muted-foreground">
        <CheckCircleIcon
          aria-hidden
          weight="fill"
          className="size-7 text-system-green"
        />
        Nothing urgent is waiting for a reply.
      </div>
    );
  }
  return (
    <ul className="-mx-2 flex flex-col">
      {tickets.map((ticket) => (
        <li key={ticket.id}>
          <Link
            to={`/tickets?status=open&search=${encodeURIComponent(ticket.subject)}`}
            className="flex flex-col gap-1 rounded-xl px-2 py-2.5 outline-none hover:bg-fill/60 focus-visible:ring-[3px] focus-visible:ring-ring/45"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-sm font-medium">
                {ticket.subject}
              </span>
              <TicketPriorityBadge priority={ticket.priority} />
            </div>
            <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
              <span className="truncate">
                {ticket.requesterName ?? ticket.requesterEmail}
                {' · '}
                {ticket.assignee?.name ?? 'Unassigned'}
              </span>
              <time dateTime={ticket.createdAt} className="shrink-0">
                Arrived {formatRelativeTime(ticket.createdAt)}
              </time>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}
