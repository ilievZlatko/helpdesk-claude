import {
  ArrowDownIcon,
  ArrowUpIcon,
  CaretUpDownIcon,
} from '@phosphor-icons/react';
import { Button } from '@/components/ui/button';
import type { ColumnSortState } from '@/lib/table';

type SortableColumnHeaderProps = {
  label: string;
  sorted: ColumnSortState;
  onToggle: () => void;
};

/**
 * A column heading that sorts its column when clicked, with an arrow for the
 * current direction. Put `aria-sort={ariaSort(sorted)}` (from `@/lib/table`)
 * on the `<th>` so assistive tech announces the order.
 */
export function SortableColumnHeader({
  label,
  sorted,
  onToggle,
}: SortableColumnHeaderProps) {
  const Icon =
    sorted === 'asc'
      ? ArrowUpIcon
      : sorted === 'desc'
        ? ArrowDownIcon
        : CaretUpDownIcon;
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      onClick={onToggle}
      className="-ml-2.5 h-8 gap-1.5 px-2.5 font-medium text-muted-foreground hover:text-foreground data-[sorted=true]:text-foreground"
      data-sorted={sorted !== false}
    >
      {label}
      <Icon
        aria-hidden
        className={sorted ? 'size-3.5' : 'size-3.5 opacity-50'}
      />
    </Button>
  );
}
