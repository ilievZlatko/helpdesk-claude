import { UserStatus } from '@helpdesk/shared';

/** Human labels for user statuses. Role labels: `roleLabel` (auth module). */
export const statusLabels: Record<UserStatus, string> = {
  [UserStatus.Active]: 'Active',
  [UserStatus.Deactivated]: 'Deactivated',
};
