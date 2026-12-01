import { HttpError } from '@/lib/api';
import { ticketUpdateErrorMessage } from '../ticket-update-error';

describe('ticketUpdateErrorMessage', () => {
  const http = (status: number) => new HttpError('/api/tickets/t_1', status);

  it.each([
    [http(400), 'This change is not valid.'],
    [http(404), 'This ticket no longer exists.'],
    [
      http(409),
      'Someone else changed this ticket. It now shows the latest version.',
    ],
    [http(500), 'Could not save the change. Try again.'],
    [new Error('offline'), 'Could not save the change. Try again.'],
  ])('%s', (error, message) => {
    expect(ticketUpdateErrorMessage(error)).toBe(message);
  });

  it('uses the caller’s explanation for a 400', () => {
    expect(ticketUpdateErrorMessage(http(400), 'Nope.')).toBe('Nope.');
  });
});
