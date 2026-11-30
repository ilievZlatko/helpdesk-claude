import type { DashboardStats, TicketPriority } from '@helpdesk/shared';
import { Bar, BarChart, Cell, LabelList, XAxis, YAxis } from 'recharts';
import { useNavigate } from 'react-router';
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@/components/ui/chart';
import { useReducedMotion } from '@/lib/use-reduced-motion';
import { ticketPriorityLabels } from '@/modules/tickets/ticket-labels';
import { DataTable } from './data-table';

/** Priority is ordered, so it gets the ordinal ramp: low light, urgent dark. */
const shade: Record<TicketPriority, string> = {
  low: 'var(--chart-ord-1)',
  normal: 'var(--chart-ord-2)',
  high: 'var(--chart-ord-3)',
  urgent: 'var(--chart-ord-4)',
};

const config = { count: { label: 'Open tickets' } } satisfies ChartConfig;

type Backlog = DashboardStats['backlogByPriority'];

/**
 * Open tickets by priority, most urgent on top: thin horizontal bars with
 * the value at the tip. A bar opens the matching tickets.
 */
export function PriorityChart({ backlog }: { backlog: Backlog }) {
  const navigate = useNavigate();
  const reducedMotion = useReducedMotion();
  const data = [...backlog].reverse().map((row) => ({
    ...row,
    label: ticketPriorityLabels[row.priority],
  }));
  return (
    <ChartContainer config={config} className="aspect-auto h-48 w-full">
      <BarChart
        data={data}
        layout="vertical"
        margin={{ top: 0, right: 32, left: 0, bottom: 0 }}
        accessibilityLayer
      >
        <XAxis type="number" hide allowDecimals={false} />
        <YAxis
          type="category"
          dataKey="label"
          tickLine={false}
          axisLine={false}
          width={64}
        />
        <ChartTooltip
          cursor={false}
          content={<ChartTooltipContent hideIndicator />}
        />
        <Bar
          dataKey="count"
          barSize={20}
          radius={[0, 4, 4, 0]}
          isAnimationActive={!reducedMotion}
          className="cursor-pointer"
          onClick={(entry: { payload?: { priority: TicketPriority } }) => {
            if (entry.payload) {
              void navigate(
                `/tickets?status=open&priority=${entry.payload.priority}`,
              );
            }
          }}
        >
          {data.map((row) => (
            <Cell key={row.priority} fill={shade[row.priority]} />
          ))}
          <LabelList
            dataKey="count"
            position="right"
            offset={8}
            className="fill-foreground"
            fontSize={12}
          />
        </Bar>
      </BarChart>
    </ChartContainer>
  );
}

export function PriorityTable({ backlog }: { backlog: Backlog }) {
  return (
    <DataTable
      caption="Open tickets by priority"
      columns={['Priority', 'Open tickets']}
      rows={[...backlog]
        .reverse()
        .map((row) => [ticketPriorityLabels[row.priority], row.count])}
    />
  );
}
