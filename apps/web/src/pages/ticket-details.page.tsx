import { useParams } from 'react-router';
import { TicketDetailView } from '@/modules/tickets/ticket-detail';

/** `/tickets/:ticketId`: one ticket with its description and thread. */
export function TicketDetailsPage() {
  const { ticketId = '' } = useParams();
  // Keyed by id so moving between tickets starts fresh.
  return <TicketDetailView key={ticketId} ticketId={ticketId} />;
}
