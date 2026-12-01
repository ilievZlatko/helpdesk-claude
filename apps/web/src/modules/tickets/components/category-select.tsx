import { TicketCategory, type TicketDetail } from '@helpdesk/shared';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ticketCategoryLabels, unclassifiedLabel } from '../ticket-labels';
import { ticketUpdateErrorMessage } from '../ticket-update-error';
import { useUpdateTicket } from '../tickets-api';

/**
 * The ticket's category. An unclassified ticket shows "Unclassified" until
 * one is picked; it can't go back to unclassified. Shows the choice right
 * away while it saves.
 */
export function CategorySelect({ ticket }: { ticket: TicketDetail }) {
  const update = useUpdateTicket(ticket.id);
  const category =
    update.isPending && update.variables.category
      ? update.variables.category
      : ticket.category;

  return (
    <div className="flex flex-col gap-1.5">
      <Select
        // Radix shows the placeholder for an empty value.
        value={category ?? ''}
        onValueChange={(value) => {
          if (value && value !== ticket.category) {
            update.mutate({ category: value as TicketCategory });
          }
        }}
        disabled={update.isPending}
      >
        <SelectTrigger size="sm" aria-label="Category" className="w-full!">
          <SelectValue placeholder={unclassifiedLabel} />
        </SelectTrigger>
        <SelectContent position="popper" align="start">
          {Object.values(TicketCategory).map((option) => (
            <SelectItem key={option} value={option}>
              {ticketCategoryLabels[option]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {update.isError && (
        <p role="alert" className="text-sm text-destructive">
          {ticketUpdateErrorMessage(update.error)}
        </p>
      )}
    </div>
  );
}
