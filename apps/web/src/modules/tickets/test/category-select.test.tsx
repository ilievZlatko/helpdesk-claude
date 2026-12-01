import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { apiNetworkError, apiResponse, mockApiPatch } from '@/test/api-mocks';
import { renderWithQuery } from '@/test/render-with-query';
import { CategorySelect } from '../components/category-select';
import { detailFixture as ticket } from './ticket-fixtures';

const categorySelect = () => screen.getByRole('combobox', { name: 'Category' });

describe('CategorySelect', () => {
  it('shows an unclassified ticket and offers every category', async () => {
    renderWithQuery(<CategorySelect ticket={ticket} />);
    expect(categorySelect()).toHaveTextContent('Unclassified');

    await userEvent.click(categorySelect());
    await screen.findAllByRole('option');
    expect(
      screen.getAllByRole('option').map((option) => option.textContent),
    ).toEqual(['General question', 'Technical question', 'Refund request']);
  });

  it('classifies the ticket, showing the choice while it saves', async () => {
    const patch = mockApiPatch().mockReturnValue(new Promise(() => {}));
    renderWithQuery(<CategorySelect ticket={ticket} />);

    await userEvent.click(categorySelect());
    await userEvent.click(
      await screen.findByRole('option', { name: 'Refund request' }),
    );

    expect(patch).toHaveBeenCalledWith('/api/tickets/t_1', {
      category: 'refund_request',
    });
    expect(categorySelect()).toHaveTextContent('Refund request');
  });

  it('shows the current category', () => {
    renderWithQuery(
      <CategorySelect ticket={{ ...ticket, category: 'technical_question' }} />,
    );
    expect(categorySelect()).toHaveTextContent('Technical question');
  });

  it('explains a failure', async () => {
    mockApiPatch()
      .mockRejectedValueOnce(apiNetworkError())
      .mockResolvedValue(apiResponse(ticket));
    renderWithQuery(<CategorySelect ticket={ticket} />);

    await userEvent.click(categorySelect());
    await userEvent.click(
      await screen.findByRole('option', { name: 'General question' }),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not save the change. Try again.',
    );
    expect(categorySelect()).toHaveTextContent('Unclassified');
  });
});
