import {
  DASHBOARD_PERIODS,
  type DashboardPeriod,
  type DashboardStats,
} from '@helpdesk/shared';
import {
  ClockIcon,
  CheckCircleIcon,
  TrayIcon,
  TicketIcon,
  UserCircleDashedIcon,
  WarningCircleIcon,
} from '@phosphor-icons/react';
import { SegmentedControl } from '@/components/segmented-control';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { formatRelativeTime } from '@/modules/tickets/relative-time';
import {
  AgentWorkloadChart,
  AgentWorkloadTable,
} from './components/agent-workload-chart';
import {
  CategoryBreakdown,
  CategoryTable,
} from './components/category-breakdown';
import { ChartCard } from './components/chart-card';
import { Delta } from './components/delta';
import { NeedsAttention } from './components/needs-attention';
import { PriorityChart, PriorityTable } from './components/priority-chart';
import { Sparkline } from './components/sparkline';
import { StatTile } from './components/stat-tile';
import { VolumeChart, VolumeTable } from './components/volume-chart';
import { useDashboardStats } from './dashboard-api';
import { formatCount, formatDuration, percentChange } from './dashboard-format';
import { useDashboardPeriod } from './dashboard-period';

const periodOptions = DASHBOARD_PERIODS.map((days) => ({
  value: String(days) as `${DashboardPeriod}`,
  label: `${days} days`,
}));

/**
 * The home page dashboard: a period switch (7/30/90 days, in the URL), five
 * headline numbers, and charts of volume, backlog, categories and workload,
 * plus the tickets that need attention. Every chart has a table view, and
 * tiles and bars open the matching tickets. While another period loads the
 * current figures stay, dimmed.
 */
export function Dashboard() {
  const [days, setDays] = useDashboardPeriod();
  const stats = useDashboardStats(days);

  return (
    <div className="flex flex-col gap-6">
      <SegmentedControl
        label="Period"
        options={periodOptions}
        value={String(days) as `${DashboardPeriod}`}
        onChange={(value) => setDays(Number(value) as DashboardPeriod)}
        className="self-start"
      />
      {stats.isPending ? (
        <DashboardSkeleton />
      ) : stats.isError ? (
        <Alert variant="destructive">
          <WarningCircleIcon aria-hidden />
          <AlertTitle>Could not load the dashboard.</AlertTitle>
          <AlertDescription className="flex flex-wrap items-center gap-3">
            Check your connection and try again.
            <Button
              variant="outline"
              size="sm"
              onClick={() => void stats.refetch()}
              disabled={stats.isFetching}
            >
              Try again
            </Button>
          </AlertDescription>
        </Alert>
      ) : (
        <DashboardContent
          stats={stats.data}
          days={days}
          stale={stats.isPlaceholderData}
        />
      )}
    </div>
  );
}

type ContentProps = {
  stats: DashboardStats;
  days: DashboardPeriod;
  stale: boolean;
};

function DashboardContent({ stats, days, stale }: ContentProps) {
  const versus = `previous ${days} days`;
  const { open, newTickets, unassigned, firstResponse, resolution } = stats;
  return (
    <>
      <section
        aria-label="Key figures"
        className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5"
      >
        <StatTile
          label="Open tickets"
          value={formatCount(open.total)}
          icon={TrayIcon}
          to="/tickets?status=open"
          stale={stale}
          footer={
            <span className="text-muted-foreground">
              {open.urgent} urgent · {open.high} high priority
            </span>
          }
        />
        <StatTile
          label="New tickets"
          value={formatCount(newTickets.count)}
          icon={TicketIcon}
          to={`/tickets?createdWithin=${days}`}
          stale={stale}
          footer={
            <Delta
              // Below 10 a percentage overstates the change; show the count.
              percent={percentChange(
                newTickets.count,
                newTickets.previousCount,
                10,
              )}
              upIs="neutral"
              versus={versus}
              fallback={`${formatCount(newTickets.previousCount)} in the ${versus}`}
            />
          }
          trend={<Sparkline values={stats.volume.map((day) => day.created)} />}
        />
        <StatTile
          label="Unassigned"
          value={formatCount(unassigned.count)}
          icon={UserCircleDashedIcon}
          to="/tickets?status=open&assignee=unassigned"
          stale={stale}
          footer={
            <span className="text-muted-foreground">
              {unassigned.oldestCreatedAt
                ? `Oldest arrived ${formatRelativeTime(unassigned.oldestCreatedAt)}`
                : 'The queue is empty'}
            </span>
          }
        />
        <StatTile
          label="First response"
          value={formatDuration(firstResponse.minutes)}
          icon={ClockIcon}
          stale={stale}
          footer={
            <Delta
              percent={percentChange(
                firstResponse.minutes,
                firstResponse.previousMinutes,
              )}
              upIs="bad"
              versus={versus}
            />
          }
        />
        <StatTile
          label="Time to resolve"
          value={formatDuration(resolution.minutes)}
          icon={CheckCircleIcon}
          stale={stale}
          footer={
            <Delta
              percent={percentChange(
                resolution.minutes,
                resolution.previousMinutes,
              )}
              upIs="bad"
              versus={versus}
            />
          }
        />
      </section>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <ChartCard
          className="xl:col-span-2"
          title="Ticket volume"
          description={`New and resolved tickets per ${days > 30 ? 'week' : 'day'}, last ${days} days`}
          stale={stale}
          chart={<VolumeChart volume={stats.volume} />}
          table={<VolumeTable volume={stats.volume} />}
        />
        <ChartCard
          title="Needs attention"
          description="Urgent and high priority, no reply yet"
          stale={stale}
          chart={<NeedsAttention tickets={stats.needsAttention} />}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
        <ChartCard
          title="Open by priority"
          description="The backlog right now"
          stale={stale}
          chart={<PriorityChart backlog={stats.backlogByPriority} />}
          table={<PriorityTable backlog={stats.backlogByPriority} />}
        />
        <ChartCard
          title="New tickets by category"
          description={`Last ${days} days`}
          stale={stale}
          chart={
            <CategoryBreakdown categories={stats.categories} days={days} />
          }
          table={<CategoryTable categories={stats.categories} />}
        />
        <ChartCard
          className="lg:col-span-2 xl:col-span-1"
          title="Team workload"
          description={`Open now, and resolved in the last ${days} days`}
          stale={stale}
          chart={<AgentWorkloadChart agents={stats.agents} />}
          table={<AgentWorkloadTable agents={stats.agents} />}
        />
      </div>
    </>
  );
}

/** The dashboard's shape while it loads. */
function DashboardSkeleton() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading the dashboard">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="h-32 rounded-2xl" />
        ))}
      </div>
      <div className="mt-6 grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Skeleton className="h-80 rounded-2xl xl:col-span-2" />
        <Skeleton className="h-80 rounded-2xl" />
      </div>
    </div>
  );
}
