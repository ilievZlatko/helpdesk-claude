import type { ReactNode } from 'react';
import {
  MessageDirection,
  type TicketDetail,
  type TicketMessage,
} from '@helpdesk/shared';
import {
  CaretLeftIcon,
  PaperclipIcon,
  WarningCircleIcon,
} from '@phosphor-icons/react';
import { Link, useLocation } from 'react-router';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { HttpError } from '@/lib/api';
import { cn } from '@/lib/utils';
import { PageHeader } from '@/modules/layouts/page-header';
import { formatDateTime, formatRelativeTime } from './relative-time';
import {
  TicketCategoryBadge,
  TicketPriorityBadge,
  TicketStatusBadge,
} from './ticket-badges';
import { ticketListPath } from './ticket-link';
import { useTicket } from './tickets-api';

/**
 * A ticket's page: its subject as the title, the description, the email
 * thread (oldest first) and, beside them, the ticket's details. Handles
 * loading, a missing ticket and a failed request.
 */
export function TicketDetailView({ ticketId }: { ticketId: string }) {
  const ticket = useTicket(ticketId);

  let body: ReactNode;
  if (ticket.isPending) {
    body = <TicketDetailSkeleton />;
  } else if (ticket.isError) {
    const notFound =
      ticket.error instanceof HttpError && ticket.error.status === 404;
    body = notFound ? (
      <Alert>
        <WarningCircleIcon aria-hidden />
        <AlertTitle>Ticket not found.</AlertTitle>
        <AlertDescription>
          It may have been deleted, or the link is wrong.
        </AlertDescription>
      </Alert>
    ) : (
      <Alert variant="destructive">
        <WarningCircleIcon aria-hidden />
        <AlertTitle>Could not load this ticket.</AlertTitle>
        <AlertDescription className="flex flex-wrap items-center gap-3">
          Check your connection and try again.
          <Button
            variant="outline"
            size="sm"
            onClick={() => void ticket.refetch()}
            disabled={ticket.isFetching}
          >
            Try again
          </Button>
        </AlertDescription>
      </Alert>
    );
  } else {
    body = <TicketContent ticket={ticket.data} />;
  }

  return (
    <div className="flex flex-col gap-4">
      <BackToTickets />
      {body}
    </div>
  );
}

/** An iOS-style back link to the list the ticket was opened from. */
function BackToTickets() {
  const location = useLocation();
  return (
    <Link
      to={ticketListPath(location.state)}
      className="-ml-1 flex w-fit items-center gap-0.5 rounded-full px-1 text-[0.9375rem] text-tint outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/45"
    >
      <CaretLeftIcon aria-hidden weight="bold" className="size-4" />
      Tickets
    </Link>
  );
}

function requesterLabel(ticket: TicketDetail): string {
  return ticket.requesterName
    ? `${ticket.requesterName} <${ticket.requesterEmail}>`
    : ticket.requesterEmail;
}

function TicketContent({ ticket }: { ticket: TicketDetail }) {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={<span className="break-words">{ticket.subject}</span>}
        description={
          <>
            {requesterLabel(ticket)} ·{' '}
            <time
              dateTime={ticket.createdAt}
              title={formatDateTime(ticket.createdAt)}
            >
              opened {formatRelativeTime(ticket.createdAt)}
            </time>
          </>
        }
      />
      <div className="flex flex-wrap items-center gap-1.5">
        <TicketStatusBadge status={ticket.status} />
        <TicketPriorityBadge priority={ticket.priority} />
        <TicketCategoryBadge category={ticket.category} />
      </div>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <Card role="region" aria-labelledby="ticket-description">
            <CardHeader>
              <CardTitle id="ticket-description">Description</CardTitle>
            </CardHeader>
            <CardContent>
              {ticket.description ? (
                <p className="max-w-[75ch] text-[0.9375rem] leading-relaxed break-words whitespace-pre-wrap">
                  {ticket.description}
                </p>
              ) : (
                <p className="text-muted-foreground">No description.</p>
              )}
            </CardContent>
          </Card>
          <section aria-labelledby="ticket-messages" className="space-y-3">
            <h2
              id="ticket-messages"
              className="text-lg font-semibold tracking-tight"
            >
              Messages{' '}
              <span className="font-normal text-muted-foreground">
                {ticket.messages.length}
              </span>
            </h2>
            {ticket.messages.length === 0 ? (
              <p className="text-muted-foreground">No messages yet.</p>
            ) : (
              <ol className="flex flex-col gap-3">
                {ticket.messages.map((message) => (
                  <li key={message.id}>
                    <MessageCard message={message} />
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>
        <TicketDetailsCard ticket={ticket} />
      </div>
    </div>
  );
}

/** Up to two initials from a name or, without one, an email address. */
function initials(name: string | null, email: string): string {
  const words = (name ?? email.split('@')[0] ?? '')
    .split(/[\s._-]+/)
    .filter(Boolean);
  return (
    words
      .slice(0, 2)
      .map((word) => word[0]!.toUpperCase())
      .join('') || '?'
  );
}

/** One email in the thread: who sent it, when, the text and attachments. */
function MessageCard({ message }: { message: TicketMessage }) {
  const inbound = message.direction === MessageDirection.Inbound;
  const sender = inbound
    ? (message.fromName ?? message.fromEmail)
    : (message.author?.name ?? message.fromName ?? message.fromEmail);
  return (
    <article
      aria-label={`${inbound ? 'Email from' : 'Reply from'} ${sender}`}
      className="glass flex flex-col gap-3 rounded-2xl p-4 sm:p-5"
    >
      <header className="flex items-start gap-3">
        <Avatar className="size-8">
          <AvatarFallback
            className={cn(
              'text-xs font-medium',
              inbound
                ? 'bg-linear-to-b from-[#a1a1a8] to-[#7c7c83] text-white'
                : 'bg-system-blue/12 text-label-blue dark:bg-system-blue/20',
            )}
          >
            {initials(
              inbound ? message.fromName : (message.author?.name ?? null),
              message.fromEmail,
            )}
          </AvatarFallback>
        </Avatar>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline gap-x-2">
            <span className="font-medium">{sender}</span>
            <span className="truncate text-sm text-muted-foreground">
              {inbound ? message.fromEmail : 'Agent reply'}
            </span>
          </div>
          <time
            dateTime={message.sentAt}
            className="text-xs text-muted-foreground"
          >
            {formatDateTime(message.sentAt)}
          </time>
        </div>
      </header>
      {message.textBody ? (
        <p className="max-w-[75ch] text-[0.9375rem] leading-relaxed break-words whitespace-pre-wrap">
          {message.textBody}
        </p>
      ) : (
        <p className="text-sm text-muted-foreground italic">
          This email has no plain-text version.
        </p>
      )}
      {message.attachments.length > 0 && (
        <ul
          aria-label="Attachments"
          className="flex flex-wrap gap-2 border-t border-border/70 pt-3"
        >
          {message.attachments.map((attachment, i) => (
            <li
              key={i}
              className="flex items-center gap-1.5 rounded-full bg-fill px-3 py-1 text-xs"
            >
              <PaperclipIcon aria-hidden className="size-3.5" />
              <span className="max-w-56 truncate">{attachment.name}</span>
              <span className="text-muted-foreground">
                {formatBytes(attachment.size)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}

/** A file size the way Finder shows it: "512 bytes", "2.4 KB", "1.2 MB". */
export function formatBytes(bytes: number): string {
  if (bytes < 1000) return `${bytes} bytes`;
  if (bytes < 1_000_000) return `${(bytes / 1000).toFixed(1)} KB`;
  return `${(bytes / 1_000_000).toFixed(1)} MB`;
}

function DateValue({ iso }: { iso: string }) {
  return (
    <time dateTime={iso} title={formatDateTime(iso)}>
      {formatRelativeTime(iso)}
    </time>
  );
}

/** The ticket's facts, as a list of label / value rows. */
function TicketDetailsCard({ ticket }: { ticket: TicketDetail }) {
  const rows: [string, ReactNode][] = [
    [
      'Requester',
      <>
        {ticket.requesterName && (
          <span className="block">{ticket.requesterName}</span>
        )}
        <a
          href={`mailto:${ticket.requesterEmail}`}
          className="block break-all text-tint hover:underline"
        >
          {ticket.requesterEmail}
        </a>
      </>,
    ],
    ['Assignee', ticket.assignee?.name ?? 'Unassigned'],
    ['Created', <DateValue iso={ticket.createdAt} />],
    ['Last updated', <DateValue iso={ticket.updatedAt} />],
  ];
  if (ticket.resolvedAt) {
    rows.push(['Resolved', <DateValue iso={ticket.resolvedAt} />]);
  }
  if (ticket.closedAt) {
    rows.push(['Closed', <DateValue iso={ticket.closedAt} />]);
  }

  return (
    <Card
      role="region"
      aria-labelledby="ticket-details"
      className="lg:sticky lg:top-20"
    >
      <CardHeader>
        <CardTitle id="ticket-details">Details</CardTitle>
      </CardHeader>
      <CardContent>
        <dl className="divide-y divide-border text-sm">
          {rows.map(([label, value]) => (
            <div
              key={label}
              className="grid grid-cols-[7rem_minmax(0,1fr)] gap-3 py-2.5 first:pt-0 last:pb-0"
            >
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="min-w-0">{value}</dd>
            </div>
          ))}
        </dl>
      </CardContent>
    </Card>
  );
}

/** The page's shape while the ticket loads. */
function TicketDetailSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Loading ticket"
      className="flex flex-col gap-6"
    >
      <div className="space-y-2 pt-4 pb-2" aria-hidden>
        <Skeleton className="h-9 w-2/3 max-w-xl" />
        <Skeleton className="h-4 w-72 max-w-full" />
      </div>
      <div className="flex gap-1.5" aria-hidden>
        <Skeleton className="h-5 w-14 rounded-full" />
        <Skeleton className="h-5 w-16 rounded-full" />
        <Skeleton className="h-5 w-28 rounded-full" />
      </div>
      <div
        className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]"
        aria-hidden
      >
        <div className="glass space-y-3 rounded-2xl p-6">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-5/6" />
          <Skeleton className="h-4 w-2/3" />
        </div>
        <div className="glass space-y-3 rounded-2xl p-6">
          <Skeleton className="h-4 w-16" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-4/5" />
        </div>
      </div>
    </div>
  );
}
