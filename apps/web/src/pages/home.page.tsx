import { authClient } from '@/modules/auth/auth-client';
import { Dashboard } from '@/modules/dashboard/dashboard';
import { PageHeader } from '@/modules/layouts/page-header';

export function HomePage() {
  const { data: session } = authClient.useSession();
  const firstName = session?.user.name.split(' ')[0];
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Dashboard"
        description={
          firstName
            ? `Welcome back, ${firstName}. Here's how support is going.`
            : "Here's how support is going."
        }
      />
      <Dashboard />
    </div>
  );
}
