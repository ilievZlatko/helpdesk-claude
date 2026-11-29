import { useState } from 'react';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { UserRole, UserStatus, type UserListItem } from '@helpdesk/shared';
import { apiErrorResponse, apiResponse, mockApiPatch } from '@/test/api-mocks';
import { renderWithQuery } from '@/test/render-with-query';
import { EditUserDialog } from '../edit-user-dialog';
import { usersQueryKey } from '../users-api';

const ada: UserListItem = {
  id: 'u_ada',
  name: 'Ada Lovelace',
  email: 'ada@example.com',
  role: UserRole.Agent,
  status: UserStatus.Active,
  image: null,
  createdAt: '2026-11-28T12:00:00.000Z',
};

/** Opens and closes the dialog the way the user list does. */
function Harness({ user }: { user: UserListItem }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Edit
      </button>
      <EditUserDialog user={user} open={open} onOpenChange={setOpen} />
    </>
  );
}

async function openDialog(target = ada) {
  const user = userEvent.setup();
  const rendered = renderWithQuery(<Harness user={target} />);
  await user.click(screen.getByRole('button', { name: 'Edit' }));
  await screen.findByRole('dialog', { name: 'Edit user' });
  return { user, ...rendered };
}

const submit = (user: ReturnType<typeof userEvent.setup>) =>
  user.click(screen.getByRole('button', { name: 'Save changes' }));

describe('EditUserDialog', () => {
  it("opens with the user's name and email and an empty password", async () => {
    await openDialog();

    expect(screen.getByLabelText('Name')).toHaveValue('Ada Lovelace');
    expect(screen.getByLabelText('Email')).toHaveValue('ada@example.com');
    expect(screen.getByLabelText('Password')).toHaveValue('');
    expect(screen.getByLabelText('Password')).toHaveAccessibleDescription(
      'Leave blank to keep the current password.',
    );
  });

  it('saves the changes without a password when it is left blank', async () => {
    const patch = mockApiPatch().mockResolvedValue(
      apiResponse({ user: { ...ada, name: 'Ada King' } }),
    );
    const { user, queryClient } = await openDialog();
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries');

    await user.clear(screen.getByLabelText('Name'));
    await user.type(screen.getByLabelText('Name'), '  Ada King ');
    await submit(user);

    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    expect(patch).toHaveBeenCalledOnce();
    const [url, body] = patch.mock.calls[0]!;
    expect(url).toBe('/api/users/u_ada');
    expect(body).toEqual({ name: 'Ada King', email: 'ada@example.com' });
    // Not sent at all, so the API keeps the current password.
    expect(JSON.parse(JSON.stringify(body))).not.toHaveProperty('password');
    expect(invalidate).toHaveBeenCalledWith({ queryKey: usersQueryKey });
  });

  it('sends a new password when one is typed', async () => {
    const patch = mockApiPatch().mockResolvedValue(apiResponse({ user: ada }));
    const { user } = await openDialog();

    await user.type(screen.getByLabelText('Password'), 'a-new-password');
    await submit(user);

    await waitFor(() => expect(patch).toHaveBeenCalledOnce());
    expect(patch.mock.calls[0]![1]).toEqual({
      name: 'Ada Lovelace',
      email: 'ada@example.com',
      password: 'a-new-password',
    });
  });

  it('shows validation errors and does not submit an invalid form', async () => {
    const patch = mockApiPatch();
    const { user } = await openDialog();

    await user.clear(screen.getByLabelText('Name'));
    await user.type(screen.getByLabelText('Name'), 'Al');
    await user.clear(screen.getByLabelText('Email'));
    await user.type(screen.getByLabelText('Email'), 'nope');
    await user.type(screen.getByLabelText('Password'), '1234567');
    await submit(user);

    expect(
      await screen.findByText('Name must be at least 3 characters'),
    ).toBeInTheDocument();
    expect(screen.getByText('Enter a valid email address')).toBeInTheDocument();
    expect(
      screen.getByText('Password must be at least 8 characters'),
    ).toBeInTheDocument();
    expect(patch).not.toHaveBeenCalled();
  });

  it('shows a taken email on the email field and stays open', async () => {
    mockApiPatch().mockRejectedValue(apiErrorResponse(409));
    const { user } = await openDialog();

    await submit(user);

    expect(
      await screen.findByText('A user with this email already exists.'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it.each([
    [404, 'This user no longer exists.'],
    [500, 'Could not save the changes. Please try again.'],
  ])('shows an error for a %i', async (status, message) => {
    mockApiPatch().mockRejectedValue(apiErrorResponse(status));
    const { user } = await openDialog();

    await submit(user);

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it("discards changes when cancelled and reopens with the user's data", async () => {
    const patch = mockApiPatch();
    const { user } = await openDialog();
    await user.clear(screen.getByLabelText('Name'));
    await user.type(screen.getByLabelText('Name'), 'Someone Else');
    await user.type(screen.getByLabelText('Password'), 'typed-password');

    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    expect(patch).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Edit' }));
    expect(await screen.findByLabelText('Name')).toHaveValue('Ada Lovelace');
    expect(screen.getByLabelText('Password')).toHaveValue('');
  });
});
