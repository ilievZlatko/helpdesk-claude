import { useId, useState } from 'react';
import type { TicketSummary } from '@helpdesk/shared';
import {
  ArrowClockwiseIcon,
  ArrowRightIcon,
  SparkleIcon,
} from '@phosphor-icons/react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { HttpError } from '@/lib/api';
import { formatDateTime, formatRelativeTime } from '../relative-time';
import { useSummarizeTicket } from '../tickets-api';

/** Why a summary couldn't be made, for the user. */
function summaryErrorMessage(error: unknown): string {
  if (error instanceof HttpError) {
    if (error.status === 503) {
      return 'Summaries are not set up on this server.';
    }
    if (error.status === 404) return 'This ticket no longer exists.';
  }
  return 'Could not summarize this ticket. Try again.';
}

/**
 * Summarize: an AI summary of the ticket and its thread (overview, key
 * points, next step), made fresh each time it's asked for and never saved.
 * Regenerate keeps the last summary on screen until the new one arrives.
 */
export function TicketSummaryPanel({ ticketId }: { ticketId: string }) {
  const summarize = useSummarizeTicket(ticketId);
  // The mutation forgets its result when it runs again; keep the last one.
  const [summary, setSummary] = useState<TicketSummary | null>(null);
  const headingId = useId();

  const run = () =>
    summarize.mutate(undefined, { onSuccess: (result) => setSummary(result) });

  const error = summarize.isError && (
    <p role="alert" className="text-sm text-destructive">
      {summaryErrorMessage(summarize.error)}
    </p>
  );

  if (!summary && !summarize.isPending) {
    return (
      <div className="flex flex-col items-start gap-2">
        <Button type="button" variant="secondary" onClick={run}>
          <SparkleIcon aria-hidden weight="fill" />
          Summarize
        </Button>
        {error}
      </div>
    );
  }

  return (
    <section
      aria-labelledby={headingId}
      aria-busy={summarize.isPending}
      className="glass flex flex-col gap-3 rounded-2xl p-4 sm:p-5"
    >
      <div className="flex items-center gap-2">
        <SparkleIcon aria-hidden weight="fill" className="size-4 text-tint" />
        <h3 id={headingId} className="font-semibold tracking-tight">
          Summary
        </h3>
        {summary && (
          <time
            dateTime={summary.generatedAt}
            title={formatDateTime(summary.generatedAt)}
            className="text-xs text-muted-foreground"
          >
            {formatRelativeTime(summary.generatedAt)}
          </time>
        )}
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="ml-auto"
          disabled={summarize.isPending}
          onClick={run}
        >
          <ArrowClockwiseIcon
            aria-hidden
            className={
              summarize.isPending
                ? 'animate-spin motion-reduce:animate-none'
                : undefined
            }
          />
          {summarize.isPending ? 'Summarizing…' : 'Regenerate'}
        </Button>
      </div>

      {summary ? (
        <div
          className={
            summarize.isPending
              ? 'flex flex-col gap-3 opacity-60 transition-opacity duration-200'
              : 'flex flex-col gap-3 transition-opacity duration-200'
          }
        >
          <p className="text-[0.9375rem] leading-relaxed">{summary.summary}</p>
          {summary.keyPoints.length > 0 && (
            <ul className="flex list-disc flex-col gap-1 pl-5 text-sm marker:text-muted-foreground">
              {summary.keyPoints.map((point, index) => (
                <li key={index}>{point}</li>
              ))}
            </ul>
          )}
          {summary.nextStep && (
            <p className="flex items-start gap-2 rounded-xl bg-system-blue/12 px-3 py-2 text-sm dark:bg-system-blue/20">
              <ArrowRightIcon
                aria-hidden
                weight="bold"
                className="mt-0.5 size-4 shrink-0 text-label-blue"
              />
              <span>
                <span className="font-medium text-label-blue">Next step: </span>
                {summary.nextStep}
              </span>
            </p>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-2" aria-hidden>
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-11/12" />
          <Skeleton className="h-4 w-2/3" />
        </div>
      )}

      {error}
      <p className="text-xs text-muted-foreground">
        Written by AI from this ticket's emails. Check it before relying on it.
      </p>
    </section>
  );
}
