import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter, useLocation } from 'react-router';
import {
  defaultTicketListQuery,
  filtersToQuery,
  paginationToQuery,
  sortingToQuery,
  ticketTableState,
  hasTicketFilters,
  parseTicketListParams,
  ticketListSearchParams,
  useTicketListParams,
} from '../ticket-list-params';

const parse = (search: string) =>
  parseTicketListParams(new URLSearchParams(search));

describe('parseTicketListParams', () => {
  it('defaults to page 1 of 10, newest first', () => {
    expect(parse('')).toEqual({
      page: 1,
      pageSize: 10,
      sort: 'createdAt',
      order: 'desc',
    });
  });

  it('reads filters, sorting and paging', () => {
    expect(
      parse(
        'page=2&pageSize=50&sort=priority&order=asc&status=open&priority=urgent&category=unclassified&assignee=me&search=refund',
      ),
    ).toEqual({
      page: 2,
      pageSize: 50,
      sort: 'priority',
      order: 'asc',
      status: 'open',
      priority: 'urgent',
      category: 'unclassified',
      assignee: 'me',
      search: 'refund',
    });
  });

  it('ignores invalid values but keeps the valid ones', () => {
    expect(parse('status=pending&page=-1&priority=high')).toEqual({
      ...defaultTicketListQuery,
      priority: 'high',
    });
  });

  it('ignores page sizes the menu does not offer', () => {
    expect(parse('pageSize=37').pageSize).toBe(10);
  });
});

describe('ticketListSearchParams', () => {
  it('leaves out the defaults', () => {
    expect(ticketListSearchParams(defaultTicketListQuery).toString()).toBe('');
    expect(
      ticketListSearchParams({
        ...defaultTicketListQuery,
        page: 3,
        status: 'open',
      }).toString(),
    ).toBe('page=3&status=open');
  });
});

describe('hasTicketFilters', () => {
  it('counts filters, not sorting or paging', () => {
    expect(
      hasTicketFilters({
        ...defaultTicketListQuery,
        page: 2,
        sort: 'priority',
      }),
    ).toBe(false);
    expect(hasTicketFilters({ ...defaultTicketListQuery, search: 'x' })).toBe(
      true,
    );
  });
});

describe('table state', () => {
  it('maps the query to sorting, column filters and paging', () => {
    expect(
      ticketTableState({
        ...defaultTicketListQuery,
        page: 3,
        sort: 'priority',
        order: 'asc',
        status: 'open',
        createdWithin: 7,
        search: 'refund',
      }),
    ).toEqual({
      sorting: [{ id: 'priority', desc: false }],
      columnFilters: [
        { id: 'subject', value: 'refund' },
        { id: 'status', value: 'open' },
        { id: 'createdAt', value: 7 },
      ],
      pagination: { pageIndex: 2, pageSize: 10 },
    });
  });

  it('maps sorting back to the query', () => {
    expect(sortingToQuery([{ id: 'assignee', desc: true }])).toEqual({
      sort: 'assignee',
      order: 'desc',
    });
    expect(sortingToQuery([])).toEqual({});
    expect(sortingToQuery([{ id: 'requesterEmail', desc: true }])).toEqual({});
  });

  it('maps column filters back to the query, clearing the rest', () => {
    expect(
      filtersToQuery([
        { id: 'subject', value: 'refund' },
        { id: 'createdAt', value: 30 },
      ]),
    ).toEqual({
      search: 'refund',
      status: undefined,
      priority: undefined,
      category: undefined,
      assignee: undefined,
      createdWithin: 30,
    });
  });

  it('maps paging back to the query', () => {
    expect(paginationToQuery({ pageIndex: 1, pageSize: 50 })).toEqual({
      page: 2,
      pageSize: 50,
    });
  });
});

describe('useTicketListParams', () => {
  function renderParams(url: string) {
    const wrapper = ({ children }: { children: ReactNode }) => (
      <MemoryRouter initialEntries={[url]}>{children}</MemoryRouter>
    );
    return renderHook(
      () => ({ ...useTicketListParams(), location: useLocation() }),
      { wrapper },
    );
  }

  it('changes the page without touching anything else', () => {
    const { result } = renderParams('/tickets?status=open');
    act(() => result.current.update({ page: 2 }));
    expect(result.current.location.search).toBe('?page=2&status=open');
  });

  it('goes back to page 1 when a filter or the sort changes', () => {
    const { result } = renderParams('/tickets?page=3');
    act(() => result.current.update({ priority: 'high' }));
    expect(result.current.query).toMatchObject({ page: 1, priority: 'high' });
    expect(result.current.location.search).toBe('?priority=high');
  });

  it('clears the filters but keeps the sort', () => {
    const { result } = renderParams(
      '/tickets?sort=priority&status=open&search=refund&page=2',
    );
    act(() => result.current.clearFilters());
    expect(result.current.location.search).toBe('?sort=priority');
  });
});
