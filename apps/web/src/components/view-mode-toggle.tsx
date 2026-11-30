import { RowsIcon, SquaresFourIcon, type Icon } from '@phosphor-icons/react';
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

/**
 * An Apple-style segmented control that switches between table and card
 * view: a Liquid Glass capsule with the selected segment raised inside it.
 */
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
        'glass inline-flex items-center gap-0.5 rounded-full p-1',
        className,
      )}
    >
      {VIEW_MODES.map(({ mode, label, Icon }) => {
        const selected = mode === value;
        return (
          <button
            key={mode}
            type="button"
            aria-label={label}
            aria-pressed={selected}
            title={label}
            onClick={() => onChange(mode)}
            className={cn(
              'flex h-8 w-10 items-center justify-center rounded-full text-muted-foreground transition-[color,background-color,box-shadow] duration-200 outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/45',
              selected &&
                'bg-segment text-foreground shadow-[inset_0_1px_0_rgb(255_255_255/0.6),0_1px_3px_rgb(0_0_0/0.14),0_0_0_0.5px_rgb(0_0_0/0.05)] dark:shadow-[inset_0_1px_0_rgb(255_255_255/0.15),0_1px_3px_rgb(0_0_0/0.4)]',
            )}
          >
            <Icon
              aria-hidden
              className="size-4"
              weight={selected ? 'fill' : 'regular'}
            />
          </button>
        );
      })}
    </div>
  );
}
