import { zodResolver } from '@hookform/resolvers/zod';
import {
  TICKET_REPLY_MAX,
  TicketStatus,
  ticketReplySchema,
  type TicketDetail,
  type TicketReplyFormValues,
  type TicketReplyInput,
} from '@helpdesk/shared';
import {
  ArrowCounterClockwiseIcon,
  LockSimpleIcon,
  PaperPlaneRightIcon,
  SparkleIcon,
} from '@phosphor-icons/react';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { Field, FieldError, FieldLabel } from '@/components/ui/field';
import { Textarea } from '@/components/ui/textarea';
import { HttpError } from '@/lib/api';
import { ticketUpdateErrorMessage } from '../ticket-update-error';
import { usePolishReply, useReplyToTicket } from '../tickets-api';

/** Why a reply couldn't be saved, for the user. */
function replyErrorMessage(error: unknown): string {
  if (error instanceof HttpError && error.status === 409) {
    return 'This ticket was closed, so it can no longer get replies.';
  }
  return ticketUpdateErrorMessage(error, 'This reply is not valid.');
}

/** Why a draft couldn't be polished, for the user. */
function polishErrorMessage(error: unknown): string {
  if (error instanceof HttpError && error.status === 503) {
    return 'Polishing is not set up on this server.';
  }
  return 'Could not polish the reply. Try again.';
}

/** The draft before and after the last polish, to undo it. */
interface PolishUndo {
  before: string;
  after: string;
}

/**
 * Writes a reply to the student, under the thread. ⌘/Ctrl+Enter sends it.
 * The reply shows in the thread once saved and the box empties. Polish
 * rewrites the draft with AI into a polite, professional email for the agent
 * to check before sending; Undo brings the draft back until the agent edits it. A
 * closed ticket can't get replies, so it shows a note instead.
 */
export function ReplyForm({ ticket }: { ticket: TicketDetail }) {
  const reply = useReplyToTicket(ticket.id);
  const polish = usePolishReply(ticket.id);
  const [undo, setUndo] = useState<PolishUndo | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    setValue,
    clearErrors,
    control,
    formState: { errors },
  } = useForm<TicketReplyFormValues, unknown, TicketReplyInput>({
    resolver: zodResolver(ticketReplySchema),
    defaultValues: { body: '' },
  });
  const draft = useWatch({ control, name: 'body' });

  if (ticket.status === TicketStatus.Closed) {
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <LockSimpleIcon aria-hidden className="size-4" />
        This ticket is closed, so it can no longer get replies.
      </p>
    );
  }

  const busy = reply.isPending || polish.isPending;
  const canUndo = undo !== null && draft === undo.after;

  const send = handleSubmit((input) =>
    reply.mutate(input, {
      onSuccess: () => {
        reset();
        setUndo(null);
      },
    }),
  );
  const polishDraft = () =>
    polish.mutate(
      { body: draft },
      {
        onSuccess: (polished) => {
          setUndo({ before: draft, after: polished });
          setValue('body', polished, { shouldDirty: true });
          clearErrors('body');
        },
      },
    );
  const undoPolish = () => {
    if (!undo) return;
    setValue('body', undo.before, { shouldDirty: true });
    setUndo(null);
    polish.reset();
  };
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
          disabled={busy}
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
      {polish.isError && (
        <p role="alert" className="text-sm text-destructive">
          {polishErrorMessage(polish.error)}
        </p>
      )}
      <p role="status" className="sr-only">
        {polish.isSuccess && canUndo
          ? 'Reply polished. Check it before sending.'
          : ''}
      </p>
      {reply.isError && (
        <p role="alert" className="text-sm text-destructive">
          {replyErrorMessage(reply.error)}
        </p>
      )}
      <div className="flex items-center justify-end gap-3">
        <span className="hidden text-xs text-muted-foreground sm:inline">
          ⌘ / Ctrl + Enter to send
        </span>
        {canUndo && (
          <Button
            type="button"
            variant="ghost"
            disabled={busy}
            onClick={undoPolish}
          >
            <ArrowCounterClockwiseIcon aria-hidden />
            Undo
          </Button>
        )}
        <Button
          type="button"
          variant="secondary"
          disabled={busy || !draft.trim()}
          onClick={polishDraft}
        >
          <SparkleIcon aria-hidden weight="fill" />
          {polish.isPending ? 'Polishing…' : 'Polish'}
        </Button>
        <Button type="submit" disabled={busy}>
          <PaperPlaneRightIcon aria-hidden weight="fill" />
          {reply.isPending ? 'Sending…' : 'Send reply'}
        </Button>
      </div>
    </form>
  );
}
