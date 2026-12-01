import type { TicketAssignee, TicketDetail } from '@helpdesk/shared';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ticketUpdateErrorMessage } from '../ticket-update-error';
import { useTicketAssignees, useUpdateTicket } from '../tickets-api';

/** The select's value for "nobody" (Radix needs a non-empty value). */
const UNASSIGNED = 'unassigned';

type AssigneePickerProps = {
  ticket: TicketDetail;
  /** The signed-in user, for "Assign to me". */
  currentUserId?: string;
};

/**
 * Who works on the ticket: a select of everyone who can be assigned (or
 * Unassigned), and "Assign to me" when the ticket isn't the user's already.
 * Shows the choice right away while it saves.
 */
export function AssigneePicker({ ticket, currentUserId }: AssigneePickerProps) {
  const assignees = useTicketAssignees();
  const update = useUpdateTicket(ticket.id);

  // While a change saves, show it; afterwards the ticket has it.
  const assigneeId =
    update.isPending && update.variables.assigneeId !== undefined
      ? update.variables.assigneeId
      : (ticket.assignee?.id ?? null);

  // The current assignee may no longer be assignable (e.g. deactivated); keep
  // them in the list so the select can still show them.
  const options: TicketAssignee[] = [...(assignees.data ?? [])];
  if (ticket.assignee && !options.some((o) => o.id === ticket.assignee!.id)) {
    options.unshift(ticket.assignee);
  }

  const assign = (id: string | null) => {
    if (id !== assigneeId) update.mutate({ assigneeId: id });
  };

  return (
    <div className="flex flex-col items-start gap-2">
      <Select
        value={assigneeId ?? UNASSIGNED}
        onValueChange={(value) => assign(value === UNASSIGNED ? null : value)}
        disabled={update.isPending}
      >
        <SelectTrigger size="sm" aria-label="Assignee" className="w-full!">
          <SelectValue />
        </SelectTrigger>
        <SelectContent position="popper" align="start">
          <SelectItem value={UNASSIGNED}>Unassigned</SelectItem>
          {options.map((option) => (
            <SelectItem key={option.id} value={option.id}>
              {option.id === currentUserId
                ? `${option.name} (me)`
                : option.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {currentUserId && assigneeId !== currentUserId && (
        <Button
          variant="secondary"
          size="sm"
          onClick={() => assign(currentUserId)}
          disabled={update.isPending}
        >
          Assign to me
        </Button>
      )}
      {update.isError && (
        <p role="alert" className="text-sm text-destructive">
          {ticketUpdateErrorMessage(
            update.error,
            'This person can no longer be assigned tickets.',
          )}
        </p>
      )}
    </div>
  );
}
