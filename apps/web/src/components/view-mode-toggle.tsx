import { RowsIcon, SquaresFourIcon } from '@phosphor-icons/react';
import {
  SegmentedControl,
  type SegmentedOption,
} from '@/components/segmented-control';
import type { ViewMode } from '@/lib/view-mode';

const VIEW_MODES: readonly SegmentedOption<ViewMode>[] = [
  { value: 'table', label: 'Table view', icon: RowsIcon },
  { value: 'grid', label: 'Card view', icon: SquaresFourIcon },
];

type ViewModeToggleProps = {
  value: ViewMode;
  onChange: (mode: ViewMode) => void;
  className?: string;
};

/** Switches a list between table and card view (an icon segmented control). */
export function ViewModeToggle({
  value,
  onChange,
  className,
}: ViewModeToggleProps) {
  return (
    <SegmentedControl
      label="View"
      options={VIEW_MODES}
      value={value}
      onChange={onChange}
      iconOnly
      className={className}
    />
  );
}
