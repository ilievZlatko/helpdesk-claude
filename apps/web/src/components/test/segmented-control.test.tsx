import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RowsIcon } from '@phosphor-icons/react';
import { SegmentedControl } from '../segmented-control';

describe('SegmentedControl', () => {
  it('shows text segments and reports the choice', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <SegmentedControl
        label="Period"
        options={[
          { value: '7', label: '7 days' },
          { value: '30', label: '30 days' },
        ]}
        value="30"
        onChange={onChange}
      />,
    );
    const group = screen.getByRole('group', { name: 'Period' });
    expect(group).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '30 days' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await user.click(screen.getByRole('button', { name: '7 days' }));
    expect(onChange).toHaveBeenCalledWith('7');
  });

  it('names icon-only segments by their label', () => {
    render(
      <SegmentedControl
        label="View"
        options={[{ value: 'table', label: 'Table view', icon: RowsIcon }]}
        value="table"
        onChange={() => {}}
        iconOnly
      />,
    );
    const button = screen.getByRole('button', { name: 'Table view' });
    expect(button).toHaveAttribute('title', 'Table view');
    expect(button).not.toHaveTextContent('Table view');
  });
});
