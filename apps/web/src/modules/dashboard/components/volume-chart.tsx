import type { DashboardStats } from '@helpdesk/shared';
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from 'recharts';
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@/components/ui/chart';
import { useReducedMotion } from '@/lib/use-reduced-motion';
import { formatDay, formatLongDay, weekly } from '../dashboard-format';
import { DataTable } from './data-table';

const config = {
  created: { label: 'New', color: 'var(--chart-1)' },
  resolved: { label: 'Resolved', color: 'var(--chart-2)' },
} satisfies ChartConfig;

type Volume = DashboardStats['volume'];

/** Past this many days, the chart plots weeks: daily counts get too noisy. */
const WEEKLY_AFTER_DAYS = 31;

/** The points to plot: days, or weeks for long periods. */
function buckets(volume: Volume) {
  const byWeek = volume.length > WEEKLY_AFTER_DAYS;
  return {
    byWeek,
    data: byWeek ? weekly(volume, ['created', 'resolved']) : volume,
  };
}

/**
 * New vs resolved tickets per day (or week, for long periods): two 2px lines
 * over faint washes, one axis, a crosshair tooltip listing both series, and
 * a legend.
 */
export function VolumeChart({ volume }: { volume: Volume }) {
  const reducedMotion = useReducedMotion();
  const { byWeek, data } = buckets(volume);
  return (
    <ChartContainer config={config} className="aspect-auto h-64 w-full">
      <AreaChart
        data={data}
        margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
        accessibilityLayer
      >
        <CartesianGrid vertical={false} />
        <XAxis
          dataKey="date"
          tickLine={false}
          axisLine={false}
          tickMargin={8}
          minTickGap={28}
          tickFormatter={formatDay}
        />
        <YAxis
          allowDecimals={false}
          tickLine={false}
          axisLine={false}
          width={32}
          tickMargin={4}
        />
        <ChartTooltip
          cursor
          content={
            <ChartTooltipContent
              indicator="line"
              labelFormatter={(date) =>
                byWeek
                  ? `Week of ${formatDay(String(date))}`
                  : formatLongDay(String(date))
              }
            />
          }
        />
        {(['created', 'resolved'] as const).map((key) => (
          <Area
            key={key}
            dataKey={key}
            type="monotone"
            stroke={`var(--color-${key})`}
            strokeWidth={2}
            fill={`var(--color-${key})`}
            fillOpacity={0.1}
            activeDot={{ r: 4, strokeWidth: 2, stroke: 'var(--background)' }}
            isAnimationActive={!reducedMotion}
          />
        ))}
        <ChartLegend content={<ChartLegendContent />} />
      </AreaChart>
    </ChartContainer>
  );
}

export function VolumeTable({ volume }: { volume: Volume }) {
  const { byWeek, data } = buckets(volume);
  return (
    <DataTable
      caption={`New and resolved tickets per ${byWeek ? 'week' : 'day'}`}
      columns={[byWeek ? 'Week of' : 'Day', 'New', 'Resolved']}
      rows={[...data]
        .reverse()
        .map((row) => [
          byWeek ? formatDay(row.date) : formatLongDay(row.date),
          row.created,
          row.resolved,
        ])}
    />
  );
}
