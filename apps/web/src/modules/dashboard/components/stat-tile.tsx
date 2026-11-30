import type { ReactNode } from 'react';
import type { Icon } from '@phosphor-icons/react';
import { Link } from 'react-router';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';

type StatTileProps = {
  label: string;
  value: string;
  icon: Icon;
  /** A line under the value: a delta or a detail. */
  footer?: ReactNode;
  /** A small trend chart at the bottom. */
  trend?: ReactNode;
  /** Opens the ticket list filtered to what the tile counts. */
  to?: string;
  stale?: boolean;
};

/**
 * One headline number: label, value (proportional figures), a line of
 * context, and optionally a trend. Links to the matching tickets.
 */
export function StatTile({
  label,
  value,
  icon: Icon,
  footer,
  trend,
  to,
  stale,
}: StatTileProps) {
  const card = (
    <Card
      className={cn(
        'h-full gap-2 px-5 py-4 transition-[opacity,transform] duration-200',
        to &&
          'group-hover:-translate-y-0.5 motion-reduce:group-hover:translate-y-0',
        stale && 'opacity-60',
      )}
    >
      <div className="flex items-center justify-between gap-2 text-sm text-muted-foreground">
        <span>{label}</span>
        <Icon aria-hidden className="size-4" />
      </div>
      <div className="text-[1.75rem] leading-tight font-semibold tracking-tight">
        {value}
      </div>
      {footer && <div className="text-xs">{footer}</div>}
      {trend && <div className="mt-auto pt-1">{trend}</div>}
    </Card>
  );
  if (!to) return card;
  return (
    <Link
      to={to}
      className="group block rounded-2xl outline-none focus-visible:ring-[3px] focus-visible:ring-ring/45"
    >
      {card}
      <span className="sr-only">Show these tickets</span>
    </Link>
  );
}
