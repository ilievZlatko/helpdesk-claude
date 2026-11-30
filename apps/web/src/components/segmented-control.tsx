import type { Icon } from '@phosphor-icons/react';
import { cn } from '@/lib/utils';

export type SegmentedOption<T extends string> = {
  value: T;
  label: string;
  /** With `iconOnly`, the label becomes the segment's accessible name. */
  icon?: Icon;
};

type SegmentedControlProps<T extends string> = {
  /** Names the group for assistive tech, e.g. "View" or "Period". */
  label: string;
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Show only each option's icon (its label stays as the name and title). */
  iconOnly?: boolean;
  className?: string;
};

/**
 * An Apple-style segmented control: a Liquid Glass capsule of mutually
 * exclusive choices, the selected one raised. Each segment is a toggle
 * button (`aria-pressed`).
 */
export function SegmentedControl<T extends string>({
  label,
  options,
  value,
  onChange,
  iconOnly = false,
  className,
}: SegmentedControlProps<T>) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        'glass inline-flex items-center gap-0.5 rounded-full p-1',
        className,
      )}
    >
      {options.map(({ value: option, label: optionLabel, icon: Icon }) => {
        const selected = option === value;
        return (
          <button
            key={option}
            type="button"
            aria-label={iconOnly ? optionLabel : undefined}
            aria-pressed={selected}
            title={iconOnly ? optionLabel : undefined}
            onClick={() => onChange(option)}
            className={cn(
              'flex h-8 items-center justify-center gap-1.5 rounded-full text-sm text-muted-foreground transition-[color,background-color,box-shadow] duration-200 outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/45',
              iconOnly ? 'w-10' : 'px-3.5',
              selected &&
                'bg-segment font-medium text-foreground shadow-[inset_0_1px_0_rgb(255_255_255/0.6),0_1px_3px_rgb(0_0_0/0.14),0_0_0_0.5px_rgb(0_0_0/0.05)] dark:shadow-[inset_0_1px_0_rgb(255_255_255/0.15),0_1px_3px_rgb(0_0_0/0.4)]',
            )}
          >
            {Icon && (
              <Icon
                aria-hidden
                className="size-4"
                weight={selected ? 'fill' : 'regular'}
              />
            )}
            {!iconOnly && optionLabel}
          </button>
        );
      })}
    </div>
  );
}
