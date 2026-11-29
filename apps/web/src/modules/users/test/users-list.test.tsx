import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { UserRole, UserStatus, type UserListItem } from '@helpdesk/shared';
import {
  apiErrorResponse,
  apiResponse,
  mockApiDelete,
  mockApiGet,
  mockApiPatch,
} from '@/test/api-mocks';
import { renderWithQuery } from '@/test/render-with-query';
import { UsersList } from '../users-list';

const admin: UserListItem = {
  id: 'u_admin',
  name: 'Helpdesk Admin',
  email: 'admin@example.com',
  role: UserRole.Admin,
  status: UserStatus.Active,
  image: null,
  createdAt: '2026-11-02T12:00:00.000Z',
};
const liam: UserListItem = {
  id: 'u_liam',
  name: 'Liam Chen',
  email: 'liam.chen@example.com',
  role: UserRole.Agent,
  status: UserStatus.Deactivated,
  image: null,
  createdAt: '2026-11-20T12:00:00.000Z',
};

function mockUsers(users: unknown[]) {
  return mockApiGet().mockResolvedValue(apiResponse({ users }));
}

function renderList(currentUserId?: string) {
  renderWithQuery(<UsersList currentUserId={currentUserId} />);
}

/** The table's body rows (the header row is left out). */
async function bodyRows() {
  await screen.findByRole('table');
  return screen.getAllByRole('row').slice(1);
}

function roleCell(row: HTMLElement) {
  return within(row).getAllByRole('cell')[1]!;
}

describe('UsersList', () => {
  it('fetches the users from the API', async () => {
    const get = mockUsers([admin]);
    renderList();

    await screen.findByRole('table');
    expect(get).toHaveBeenCalledWith('/api/users');
  });

  it('shows each user with their email, role, status and creation date', async () => {
    mockUsers([admin, liam]);
    renderList();

    const [adminRow, liamRow] = await bodyRows();
    expect(within(adminRow!).getByText('Helpdesk Admin')).toBeInTheDocument();
    expect(
      within(adminRow!).getByText('admin@example.com'),
    ).toBeInTheDocument();
    // The Role column (index 1); small screens show the role in the User cell instead.
    expect(within(roleCell(adminRow!)).getByText('Admin')).toBeInTheDocument();
    expect(within(adminRow!).getByText('Active')).toBeInTheDocument();
    expect(within(adminRow!).getByText('Nov 2, 2026')).toBeInTheDocument();

    expect(within(liamRow!).getByText('Liam Chen')).toBeInTheDocument();
    expect(within(roleCell(liamRow!)).getByText('Agent')).toBeInTheDocument();
    expect(within(liamRow!).getByText('Deactivated')).toBeInTheDocument();
  });

  it('sorts by name by default, whatever order the API returns', async () => {
    mockUsers([liam, admin]);
    renderList();

    const rows = await bodyRows();
    expect(
      rows.map((row) => within(row).getAllByRole('cell')[0]!.textContent),
    ).toEqual([
      expect.stringContaining('Helpdesk Admin'),
      expect.stringContaining('Liam Chen'),
    ]);
  });

  it('marks the signed-in user', async () => {
    mockUsers([admin, liam]);
    renderList('u_admin');

    const [adminRow, liamRow] = await bodyRows();
    expect(within(adminRow!).getByText('(you)')).toBeInTheDocument();
    expect(within(liamRow!).queryByText('(you)')).not.toBeInTheDocument();
  });

  it('shows a loading state until the users arrive', async () => {
    mockUsers([admin]);
    renderList();

    const loading = screen.getByRole('status', { name: 'Loading users' });
    expect(loading).toHaveAttribute('aria-busy', 'true');
    // The placeholder table is hidden from assistive tech.
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    await screen.findByRole('table');
    expect(screen.queryByLabelText('Loading users')).not.toBeInTheDocument();
  });

  it('shows an error with a retry when loading fails', async () => {
    const get = mockApiGet()
      .mockRejectedValueOnce(apiErrorResponse(500))
      .mockResolvedValue(apiResponse({ users: [admin] }));
    renderList();

    expect(
      await screen.findByText('Could not load users.'),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByText('Helpdesk Admin')).toBeInTheDocument();
    expect(get).toHaveBeenCalledTimes(2);
  });

  it('treats a response that does not match the schema as an error', async () => {
    mockUsers([{ ...admin, role: 'superuser' }]);
    renderList();

    expect(
      await screen.findByText('Could not load users.'),
    ).toBeInTheDocument();
  });

  it('says so when there are no users', async () => {
    mockUsers([]);
    renderList();

    expect(await screen.findByText('No users yet.')).toBeInTheDocument();
  });

  it("opens the edit dialog with the user's data from the row's pencil button", async () => {
    mockUsers([admin, liam]);
    const user = userEvent.setup();
    renderList();

    await user.click(
      await screen.findByRole('button', { name: 'Edit Liam Chen' }),
    );

    expect(
      await screen.findByRole('dialog', { name: 'Edit user' }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Name')).toHaveValue('Liam Chen');
    expect(screen.getByLabelText('Email')).toHaveValue('liam.chen@example.com');
  });

  it('shows the saved changes in the table after editing', async () => {
    const renamed = { ...liam, name: 'Liam Chen-Park' };
    mockApiGet()
      .mockResolvedValueOnce(apiResponse({ users: [admin, liam] }))
      .mockResolvedValue(apiResponse({ users: [admin, renamed] }));
    mockApiPatch().mockResolvedValue(apiResponse({ user: renamed }));
    const user = userEvent.setup();
    renderList();

    await user.click(
      await screen.findByRole('button', { name: 'Edit Liam Chen' }),
    );
    const name = await screen.findByLabelText('Name');
    await user.clear(name);
    await user.type(name, 'Liam Chen-Park');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(
      await screen.findByRole('button', { name: 'Edit Liam Chen-Park' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it("returns focus to the row's pencil button when the dialog closes", async () => {
    mockUsers([admin, liam]);
    const user = userEvent.setup();
    renderList();

    const pencil = await screen.findByRole('button', {
      name: 'Edit Liam Chen',
    });
    await user.click(pencil);
    await screen.findByRole('dialog', { name: 'Edit user' });
    await user.keyboard('{Escape}');

    await waitFor(() => expect(pencil).toHaveFocus());
  });

  it('deletes a user after confirming, and drops them from the table', async () => {
    mockApiGet()
      .mockResolvedValueOnce(apiResponse({ users: [admin, liam] }))
      .mockResolvedValue(apiResponse({ users: [admin] }));
    const del = mockApiDelete().mockResolvedValue(apiResponse(null, 204));
    const user = userEvent.setup();
    renderList();

    await user.click(
      await screen.findByRole('button', { name: 'Delete Liam Chen' }),
    );
    await screen.findByRole('alertdialog', { name: 'Delete Liam Chen?' });
    await user.click(screen.getByRole('button', { name: 'Delete user' }));

    await waitFor(() =>
      expect(screen.queryByText('Liam Chen')).not.toBeInTheDocument(),
    );
    expect(del).toHaveBeenCalledWith('/api/users/u_liam');
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it("returns focus to the row's trash button when the confirmation is cancelled", async () => {
    mockUsers([admin, liam]);
    const user = userEvent.setup();
    renderList();

    const trash = await screen.findByRole('button', {
      name: 'Delete Liam Chen',
    });
    await user.click(trash);
    await screen.findByRole('alertdialog');
    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    await waitFor(() => expect(trash).toHaveFocus());
  });
});
