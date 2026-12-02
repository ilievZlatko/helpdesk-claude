import { zodResolver } from '@hookform/resolvers/zod';
import {
  TICKET_REPLY_MAX,
  TicketStatus,
  ticketReplySchema,
  type TicketDetail,
  type TicketReplyFormValues,
  type TicketReplyInput,
} from '@helpdesk/shared';
import { LockSimpleIcon, PaperPlaneRightIcon } from '@phosphor-icons/react';
import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { Field, FieldError, FieldLabel } from '@/components/ui/field';
import { Textarea } from '@/components/ui/textarea';
import { HttpError } from '@/lib/api';
import { ticketUpdateErrorMessage } from '../ticket-update-error';
import { useReplyToTicket } from '../tickets-api';

/** Why a reply couldn't be saved, for the user. */
function replyErrorMessage(error: unknown): string {
  if (error instanceof HttpError && error.status === 409) {
    return 'This ticket was closed, so it can no longer get replies.';
  }
  return ticketUpdateErrorMessage(error, 'This reply is not valid.');
}

/**
 * Writes a reply to the student, under the thread. ⌘/Ctrl+Enter sends it.
 * The reply shows in the thread once saved and the box empties. A closed
 * ticket can't get replies, so it shows a note instead.
 */
export function ReplyForm({ ticket }: { ticket: TicketDetail }) {
  const reply = useReplyToTicket(ticket.id);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<TicketReplyFormValues, unknown, TicketReplyInput>({
    resolver: zodResolver(ticketReplySchema),
    defaultValues: { body: '' },
  });

  if (ticket.status === TicketStatus.Closed) {
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <LockSimpleIcon aria-hidden className="size-4" />
        This ticket is closed, so it can no longer get replies.
      </p>
    );
  }

  const send = handleSubmit((input) =>
    reply.mutate(input, { onSuccess: () => reset() }),
  );
  const to = ticket.requesterName ?? ticket.requesterEmail;

  return (
    <form
      noValidate
      aria-label="Reply"
      onSubmit={(e) => void send(e)}
      className="glass flex flex-col gap-3 rounded-2xl p-4 sm:p-5"
    >
      <Field data-invalid={!!errors.body}>
        <FieldLabel htmlFor="ticket-reply">Reply to {to}</FieldLabel>
        <Textarea
          id="ticket-reply"
          rows={5}
          className="min-h-28"
          placeholder="Write your reply…"
          maxLength={TICKET_REPLY_MAX}
          aria-invalid={!!errors.body}
          disabled={reply.isPending}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
              e.preventDefault();
              void send();
            }
          }}
          {...register('body')}
        />
        <FieldError errors={[errors.body]} />
      </Field>
      {reply.isError && (
        <p role="alert" className="text-sm text-destructive">
          {replyErrorMessage(reply.error)}
        </p>
      )}
      <div className="flex items-center justify-end gap-3">
        <span className="hidden text-xs text-muted-foreground sm:inline">
          ⌘ / Ctrl + Enter to send
        </span>
        <Button type="submit" disabled={reply.isPending}>
          <PaperPlaneRightIcon aria-hidden weight="fill" />
          {reply.isPending ? 'Sending…' : 'Send reply'}
        </Button>
      </div>
    </form>
  );
}
