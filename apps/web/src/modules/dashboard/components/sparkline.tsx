import { Area, AreaChart } from 'recharts';
import { ChartContainer, type ChartConfig } from '@/components/ui/chart';

const config = {
  value: { label: 'Value', color: 'var(--chart-1)' },
} satisfies ChartConfig;

/** A tiny trend line under a stat tile (decorative; the tile states the number). */
export function Sparkline({ values }: { values: number[] }) {
  return (
    <ChartContainer
      config={config}
      className="aspect-auto h-8 w-full"
      aria-hidden
    >
      <AreaChart
        data={values.map((value, i) => ({ i, value }))}
        margin={{ top: 2, right: 0, bottom: 0, left: 0 }}
      >
        <Area
          dataKey="value"
          type="monotone"
          stroke="var(--color-value)"
          strokeWidth={1.5}
          fill="var(--color-value)"
          fillOpacity={0.1}
          isAnimationActive={false}
        />
      </AreaChart>
    </ChartContainer>
  );
}
