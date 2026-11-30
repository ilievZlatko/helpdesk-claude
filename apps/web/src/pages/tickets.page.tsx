import { Card, CardContent } from '@/components/ui/card';
import { ViewModeToggle } from '@/components/view-mode-toggle';
import { authClient } from '@/modules/auth/auth-client';
import { PageHeader } from '@/modules/layouts/page-header';
import { TicketsList } from '@/modules/tickets/tickets-list';
import { useTicketsView } from '@/modules/tickets/tickets-view';

export function TicketsPage() {
  const { data: session } = authClient.useSession();
  const [view, setView] = useTicketsView();
  const list = <TicketsList view={view} currentUserId={session?.user.id} />;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Tickets"
        description="Support email from students and the replies to it."
        actions={<ViewModeToggle value={view} onChange={setView} />}
      />
      {/* The table sits in a card; cards sit right on the page. */}
      {view === 'table' ? (
        <Card>
          <CardContent>{list}</CardContent>
        </Card>
      ) : (
        list
      )}
    </div>
  );
}
