import { useId, useState, type ReactNode } from 'react';
import { FunnelIcon } from '@phosphor-icons/react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { cn } from '@/lib/utils';

/**
 * The panel is a popover of Apple's material (translucent and blurred; see
 * `PopoverContent`). Its inputs use the regular filled style.
 */
const panelClass = 'rounded-xl';

type ColumnFilterProps<T> = {
  /** The column's name, e.g. "Role": the button is "Filter by Role". */
  label: string;
  /** The applied filter, or `undefined` when the column isn't filtered. */
  value: T | undefined;
  /** Called with the new filter on Apply, and with `undefined` on Clear. */
  onChange: (value: T | undefined) => void;
  /**
   * `fit` (default) sizes the panel to its content, for short option lists;
   * `wide` gives a text box room.
   */
  width?: 'fit' | 'wide';
  /**
   * `icon` (default): a funnel button for a column header. `button`: an
   * outlined button with the label, and the applied value after it
   * (`activeLabel`), for a toolbar.
   */
  trigger?: 'icon' | 'button';
  /** The applied filter in words, e.g. "Open", for the `button` trigger. */
  activeLabel?: string;
  /** Classes for the trigger button (e.g. to show it only on some screens). */
  triggerClassName?: string;
  /** The filter's input, editing a draft that only counts once applied. */
  children: (
    draft: T | undefined,
    setDraft: (value: T | undefined) => void,
  ) => ReactNode;
};

/**
 * A funnel button for a column header that opens a small panel holding the
 * column's filter. Changes stay a draft until Apply; Clear removes the
 * filter. Both close the panel, and so do Escape and clicking outside
 * (which discard the draft). The funnel is filled while the column is
 * filtered.
 */
export function ColumnFilter<T>({
  label,
  value,
  onChange,
  width = 'fit',
  trigger = 'icon',
  activeLabel,
  triggerClassName,
  children,
}: ColumnFilterProps<T>) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<T | undefined>(value);
  const titleId = useId();
  const active = value !== undefined;

  function onOpenChange(next: boolean) {
    // Start each visit from the applied filter.
    if (next) setDraft(value);
    setOpen(next);
  }

  function apply(next: T | undefined) {
    onChange(next);
    setOpen(false);
  }

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        {trigger === 'button' ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label={`Filter by ${label}`}
            data-active={active}
            className={cn(
              'h-8 gap-1.5 font-normal',
              active &&
                'bg-system-blue/12 text-tint hover:bg-system-blue/18 hover:text-tint',
              triggerClassName,
            )}
          >
            <FunnelIcon aria-hidden weight={active ? 'fill' : 'regular'} />
            {active && activeLabel ? (
              <span className="flex min-w-0 items-center">
                {label}:
                <span className="ml-1 max-w-32 truncate font-medium">
                  {activeLabel}
                </span>
              </span>
            ) : (
              label
            )}
          </Button>
        ) : (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={`Filter by ${label}`}
            data-active={active}
            className={cn(
              'size-7 text-muted-foreground hover:text-foreground',
              active && 'text-tint hover:text-tint',
              triggerClassName,
            )}
          >
            <FunnelIcon aria-hidden weight={active ? 'fill' : 'regular'} />
          </Button>
        )}
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className={cn(
          panelClass,
          'p-3',
          width === 'wide' ? 'w-64' : 'w-auto min-w-40',
        )}
        aria-labelledby={titleId}
      >
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            apply(draft);
          }}
        >
          <h2 id={titleId} className="text-sm font-medium">
            Filter by {label}
          </h2>
          {children(draft, setDraft)}
          {/* Compact panels split the row evenly between the two buttons. */}
          <div
            className={
              width === 'wide'
                ? 'flex justify-end gap-1.5'
                : 'grid grid-cols-2 gap-1.5'
            }
          >
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => apply(undefined)}
            >
              Clear
            </Button>
            <Button type="submit" size="sm">
              Apply
            </Button>
          </div>
        </form>
      </PopoverContent>
    </Popover>
  );
}

type TextFilterInputProps = {
  /** Accessible name, e.g. "Name or email". */
  label: string;
  placeholder?: string;
  value: string | undefined;
  onChange: (value: string | undefined) => void;
};

/** A text box for a `ColumnFilter`; Enter applies. Blank means no filter. */
export function TextFilterInput({
  label,
  placeholder,
  value,
  onChange,
}: TextFilterInputProps) {
  return (
    <Input
      type="search"
      autoFocus
      aria-label={label}
      placeholder={placeholder}
      className="h-8"
      value={value ?? ''}
      onChange={(e) =>
        onChange(e.target.value.trim() ? e.target.value : undefined)
      }
    />
  );
}

type OptionsFilterInputProps = {
  /** Accessible name of the group, e.g. "Role". */
  label: string;
  options: readonly { value: string; label: string }[];
  value: string | undefined;
  onChange: (value: string) => void;
};

/** Radio buttons for a `ColumnFilter` that keeps rows with one value. */
export function OptionsFilterInput({
  label,
  options,
  value,
  onChange,
}: OptionsFilterInputProps) {
  const id = useId();
  return (
    <RadioGroup
      aria-label={label}
      value={value ?? ''}
      onValueChange={onChange}
      // Long lists (e.g. every agent) scroll inside the panel.
      className="max-h-72 gap-2 overflow-y-auto pr-1"
    >
      {options.map((option) => (
        <div key={option.value} className="flex items-center gap-2">
          <RadioGroupItem value={option.value} id={`${id}-${option.value}`} />
          <Label htmlFor={`${id}-${option.value}`} className="font-normal">
            {option.label}
          </Label>
        </div>
      ))}
    </RadioGroup>
  );
}
