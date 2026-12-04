import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { TicketSummary } from '@helpdesk/shared';
import {
  apiErrorResponse,
  apiNetworkError,
  apiResponse,
  mockApiPost,
} from '@/test/api-mocks';
import { renderWithQuery } from '@/test/render-with-query';
import { TicketSummaryPanel } from '../components/ticket-summary';

const summary: TicketSummary = {
  summary: 'Ahmed is locked out because SMS codes do not arrive.',
  keyPoints: ['Exam on Friday', 'Changed phones, same number'],
  nextStep: 'Reset his 2FA and tell him to log in.',
  generatedAt: new Date().toISOString(),
};

const summarizeButton = () => screen.getByRole('button', { name: 'Summarize' });

describe('TicketSummaryPanel', () => {
  it('summarizes the ticket on request', async () => {
    const post = mockApiPost().mockResolvedValue(apiResponse(summary));
    renderWithQuery(<TicketSummaryPanel ticketId="t_1" />);

    await userEvent.click(summarizeButton());

    const panel = await screen.findByRole('region', { name: 'Summary' });
    expect(post).toHaveBeenCalledWith('/api/tickets/t_1/summary', {});
    expect(panel).toHaveTextContent(summary.summary);
    expect(
      screen.getAllByRole('listitem').map((item) => item.textContent),
    ).toEqual(summary.keyPoints);
    expect(panel).toHaveTextContent(
      'Next step: Reset his 2FA and tell him to log in.',
    );
    expect(panel).toHaveTextContent('Written by AI');
  });

  it('leaves out empty key points and next step', async () => {
    mockApiPost().mockResolvedValue(
      apiResponse({ ...summary, keyPoints: [], nextStep: null }),
    );
    renderWithQuery(<TicketSummaryPanel ticketId="t_1" />);

    await userEvent.click(summarizeButton());

    const panel = await screen.findByRole('region', { name: 'Summary' });
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
    expect(panel).not.toHaveTextContent('Next step');
  });

  it('shows placeholders while the first summary loads', async () => {
    mockApiPost().mockReturnValue(new Promise(() => {}));
    renderWithQuery(<TicketSummaryPanel ticketId="t_1" />);

    await userEvent.click(summarizeButton());

    expect(screen.getByRole('region', { name: 'Summary' })).toHaveAttribute(
      'aria-busy',
      'true',
    );
    expect(screen.getByRole('button', { name: 'Summarizing…' })).toBeDisabled();
  });

  it('makes a new summary on Regenerate, keeping the old one meanwhile', async () => {
    let resolve: (value: unknown) => void = () => {};
    const post = mockApiPost()
      .mockResolvedValueOnce(apiResponse(summary))
      .mockReturnValueOnce(new Promise((r) => (resolve = r)));
    renderWithQuery(<TicketSummaryPanel ticketId="t_1" />);

    await userEvent.click(summarizeButton());
    await userEvent.click(
      await screen.findByRole('button', { name: 'Regenerate' }),
    );

    expect(post).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('button', { name: 'Summarizing…' })).toBeDisabled();
    expect(screen.getByRole('region', { name: 'Summary' })).toHaveTextContent(
      summary.summary,
    );

    resolve(apiResponse({ ...summary, summary: 'A newer summary.' }));
    await waitFor(() =>
      expect(screen.getByRole('region', { name: 'Summary' })).toHaveTextContent(
        'A newer summary.',
      ),
    );
  });

  it.each([
    [apiErrorResponse(503), 'Summaries are not set up on this server.'],
    [apiErrorResponse(404), 'This ticket no longer exists.'],
    [apiErrorResponse(502), 'Could not summarize this ticket. Try again.'],
    [apiNetworkError(), 'Could not summarize this ticket. Try again.'],
  ])('explains a failure (%s)', async (error, message) => {
    mockApiPost().mockRejectedValue(error);
    renderWithQuery(<TicketSummaryPanel ticketId="t_1" />);

    await userEvent.click(summarizeButton());

    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(summarizeButton()).toBeEnabled();
  });

  it('keeps the last summary when regenerating fails', async () => {
    mockApiPost()
      .mockResolvedValueOnce(apiResponse(summary))
      .mockRejectedValueOnce(apiErrorResponse(502));
    renderWithQuery(<TicketSummaryPanel ticketId="t_1" />);

    await userEvent.click(summarizeButton());
    await userEvent.click(
      await screen.findByRole('button', { name: 'Regenerate' }),
    );

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not summarize this ticket.',
    );
    expect(screen.getByRole('region', { name: 'Summary' })).toHaveTextContent(
      summary.summary,
    );
  });
});
