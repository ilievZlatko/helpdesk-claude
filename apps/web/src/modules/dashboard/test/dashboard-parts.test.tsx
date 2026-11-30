import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ClockIcon } from '@phosphor-icons/react';
import { MemoryRouter } from 'react-router';
import { CategoryBreakdown } from '../components/category-breakdown';
import { ChartCard } from '../components/chart-card';
import { Delta } from '../components/delta';
import { NeedsAttention } from '../components/needs-attention';
import { StatTile } from '../components/stat-tile';

const inRouter = (ui: React.ReactNode) =>
  render(<MemoryRouter>{ui}</MemoryRouter>);

describe('Delta', () => {
  it('colours a fall as good when lower is better', () => {
    render(<Delta percent={-12} upIs="bad" versus="previous 7 days" />);
    const change = screen.getByText('12%');
    expect(change).toHaveClass('text-label-green');
    expect(change.parentElement).toHaveTextContent('12%vs previous 7 days');
  });

  it('colours a rise as bad when lower is better', () => {
    render(<Delta percent={36} upIs="bad" versus="previous 30 days" />);
    expect(screen.getByText('36%')).toHaveClass('text-label-red');
  });

  it('stays neutral for counts, and says when nothing changed', () => {
    const { rerender } = render(
      <Delta percent={47} upIs="neutral" versus="previous 30 days" />,
    );
    expect(screen.getByText('47%')).toHaveClass('text-foreground');
    rerender(<Delta percent={0} upIs="bad" versus="previous 30 days" />);
    expect(screen.getByText(/same as previous 30 days/)).toBeInTheDocument();
  });

  it('falls back to words without a percentage', () => {
    const { rerender } = render(
      <Delta percent={null} upIs="bad" versus="previous 90 days" />,
    );
    expect(
      screen.getByText('No data for previous 90 days'),
    ).toBeInTheDocument();
    rerender(
      <Delta
        percent={null}
        upIs="neutral"
        versus="previous 90 days"
        fallback="1 in the previous 90 days"
      />,
    );
    expect(screen.getByText('1 in the previous 90 days')).toBeInTheDocument();
  });
});

describe('StatTile', () => {
  it('links to the matching tickets', () => {
    inRouter(
      <StatTile
        label="Unassigned"
        value="11"
        icon={ClockIcon}
        to="/tickets?assignee=unassigned"
      />,
    );
    const link = screen.getByRole('link', { name: /Unassigned 11/ });
    expect(link).toHaveAttribute('href', '/tickets?assignee=unassigned');
    expect(link).toHaveTextContent('Show these tickets');
  });

  it('is plain text without a destination', () => {
    inRouter(<StatTile label="First response" value="5 h" icon={ClockIcon} />);
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.getByText('5 h')).toBeInTheDocument();
  });
});

describe('ChartCard', () => {
  it('switches between the chart and its table', async () => {
    const user = userEvent.setup();
    render(
      <ChartCard
        title="Volume"
        chart={<p>the chart</p>}
        table={<p>the table</p>}
      />,
    );
    expect(screen.getByRole('heading', { name: 'Volume' })).toBeInTheDocument();
    expect(screen.getByText('the chart')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Show table' }));
    expect(screen.getByText('the table')).toBeInTheDocument();
    expect(screen.queryByText('the chart')).toBeNull();
  });

  it('has no switch without a table', () => {
    render(<ChartCard title="List" chart={<p>items</p>} />);
    expect(screen.queryByRole('group')).toBeNull();
  });
});

describe('CategoryBreakdown', () => {
  const categories = [
    { category: 'general_question' as const, count: 30 },
    { category: 'technical_question' as const, count: 60 },
    { category: 'refund_request' as const, count: 0 },
    { category: 'unclassified' as const, count: 10 },
  ];

  it('draws a block per category with tickets, linked to them', () => {
    inRouter(<CategoryBreakdown categories={categories} days={30} />);
    const blocks = within(
      screen.getByRole('list', { name: 'Share by category' }),
    ).getAllByRole('listitem');
    expect(blocks).toHaveLength(3);
    expect(blocks[1]).toHaveAccessibleName(
      'Technical question: 60 tickets, 60%',
    );
    expect(blocks[1]).toHaveAttribute(
      'href',
      '/tickets?category=technical_question&createdWithin=30',
    );
    // 10% is too narrow for a label inside.
    expect(blocks[1]).toHaveTextContent('60%');
    expect(blocks[2]).toHaveTextContent('');
  });

  it('says when there were no tickets', () => {
    inRouter(
      <CategoryBreakdown
        categories={categories.map((c) => ({ ...c, count: 0 }))}
        days={7}
      />,
    );
    expect(
      screen.getByText('No new tickets in this period.'),
    ).toBeInTheDocument();
  });
});

describe('NeedsAttention', () => {
  it('lists the waiting tickets with priority and who has them', () => {
    inRouter(
      <NeedsAttention
        tickets={[
          {
            id: 't_1',
            subject: '2FA code not arriving by SMS',
            priority: 'urgent',
            requesterName: 'Ahmed Hassan',
            requesterEmail: 'ahmed@example.net',
            createdAt: new Date(Date.now() - 4 * 3_600_000).toISOString(),
            assignee: null,
          },
        ]}
      />,
    );
    const link = screen.getByRole('link', { name: /2FA code/ });
    expect(link).toHaveTextContent('Urgent');
    expect(link).toHaveTextContent('Ahmed Hassan · Unassigned');
    expect(link).toHaveTextContent('Arrived 4 hours ago');
    expect(link).toHaveAttribute(
      'href',
      '/tickets?status=open&search=2FA%20code%20not%20arriving%20by%20SMS',
    );
  });

  it('says when nothing is waiting', () => {
    inRouter(<NeedsAttention tickets={[]} />);
    expect(
      screen.getByText('Nothing urgent is waiting for a reply.'),
    ).toBeInTheDocument();
  });
});
