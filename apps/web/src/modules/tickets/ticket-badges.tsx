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
    badge: 'bg-system-blue/12 text-label-blue dark:bg-system-blue/20',
    dot: 'bg-system-blue',
  },
  [TicketStatus.Resolved]: {
    badge: 'bg-system-green/15 text-label-green dark:bg-system-green/18',
    dot: 'bg-system-green',
  },
  [TicketStatus.Closed]: {
    badge: 'bg-fill text-muted-foreground',
    dot: 'bg-system-gray',
  },
};

/** The status's colour as a small dot, next to its label (decorative). */
export function TicketStatusDot({ status }: { status: TicketStatus }) {
  return (
    <span
      aria-hidden
      className={cn('size-1.5 shrink-0 rounded-full', statusStyles[status].dot)}
    />
  );
}

/** A ticket's status: open (blue), resolved (green) or closed (grey). */
export function TicketStatusBadge({ status }: { status: TicketStatus }) {
  return (
    <Badge className={cn('gap-1.5', statusStyles[status].badge)}>
      <TicketStatusDot status={status} />
      {ticketStatusLabels[status]}
    </Badge>
  );
}

const priorityStyles: Record<TicketPriority, { badge: string; Icon: Icon }> = {
  [TicketPriority.Urgent]: {
    badge: 'bg-system-red/12 text-label-red dark:bg-system-red/20',
    Icon: WarningIcon,
  },
  [TicketPriority.High]: {
    badge: 'bg-system-orange/15 text-label-orange dark:bg-system-orange/18',
    Icon: ArrowUpIcon,
  },
  [TicketPriority.Normal]: {
    badge: 'bg-fill text-foreground',
    Icon: EqualsIcon,
  },
  [TicketPriority.Low]: {
    badge: 'bg-transparent text-muted-foreground ring-1 ring-border ring-inset',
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
    <Badge className={badge}>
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
        className="border-dashed border-border font-normal text-muted-foreground"
      >
        {unclassifiedLabel}
      </Badge>
    );
  }
  return (
    <Badge className="bg-fill font-normal text-foreground">
      {ticketCategoryLabels[category]}
    </Badge>
  );
}
