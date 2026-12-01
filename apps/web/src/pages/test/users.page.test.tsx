import { screen, within } from '@testing-library/react';
import { UserRole, UserStatus, type UserListItem } from '@helpdesk/shared';
import { apiErrorResponse, apiResponse, mockApiGet } from '@/test/api-mocks';
import { renderWithQuery } from '@/test/render-with-query';
import { UsersPage } from '../users.page';

// Stand-in for better-auth's client: a test sets `auth.session` to choose who
// is signed in (or `null` while the session hasn't loaded).
const auth = vi.hoisted(() => ({
  session: null as { user: { id: string } } | null,
}));

vi.mock('@/modules/auth/auth-client', () => ({
  authClient: {
    useSession: () => ({ data: auth.session, isPending: false }),
  },
}));

const admin: UserListItem = {
  id: 'u_admin',
  name: 'Helpdesk Admin',
  email: 'admin@example.com',
  role: UserRole.Admin,
  status: UserStatus.Active,
  image: null,
  createdAt: '2026-11-02T12:00:00.000Z',
};
const maya: UserListItem = {
  id: 'u_maya',
  name: 'Maya Thompson',
  email: 'maya.thompson@example.com',
  role: UserRole.Agent,
  status: UserStatus.Active,
  image: null,
  createdAt: '2026-11-10T12:00:00.000Z',
};

function renderPage() {
  renderWithQuery(<UsersPage />);
}

/** The row in the users table that holds `name`. */
async function rowFor(name: string) {
  const table = await screen.findByRole('table');
  return within(table).getByText(name).closest('tr')!;
}

beforeEach(() => {
  auth.session = { user: { id: 'u_admin' } };
});

describe('UsersPage', () => {
  it('shows the page title and what the list is for', () => {
    mockApiGet().mockResolvedValue(apiResponse({ users: [] }));
    renderPage();

    expect(
      screen.getByRole('heading', { level: 1, name: 'Users' }),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Everyone who can sign in to the helpdesk.'),
    ).toBeInTheDocument();
    expect(screen.getByText('All users')).toBeInTheDocument();
    expect(
      screen.getByText('Admins manage users; agents work on tickets.'),
    ).toBeInTheDocument();
  });

  it('shows a skeleton under the title while users load, then the table', async () => {
    mockApiGet().mockResolvedValue(apiResponse({ users: [admin, maya] }));
    renderPage();

    expect(screen.getByRole('heading', { name: 'Users' })).toBeInTheDocument();
    expect(
      screen.getByRole('status', { name: 'Loading users' }),
    ).toBeInTheDocument();

    expect(await rowFor('Maya Thompson')).toBeInTheDocument();
    expect(
      screen.queryByRole('status', { name: 'Loading users' }),
    ).not.toBeInTheDocument();
  });

  it('lists the users from the API', async () => {
    const get = mockApiGet().mockResolvedValue(
      apiResponse({ users: [admin, maya] }),
    );
    renderPage();

    const table = await screen.findByRole('table');
    expect(get).toHaveBeenCalledWith('/api/users');
    // Header row plus one row per user.
    expect(within(table).getAllByRole('row')).toHaveLength(3);
    expect(within(table).getByText('admin@example.com')).toBeInTheDocument();
    expect(
      within(table).getByText('maya.thompson@example.com'),
    ).toBeInTheDocument();
  });

  it('marks the signed-in user as "you"', async () => {
    auth.session = { user: { id: 'u_maya' } };
    mockApiGet().mockResolvedValue(apiResponse({ users: [admin, maya] }));
    renderPage();

    expect(
      within(await rowFor('Maya Thompson')).getByText('(you)'),
    ).toBeInTheDocument();
    expect(
      within(await rowFor('Helpdesk Admin')).queryByText('(you)'),
    ).not.toBeInTheDocument();
  });

  it('marks nobody while the session is not available', async () => {
    auth.session = null;
    mockApiGet().mockResolvedValue(apiResponse({ users: [admin, maya] }));
    renderPage();

    await screen.findByRole('table');
    expect(screen.queryByText('(you)')).not.toBeInTheDocument();
  });

  it('keeps the title when loading fails', async () => {
    mockApiGet().mockRejectedValue(apiErrorResponse(500));
    renderPage();

    expect(
      await screen.findByText('Could not load users.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Users' })).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });
});
