import { UserRole, UserStatus } from '@helpdesk/shared';
import { Badge } from '@/components/ui/badge';
import { roleLabel } from '@/modules/auth/user-display';
import { cn } from '@/lib/utils';
import { statusLabels } from './user-labels';

export function RoleBadge({ role }: { role: UserRole }) {
  return (
    <Badge
      className={cn(
        role === UserRole.Admin
          ? 'bg-system-blue/12 text-label-blue dark:bg-system-blue/20'
          : 'bg-fill text-foreground',
      )}
    >
      {roleLabel(role)}
    </Badge>
  );
}

export function StatusBadge({ status }: { status: UserStatus }) {
  const active = status === UserStatus.Active;
  return (
    <Badge
      className={cn(
        'gap-1.5',
        active
          ? 'bg-system-green/15 text-label-green dark:bg-system-green/18'
          : 'bg-fill text-muted-foreground',
      )}
    >
      <span
        aria-hidden
        className={cn(
          'size-1.5 rounded-full',
          active ? 'bg-system-green' : 'bg-system-gray',
        )}
      />
      {statusLabels[status]}
    </Badge>
  );
}
