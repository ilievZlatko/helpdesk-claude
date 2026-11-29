import { useState } from 'react';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { UserRole, UserStatus, type UserListItem } from '@helpdesk/shared';
import { apiErrorResponse, apiResponse, mockApiDelete } from '@/test/api-mocks';
import { renderWithQuery } from '@/test/render-with-query';
import { DeleteUserDialog } from '../delete-user-dialog';
import { usersQueryKey } from '../users-api';

const liam: UserListItem = {
  id: 'u_liam',
  name: 'Liam Chen',
  email: 'liam.chen@example.com',
  role: UserRole.Agent,
  status: UserStatus.Active,
  image: null,
  createdAt: '2026-11-20T12:00:00.000Z',
};

/** Opens and closes the dialog the way the user list does. */
function Harness() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Open
      </button>
      <DeleteUserDialog user={liam} open={open} onOpenChange={setOpen} />
    </>
  );
}

async function openDialog() {
  const user = userEvent.setup();
  const rendered = renderWithQuery(<Harness />);
  await user.click(screen.getByRole('button', { name: 'Open' }));
  await screen.findByRole('alertdialog', { name: 'Delete Liam Chen?' });
  return { user, ...rendered };
}

const confirm = (user: ReturnType<typeof userEvent.setup>) =>
  user.click(screen.getByRole('button', { name: 'Delete user' }));

const dialogClosed = () =>
  waitFor(() =>
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument(),
  );

describe('DeleteUserDialog', () => {
  it('names the user and explains what deleting does', async () => {
    await openDialog();

    expect(screen.getByRole('alertdialog')).toHaveAccessibleDescription(
      'Liam Chen (liam.chen@example.com) will be signed out and will no longer be able to sign in. They will be removed from the user list.',
    );
  });

  it('does nothing when cancelled', async () => {
    const del = mockApiDelete();
    const { user } = await openDialog();

    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    await dialogClosed();
    expect(del).not.toHaveBeenCalled();
  });

  it('deletes the user, refreshes the list and closes', async () => {
    const del = mockApiDelete().mockResolvedValue(apiResponse(null, 204));
    const { user, queryClient } = await openDialog();
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries');

    await confirm(user);

    await dialogClosed();
    expect(del).toHaveBeenCalledExactlyOnceWith('/api/users/u_liam');
    expect(invalidate).toHaveBeenCalledWith({ queryKey: usersQueryKey });
  });

  it('stays open and cannot be dismissed while deleting', async () => {
    let finish!: () => void;
    mockApiDelete().mockReturnValue(
      new Promise((resolve) => {
        finish = () => resolve(apiResponse(null, 204));
      }),
    );
    const { user } = await openDialog();

    await confirm(user);
    const deleting = await screen.findByRole('button', { name: 'Deleting…' });
    expect(deleting).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
    await user.keyboard('{Escape}');
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();

    finish();
    await dialogClosed();
  });

  it('closes when the user was already deleted (404)', async () => {
    mockApiDelete().mockRejectedValue(apiErrorResponse(404));
    const { user, queryClient } = await openDialog();
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries');

    await confirm(user);

    await dialogClosed();
    expect(invalidate).toHaveBeenCalledWith({ queryKey: usersQueryKey });
  });

  it.each([
    [403, 'Admins cannot be deleted.'],
    [500, 'Could not delete the user. Please try again.'],
  ])('shows an error for a %i and stays open', async (status, message) => {
    mockApiDelete().mockRejectedValue(apiErrorResponse(status));
    const { user } = await openDialog();

    await confirm(user);

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
  });

  it('clears an earlier error when reopened', async () => {
    mockApiDelete().mockRejectedValue(apiErrorResponse(500));
    const { user } = await openDialog();
    await confirm(user);
    await screen.findByText('Could not delete the user. Please try again.');

    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    await dialogClosed();
    await user.click(screen.getByRole('button', { name: 'Open' }));

    await screen.findByRole('alertdialog');
    expect(
      screen.queryByText('Could not delete the user. Please try again.'),
    ).not.toBeInTheDocument();
  });
});
