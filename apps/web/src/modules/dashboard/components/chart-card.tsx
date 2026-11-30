import { useState, type ReactNode } from 'react';
import { ChartBarIcon, TableIcon } from '@phosphor-icons/react';
import {
  SegmentedControl,
  type SegmentedOption,
} from '@/components/segmented-control';
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { cn } from '@/lib/utils';

type Mode = 'chart' | 'table';

const MODES: readonly SegmentedOption<Mode>[] = [
  { value: 'chart', label: 'Show chart', icon: ChartBarIcon },
  { value: 'table', label: 'Show table', icon: TableIcon },
];

type ChartCardProps = {
  title: string;
  description?: string;
  /** The visual. */
  chart: ReactNode;
  /** The same data as a table: the accessible twin of the chart. */
  table?: ReactNode;
  /** Dims the content while newer data loads. */
  stale?: boolean;
  className?: string;
};

/**
 * A dashboard card holding one chart, with a Chart/Table switch when a table
 * twin is given, so every value can be read without hovering.
 */
export function ChartCard({
  title,
  description,
  chart,
  table,
  stale,
  className,
}: ChartCardProps) {
  const [mode, setMode] = useState<Mode>('chart');
  return (
    <Card className={cn('gap-4', className)}>
      <CardHeader>
        <CardTitle>
          <h2 className="text-[0.9375rem] font-semibold">{title}</h2>
        </CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
        {table && (
          <CardAction>
            <SegmentedControl
              label={`${title}: display`}
              options={MODES}
              value={mode}
              onChange={setMode}
              iconOnly
              className="p-0.5 [&>button]:h-7 [&>button]:w-8"
            />
          </CardAction>
        )}
      </CardHeader>
      <CardContent
        aria-busy={stale || undefined}
        className={cn('transition-opacity', stale && 'opacity-60')}
      >
        {mode === 'table' && table ? table : chart}
      </CardContent>
    </Card>
  );
}
