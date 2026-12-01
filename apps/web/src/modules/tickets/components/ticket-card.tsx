import type { TicketListItem } from '@helpdesk/shared';
import { ChatCircleIcon, UserIcon } from '@phosphor-icons/react';
import { formatDateTime, formatRelativeTime } from '../relative-time';
import { TicketLink } from '../ticket-link';
import {
  TicketCategoryBadge,
  TicketPriorityBadge,
  TicketStatusBadge,
} from '../ticket-badges';

/**
 * One ticket in card view: subject, requester, badges, assignee and age.
 * The subject links to the ticket, and the link covers the whole card.
 */
export function TicketCard({ ticket }: { ticket: TicketListItem }) {
  const messages =
    ticket.messageCount === 1 ? '1 message' : `${ticket.messageCount} messages`;
  return (
    <article
      aria-label={ticket.subject}
      className="glass relative flex w-full flex-col gap-3 rounded-2xl p-4 text-card-foreground transition-transform has-[a:focus-visible]:ring-[3px] has-[a:focus-visible]:ring-ring/45 duration-200 ease-out hover:-translate-y-0.5 motion-reduce:hover:translate-y-0"
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <TicketStatusBadge status={ticket.status} />
        <TicketPriorityBadge priority={ticket.priority} />
        <TicketCategoryBadge category={ticket.category} />
      </div>
      <div className="min-w-0">
        <h3 className="line-clamp-2 font-medium">
          <TicketLink
            ticketId={ticket.id}
            className="outline-none after:absolute after:inset-0 after:rounded-2xl"
          >
            {ticket.subject}
          </TicketLink>
        </h3>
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
