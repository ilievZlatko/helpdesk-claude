import type { DashboardPeriod, DashboardStats } from '@helpdesk/shared';
import { Link } from 'react-router';
import { cn } from '@/lib/utils';
import { categoryFilterLabel } from '@/modules/tickets/ticket-labels';
import { formatCount } from '../dashboard-format';
import { DataTable } from './data-table';

type Categories = DashboardStats['categories'];
type Category = Categories[number]['category'];

/**
 * Fixed colour per category (never by rank), and the label ink that reads
 * on it (white or near-black by the fill's lightness, per theme).
 */
const style: Record<Category, { fill: string; ink: string }> = {
  general_question: { fill: 'bg-chart-1', ink: 'text-white' },
  technical_question: {
    fill: 'bg-chart-2',
    ink: 'text-[#1d1d1f]',
  },
  refund_request: { fill: 'bg-chart-3', ink: 'text-white' },
  unclassified: {
    fill: 'bg-chart-muted',
    ink: 'text-[#1d1d1f] dark:text-white',
  },
};

/** Shares below this (%) don't print their label inside the block. */
const LABEL_MIN_SHARE = 12;

type Props = { categories: Categories; days: DashboardPeriod };

/**
 * New tickets by category as one tall segmented bar (part of a whole): each
 * block's width is its share, with the share printed inside when it fits,
 * a legend in block order, and each block opening the matching tickets.
 */
export function CategoryBreakdown({ categories, days }: Props) {
  const total = categories.reduce((sum, row) => sum + row.count, 0);
  if (total === 0) {
    return (
      <p className="py-6 text-sm text-muted-foreground">
        No new tickets in this period.
      </p>
    );
  }
  const parts = categories
    .filter((row) => row.count > 0)
    .map((row) => ({
      ...row,
      label: categoryFilterLabel(row.category),
      share: Math.round((row.count / total) * 100),
      to: `/tickets?category=${row.category}&createdWithin=${days}`,
    }));
  return (
    <div className="flex flex-col gap-4">
      <div
        className="flex h-7 gap-0.5"
        role="list"
        aria-label="Share by category"
      >
        {parts.map((part) => (
          <Link
            key={part.category}
            role="listitem"
            to={part.to}
            title={`${part.label}: ${formatCount(part.count)} (${part.share}%)`}
            aria-label={`${part.label}: ${formatCount(part.count)} tickets, ${part.share}%`}
            style={{ flexGrow: part.count }}
            className={cn(
              'flex min-w-1 basis-0 items-center rounded-[4px] px-2 text-xs font-semibold transition-[filter] outline-none hover:brightness-110 focus-visible:ring-[3px] focus-visible:ring-ring/45',
              style[part.category].fill,
              style[part.category].ink,
            )}
          >
            {part.share >= LABEL_MIN_SHARE && `${part.share}%`}
          </Link>
        ))}
      </div>
      <ul className="flex flex-col gap-2 text-sm">
        {parts.map((part) => (
          <li key={part.category} className="flex items-center gap-2">
            <span
              aria-hidden
              className={cn(
                'size-2.5 shrink-0 rounded-[3px]',
                style[part.category].fill,
              )}
            />
            <span className="min-w-0 truncate">{part.label}</span>
            <span className="ml-auto text-muted-foreground tabular-nums">
              {formatCount(part.count)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function CategoryTable({ categories }: { categories: Categories }) {
  const total = categories.reduce((sum, row) => sum + row.count, 0);
  return (
    <DataTable
      caption="New tickets by category"
      columns={['Category', 'Tickets', 'Share']}
      rows={categories.map((row) => [
        categoryFilterLabel(row.category),
        row.count,
        total ? `${Math.round((row.count / total) * 100)}%` : '—',
      ])}
    />
  );
}
