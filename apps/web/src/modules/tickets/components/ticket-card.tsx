import type { TicketListItem } from '@helpdesk/shared';
import { ChatCircleIcon, UserIcon } from '@phosphor-icons/react';
import { formatDateTime, formatRelativeTime } from '../relative-time';
import {
  TicketCategoryBadge,
  TicketPriorityBadge,
  TicketStatusBadge,
} from '../ticket-badges';

/** One ticket in card view: subject, requester, badges, assignee and age. */
export function TicketCard({ ticket }: { ticket: TicketListItem }) {
  const messages =
    ticket.messageCount === 1 ? '1 message' : `${ticket.messageCount} messages`;
  return (
    <article
      aria-label={ticket.subject}
      className="flex w-full flex-col gap-3 rounded-2xl bg-card p-4 text-card-foreground shadow-apple transition-[box-shadow,transform] duration-200 ease-out hover:-translate-y-px hover:shadow-apple-lg motion-reduce:hover:translate-y-0 dark:shadow-none dark:ring-1 dark:ring-white/[0.06] dark:hover:ring-white/15"
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <TicketStatusBadge status={ticket.status} />
        <TicketPriorityBadge priority={ticket.priority} />
        <TicketCategoryBadge category={ticket.category} />
      </div>
      <div className="min-w-0">
        <h3 className="line-clamp-2 font-medium">{ticket.subject}</h3>
        <p className="truncate text-sm text-muted-foreground">
          {ticket.requesterName
            ? `${ticket.requesterName} <${ticket.requesterEmail}>`
            : ticket.requesterEmail}
        </p>
      </div>
      <div className="mt-auto flex items-center justify-between gap-3 border-t border-border/70 pt-3 text-xs text-muted-foreground">
        <span className="flex min-w-0 items-center gap-1.5">
          <UserIcon aria-hidden className="size-3.5 shrink-0" />
          <span className="truncate">
            {ticket.assignee?.name ?? 'Unassigned'}
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-3">
          <span className="flex items-center gap-1" title={messages}>
            <ChatCircleIcon aria-hidden className="size-3.5" />
            <span className="sr-only">{messages}</span>
            <span aria-hidden>{ticket.messageCount}</span>
          </span>
          <time
            dateTime={ticket.createdAt}
            title={formatDateTime(ticket.createdAt)}
          >
            {formatRelativeTime(ticket.createdAt)}
          </time>
        </span>
      </div>
    </article>
  );
}
