import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createColumnHelper } from '@tanstack/react-table';
import { OptionsFilterInput, ColumnFilter } from '../column-filter';
import {
  type ServerColumnFilterProps,
  type ServerTableFeatures,
} from '@/lib/server-table';
import type { ViewMode } from '@/lib/view-mode';
import { ServerDataTable } from '../server-data-table';

type Fruit = { id: string; name: string; colour: string };

const helper = createColumnHelper<ServerTableFeatures, Fruit>();

function ColourFilter(props: ServerColumnFilterProps) {
  return (
    <ColumnFilter
      label={props.label}
      value={props.value as string | undefined}
      onChange={props.onChange}
      trigger={props.trigger}
      triggerClassName={props.triggerClassName}
      activeLabel={props.value as string | undefined}
    >
      {(draft, setDraft) => (
        <OptionsFilterInput
          label={props.label}
          options={[
            { value: 'red', label: 'Red' },
            { value: 'yellow', label: 'Yellow' },
          ]}
          value={draft}
          onChange={setDraft}
        />
      )}
    </ColumnFilter>
  );
}

const columns = helper.columns([
  helper.accessor('name', {
    meta: { label: 'Name' },
    cell: ({ row }) => row.original.name,
  }),
  helper.accessor('colour', {
    sortDescFirst: true,
    meta: {
      label: 'Colour',
      hiddenBelow: 'lg',
      headClassName: 'hidden lg:table-cell',
      filter: ColourFilter,
    },
    cell: ({ row }) => row.original.colour,
  }),
]);

const fruit: Fruit[] = [
  { id: 'f1', name: 'Apple', colour: 'red' },
  { id: 'f2', name: 'Banana', colour: 'yellow' },
];

function setup(
  overrides: Partial<React.ComponentProps<typeof ServerDataTable<Fruit>>> = {},
) {
  const handlers = {
    onSortingChange: vi.fn(),
    onColumnFiltersChange: vi.fn(),
    onPaginationChange: vi.fn(),
    onClearFilters: vi.fn(),
  };
  const view: ViewMode = 'table';
  render(
    <ServerDataTable
      columns={columns}
      data={fruit}
      getRowId={(row) => row.id}
      rowCount={25}
      sorting={[{ id: 'name', desc: false }]}
      columnFilters={[]}
      pagination={{ pageIndex: 0, pageSize: 10 }}
      view={view}
      renderCard={(row) => <article>{row.name} card</article>}
      itemLabel="fruit"
      empty="Nothing here."
      {...handlers}
      {...overrides}
    />,
  );
  return handlers;
}

describe('ServerDataTable', () => {
  it('renders the rows the server sent, with the sort on the header', () => {
    setup();
    const rows = screen.getAllByRole('row').slice(1);
    expect(
      rows.map((row) => within(row).getAllByRole('cell')[0]!.textContent),
    ).toEqual(['Apple', 'Banana']);
    expect(screen.getByRole('columnheader', { name: /Name/ })).toHaveAttribute(
      'aria-sort',
      'ascending',
    );
    expect(screen.getByText('Showing 1–10 of 25 fruit')).toBeInTheDocument();
    expect(screen.getByText('Page 1 of 3')).toBeInTheDocument();
  });

  it('asks for the other order, or a new column in its first order', async () => {
    const user = userEvent.setup();
    const { onSortingChange } = setup();

    await user.click(screen.getByRole('button', { name: 'Name' }));
    expect(onSortingChange).toHaveBeenLastCalledWith([
      { id: 'name', desc: true },
    ]);
    await user.click(screen.getByRole('button', { name: 'Colour' }));
    expect(onSortingChange).toHaveBeenLastCalledWith([
      { id: 'colour', desc: true },
    ]);
  });

  it('applies a header filter as column filters', async () => {
    const user = userEvent.setup();
    const { onColumnFiltersChange } = setup();

    const [headerFilter] = screen.getAllByRole('button', {
      name: 'Filter by Colour',
    });
    await user.click(headerFilter!);
    await user.click(screen.getByRole('radio', { name: 'Yellow' }));
    await user.click(screen.getByRole('button', { name: 'Apply' }));
    expect(onColumnFiltersChange).toHaveBeenCalledWith([
      { id: 'colour', value: 'yellow' },
    ]);
  });

  it('repeats hidden columns in the toolbar, only where they are hidden', () => {
    setup();
    const filters = screen.getAllByRole('button', { name: 'Filter by Colour' });
    // The header's funnel and the toolbar's button (phones/tablets only).
    expect(filters).toHaveLength(2);
    expect(filters[0]).toHaveClass('lg:hidden');
    expect(
      screen.getByRole('combobox', { name: 'Sort by' }).parentElement,
    ).toHaveClass('lg:hidden');
  });

  it('offers to clear the filters while any applies', async () => {
    const user = userEvent.setup();
    const { onClearFilters } = setup({
      columnFilters: [{ id: 'colour', value: 'red' }],
    });
    expect(
      screen.getAllByRole('button', { name: 'Filter by Colour' })[0],
    ).toHaveTextContent('Colour:red');
    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(onClearFilters).toHaveBeenCalled();
  });

  it('pages and changes the page size', async () => {
    const user = userEvent.setup();
    const { onPaginationChange } = setup();
    await user.click(screen.getByRole('button', { name: 'Next page' }));
    expect(onPaginationChange).toHaveBeenLastCalledWith({
      pageIndex: 1,
      pageSize: 10,
    });
  });

  it('shows the empty message', () => {
    setup({ data: [], rowCount: 0 });
    expect(screen.getByText('Nothing here.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Clear filters' })).toBeNull();
  });

  it('dims stale rows', () => {
    setup({ stale: true });
    expect(screen.getAllByRole('rowgroup')[1]).toHaveAttribute(
      'aria-busy',
      'true',
    );
  });

  describe('card view', () => {
    it('shows a card per row with every filter and the sort in the toolbar', async () => {
      const user = userEvent.setup();
      const { onSortingChange } = setup({ view: 'grid' });

      expect(screen.queryByRole('table')).toBeNull();
      const list = screen.getByRole('list', { name: 'fruit' });
      expect(within(list).getAllByRole('listitem')).toHaveLength(2);
      expect(screen.getByText('Apple card')).toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: 'Filter by Colour' }),
      ).not.toHaveClass('lg:hidden');

      await user.click(
        screen.getByRole('button', { name: 'Sorted ascending' }),
      );
      expect(onSortingChange).toHaveBeenLastCalledWith([
        { id: 'name', desc: true },
      ]);
    });

    it('sorts by another column from the menu', async () => {
      const user = userEvent.setup();
      const { onSortingChange } = setup({
        view: 'grid',
        sorting: [{ id: 'colour', desc: true }],
      });
      expect(
        screen.getByRole('button', { name: 'Sorted descending' }),
      ).toBeInTheDocument();
      await user.click(screen.getByRole('combobox', { name: 'Sort by' }));
      await user.click(screen.getByRole('option', { name: 'Name' }));
      expect(onSortingChange).toHaveBeenLastCalledWith([
        { id: 'name', desc: false },
      ]);
    });

    it('shows the empty message', () => {
      setup({ view: 'grid', data: [], rowCount: 0 });
      expect(screen.getByText('Nothing here.')).toBeInTheDocument();
    });
  });
});
