import {
  TICKET_STATUS_TRANSITIONS,
  TicketStatus,
  type TicketDetail,
} from '@helpdesk/shared';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { TicketStatusDot } from '../ticket-badges';
import { ticketStatusLabels } from '../ticket-labels';
import { ticketUpdateErrorMessage } from '../ticket-update-error';
import { useUpdateTicket } from '../tickets-api';

/**
 * The ticket's status, offering only the moves allowed from it (open →
 * resolved → closed; resolved can reopen). A closed ticket is final, so the
 * select is off. Shows the choice right away while it saves.
 */
export function StatusSelect({ ticket }: { ticket: TicketDetail }) {
  const update = useUpdateTicket(ticket.id);
  const status =
    update.isPending && update.variables.status
      ? update.variables.status
      : ticket.status;

  // The current status and where it can go, in workflow order.
  const allowed = TICKET_STATUS_TRANSITIONS[ticket.status];
  const options = Object.values(TicketStatus).filter(
    (option) => option === ticket.status || allowed.includes(option),
  );
  const final = allowed.length === 0;

  return (
    <div className="flex flex-col gap-1.5">
      <Select
        value={status}
        onValueChange={(value) => {
          if (value !== ticket.status) {
            update.mutate({ status: value as TicketStatus });
          }
        }}
        disabled={update.isPending || final}
      >
        <SelectTrigger size="sm" aria-label="Status" className="w-full!">
          <SelectValue />
        </SelectTrigger>
        <SelectContent position="popper" align="start">
          {options.map((option) => (
            <SelectItem key={option} value={option}>
              <TicketStatusDot status={option} />
              {ticketStatusLabels[option]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {final && (
        <p className="text-xs text-muted-foreground">
          Closed tickets are final.
        </p>
      )}
      {update.isError && (
        <p role="alert" className="text-sm text-destructive">
          {ticketUpdateErrorMessage(update.error)}
        </p>
      )}
    </div>
  );
}
