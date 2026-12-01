import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { TicketLink } from '../ticket-link';
import { ticketListPath, ticketPath } from '../ticket-paths';

describe('ticketPath', () => {
  it('encodes the id', () => {
    expect(ticketPath('t_1')).toBe('/tickets/t_1');
    expect(ticketPath('a/b')).toBe('/tickets/a%2Fb');
  });
});

describe('ticketListPath', () => {
  it('returns to the list view the ticket was opened from', () => {
    expect(ticketListPath({ listSearch: '?status=open&page=2' })).toBe(
      '/tickets?status=open&page=2',
    );
  });

  it.each([null, undefined, {}, { listSearch: '' }, { listSearch: 'x' }, 5])(
    'falls back to the plain list for %o',
    (state) => {
      expect(ticketListPath(state)).toBe('/tickets');
    },
  );
});

describe('TicketLink', () => {
  function Detail() {
    const location = useLocation();
    return <p>Back: {ticketListPath(location.state)}</p>;
  }

  it("opens the ticket and remembers the list's query", async () => {
    render(
      <MemoryRouter initialEntries={['/tickets?priority=urgent']}>
        <Routes>
          <Route
            path="/tickets"
            element={<TicketLink ticketId="t_1">Charged twice</TicketLink>}
          />
          <Route path="/tickets/:ticketId" element={<Detail />} />
        </Routes>
      </MemoryRouter>,
    );
    await userEvent.click(screen.getByRole('link', { name: 'Charged twice' }));
    expect(
      screen.getByText('Back: /tickets?priority=urgent'),
    ).toBeInTheDocument();
  });
});
