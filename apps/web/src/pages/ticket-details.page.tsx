import { useParams } from 'react-router';
import { authClient } from '@/modules/auth/auth-client';
import { TicketDetailView } from '@/modules/tickets/ticket-detail';

/** `/tickets/:ticketId`: one ticket with its email thread. */
export function TicketDetailsPage() {
  const { ticketId = '' } = useParams();
  const { data: session } = authClient.useSession();
  // Keyed by id so moving between tickets starts fresh.
  return (
    <TicketDetailView
      key={ticketId}
      ticketId={ticketId}
      currentUserId={session?.user.id}
    />
  );
}
