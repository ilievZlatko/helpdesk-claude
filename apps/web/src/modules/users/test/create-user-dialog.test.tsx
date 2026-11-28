import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { UserRole, UserStatus, type UserListItem } from '@helpdesk/shared';
import { apiErrorResponse, apiResponse, mockApiPost } from '@/test/api-mocks';
import { renderWithQuery } from '@/test/render-with-query';
import { CreateUserDialog } from '../create-user-dialog';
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

async function openDialog() {
  const user = userEvent.setup();
  const rendered = renderWithQuery(<CreateUserDialog />);
  await user.click(screen.getByRole('button', { name: 'New user' }));
  await screen.findByRole('dialog', { name: 'New user' });
  return { user, ...rendered };
}

async function fillForm(
  user: ReturnType<typeof userEvent.setup>,
  { name = ada.name, email = ada.email, password = 'correct-horse' } = {},
) {
  if (name) await user.type(screen.getByLabelText('Name'), name);
  if (email) await user.type(screen.getByLabelText('Email'), email);
  if (password) await user.type(screen.getByLabelText('Password'), password);
}

const submit = (user: ReturnType<typeof userEvent.setup>) =>
  user.click(screen.getByRole('button', { name: 'Create user' }));

describe('CreateUserDialog', () => {
  it('opens a form with name, email and password', async () => {
    await openDialog();

    expect(screen.getByLabelText('Name')).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toHaveAttribute('type', 'email');
    expect(screen.getByLabelText('Password')).toHaveAttribute(
      'type',
      'password',
    );
  });

  it('shows validation errors and does not submit an invalid form', async () => {
    const post = mockApiPost();
    const { user } = await openDialog();

    await fillForm(user, { name: 'Al', email: 'nope', password: '1234567' });
    await submit(user);

    expect(
      await screen.findByText('Name must be at least 3 characters'),
    ).toBeInTheDocument();
    expect(screen.getByText('Enter a valid email address')).toBeInTheDocument();
    expect(
      screen.getByText('Password must be at least 8 characters'),
    ).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('creates the user, refreshes the list and closes', async () => {
    const post = mockApiPost().mockResolvedValue(
      apiResponse({ user: ada }, 201),
    );
    const { user, queryClient } = await openDialog();
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries');

    await fillForm(user, { name: '  Ada Lovelace ' });
    await submit(user);

    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    expect(post).toHaveBeenCalledWith('/api/users', {
      name: 'Ada Lovelace',
      email: 'ada@example.com',
      password: 'correct-horse',
    });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: usersQueryKey });
  });

  it('shows a taken email on the email field and stays open', async () => {
    mockApiPost().mockRejectedValue(apiErrorResponse(409));
    const { user } = await openDialog();

    await fillForm(user);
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

  it('shows a general error when the request fails', async () => {
    mockApiPost().mockRejectedValue(apiErrorResponse(500));
    const { user } = await openDialog();

    await fillForm(user);
    await submit(user);

    expect(
      await screen.findByText('Could not create the user. Please try again.'),
    ).toBeInTheDocument();
  });

  it('discards what was typed when cancelled', async () => {
    const { user } = await openDialog();
    await fillForm(user);

    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );

    await user.click(screen.getByRole('button', { name: 'New user' }));
    expect(await screen.findByLabelText('Name')).toHaveValue('');
  });
});
