import {
  TicketPriority,
  TicketStatus,
  type TicketCategory,
} from '@helpdesk/shared';
import {
  ArrowDownIcon,
  ArrowUpIcon,
  EqualsIcon,
  WarningIcon,
  type Icon,
} from '@phosphor-icons/react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import {
  ticketCategoryLabels,
  ticketPriorityLabels,
  ticketStatusLabels,
  unclassifiedLabel,
} from './ticket-labels';

const statusStyles: Record<TicketStatus, { badge: string; dot: string }> = {
  [TicketStatus.Open]: {
    badge:
      'border-primary/30 bg-primary/10 text-primary dark:bg-primary/20 dark:text-blue-200',
    dot: 'bg-primary dark:bg-blue-300',
  },
  [TicketStatus.Resolved]: {
    badge:
      'border-emerald-600/30 bg-emerald-600/10 text-emerald-700 dark:border-emerald-400/30 dark:bg-emerald-400/10 dark:text-emerald-300',
    dot: 'bg-emerald-600 dark:bg-emerald-400',
  },
  [TicketStatus.Closed]: {
    badge: 'border-border bg-muted text-muted-foreground',
    dot: 'bg-slate-400',
  },
};

/** A ticket's status: open (blue), resolved (green) or closed (grey). */
export function TicketStatusBadge({ status }: { status: TicketStatus }) {
  const style = statusStyles[status];
  return (
    <Badge variant="outline" className={cn('gap-1.5', style.badge)}>
      <span aria-hidden className={cn('size-1.5 rounded-full', style.dot)} />
      {ticketStatusLabels[status]}
    </Badge>
  );
}

const priorityStyles: Record<TicketPriority, { badge: string; Icon: Icon }> = {
  [TicketPriority.Urgent]: {
    badge:
      'border-red-600/30 bg-red-600/10 text-red-700 dark:border-red-400/30 dark:bg-red-400/15 dark:text-red-300',
    Icon: WarningIcon,
  },
  [TicketPriority.High]: {
    badge:
      'border-amber-600/30 bg-amber-500/10 text-amber-800 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-300',
    Icon: ArrowUpIcon,
  },
  [TicketPriority.Normal]: {
    badge: 'bg-secondary text-secondary-foreground',
    Icon: EqualsIcon,
  },
  [TicketPriority.Low]: {
    badge: 'border-border text-muted-foreground',
    Icon: ArrowDownIcon,
  },
};

/**
 * A ticket's priority, with an icon so it doesn't rely on colour alone:
 * urgent (red, warning), high (amber, up), normal, low (down).
 */
export function TicketPriorityBadge({
  priority,
}: {
  priority: TicketPriority;
}) {
  const { badge, Icon } = priorityStyles[priority];
  return (
    <Badge variant="outline" className={badge}>
      <Icon aria-hidden weight="bold" />
      {ticketPriorityLabels[priority]}
    </Badge>
  );
}

/** A ticket's category, or a dashed "Unclassified" when it has none yet. */
export function TicketCategoryBadge({
  category,
}: {
  category: TicketCategory | null;
}) {
  if (!category) {
    return (
      <Badge
        variant="outline"
        className="border-dashed font-normal text-muted-foreground"
      >
        {unclassifiedLabel}
      </Badge>
    );
  }
  return (
    <Badge variant="outline" className="font-normal">
      {ticketCategoryLabels[category]}
    </Badge>
  );
}
