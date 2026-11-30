import type { DashboardStats } from '@helpdesk/shared';
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts';
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@/components/ui/chart';
import { useReducedMotion } from '@/lib/use-reduced-motion';
import { DataTable } from './data-table';

const config = {
  open: { label: 'Open now', color: 'var(--chart-1)' },
  resolved: { label: 'Resolved', color: 'var(--chart-2)' },
} satisfies ChartConfig;

type Agents = DashboardStats['agents'];

/** Open (assigned now) and resolved (in the period) tickets per person. */
export function AgentWorkloadChart({ agents }: { agents: Agents }) {
  const reducedMotion = useReducedMotion();
  return (
    <ChartContainer
      config={config}
      className="aspect-auto w-full"
      style={{ height: Math.max(agents.length, 1) * 48 + 48 }}
    >
      <BarChart
        data={agents}
        layout="vertical"
        margin={{ top: 0, right: 8, left: 0, bottom: 0 }}
        barGap={2}
        accessibilityLayer
      >
        <CartesianGrid horizontal={false} />
        <XAxis
          type="number"
          allowDecimals={false}
          tickLine={false}
          axisLine={false}
        />
        <YAxis
          type="category"
          dataKey="name"
          tickLine={false}
          axisLine={false}
          width={128}
          tickFormatter={(name: string) =>
            name.length > 16 ? `${name.slice(0, 15)}…` : name
          }
        />
        <ChartTooltip
          cursor={false}
          content={<ChartTooltipContent indicator="line" />}
        />
        {(['open', 'resolved'] as const).map((key) => (
          <Bar
            key={key}
            dataKey={key}
            fill={`var(--color-${key})`}
            barSize={10}
            radius={[0, 4, 4, 0]}
            isAnimationActive={!reducedMotion}
          />
        ))}
        <ChartLegend content={<ChartLegendContent />} />
      </BarChart>
    </ChartContainer>
  );
}

export function AgentWorkloadTable({ agents }: { agents: Agents }) {
  return (
    <DataTable
      caption="Open and resolved tickets per person"
      columns={['Person', 'Open now', 'Resolved']}
      rows={agents.map((agent) => [agent.name, agent.open, agent.resolved])}
    />
  );
}
