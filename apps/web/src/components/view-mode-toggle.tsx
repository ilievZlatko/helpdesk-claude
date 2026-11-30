import { RowsIcon, SquaresFourIcon, type Icon } from '@phosphor-icons/react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { ViewMode } from '@/lib/view-mode';

const VIEW_MODES: readonly { mode: ViewMode; label: string; Icon: Icon }[] = [
  { mode: 'table', label: 'Table view', Icon: RowsIcon },
  { mode: 'grid', label: 'Card view', Icon: SquaresFourIcon },
];

type ViewModeToggleProps = {
  value: ViewMode;
  onChange: (mode: ViewMode) => void;
  className?: string;
};

/** Two joined icon buttons that switch between table and card view. */
export function ViewModeToggle({
  value,
  onChange,
  className,
}: ViewModeToggleProps) {
  return (
    <div
      role="group"
      aria-label="View"
      className={cn(
        'inline-flex items-center rounded-md border bg-background/60 p-0.5',
        className,
      )}
    >
      {VIEW_MODES.map(({ mode, label, Icon }) => {
        const selected = mode === value;
        return (
          <Button
            key={mode}
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={label}
            aria-pressed={selected}
            title={label}
            onClick={() => onChange(mode)}
            className={cn(
              'size-7 text-muted-foreground',
              selected &&
                'bg-primary/10 text-primary hover:bg-primary/15 hover:text-primary dark:bg-primary/25 dark:text-blue-200',
            )}
          >
            <Icon aria-hidden weight={selected ? 'fill' : 'regular'} />
          </Button>
        );
      })}
    </div>
  );
}
