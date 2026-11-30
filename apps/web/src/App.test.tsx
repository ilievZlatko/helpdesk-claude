import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import App from './App';
import { ThemeProvider } from '@/modules/theme/theme-provider';
import { apiErrorResponse, apiResponse, mockApiGet } from '@/test/api-mocks';
import { renderWithQuery } from '@/test/render-with-query';

type FakeSession = {
  user: { name: string; email: string; role: string; image: string | null };
};

// Stand-in for better-auth's client. `useSession` reads `auth.session`, so a
// test changes who is signed in by setting it; navigation re-renders pick it up.
const auth = vi.hoisted(() => ({
  session: null as FakeSession | null,
  signInEmail: vi.fn(),
  signOut: vi.fn(),
}));

vi.mock('@/modules/auth/auth-client', () => ({
  authClient: {
    useSession: () => ({
      data: auth.session,
      isPending: false,
      refetch: () => Promise.resolve(),
    }),
    signIn: { email: auth.signInEmail },
    signOut: auth.signOut,
  },
}));

const maya: FakeSession = {
  user: {
    name: 'Maya Thompson',
    email: 'maya.thompson@example.com',
    role: 'agent',
    image: null,
  },
};

function renderApp(path = '/') {
  return renderWithQuery(
    <ThemeProvider>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </ThemeProvider>,
  );
}

/** Answers the home page's dashboard request with an empty period. */
function mockDashboard() {
  mockApiGet().mockResolvedValue(
    apiResponse({
      period: {
        days: 30,
        from: '2026-11-01T00:00:00.000Z',
        to: '2026-11-30T12:00:00.000Z',
      },
      open: { total: 0, urgent: 0, high: 0 },
      newTickets: { count: 0, previousCount: 0 },
      unassigned: { count: 0, oldestCreatedAt: null },
      firstResponse: { minutes: null, previousMinutes: null },
      resolution: { minutes: null, previousMinutes: null },
      volume: [],
      backlogByPriority: [],
      categories: [],
      agents: [],
      needsAttention: [],
    }),
  );
}

beforeEach(() => {
  auth.session = null;
  auth.signInEmail.mockReset();
  auth.signOut.mockReset();
});

describe('login', () => {
  it('sends signed-out users to the login page', () => {
    renderApp('/');

    expect(
      screen.getByRole('heading', { level: 1, name: 'Welcome back' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
  });

  it('signs in and shows the home page with the user in the nav bar', async () => {
    mockDashboard();
    auth.signInEmail.mockImplementation(() => {
      auth.session = maya;
      return Promise.resolve({ data: {}, error: null });
    });
    const user = userEvent.setup();
    renderApp('/login');

    await user.type(screen.getByLabelText('Email'), 'maya@example.com');
    await user.type(screen.getByLabelText('Password'), 'secret');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(
      await screen.findByRole('navigation', { name: 'Main' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Open user menu' }),
    ).toHaveTextContent('MT');
    expect(
      screen.getByRole('heading', { level: 1, name: 'Dashboard' }),
    ).toBeInTheDocument();
    expect(auth.signInEmail).toHaveBeenCalledWith({
      email: 'maya@example.com',
      password: 'secret',
    });
  });

  it('sends signed-in users away from the login page', async () => {
    mockDashboard();
    auth.session = maya;
    renderApp('/login');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Dashboard' }),
    ).toBeInTheDocument();
  });
});

describe('sign out', () => {
  it('signs out and returns to the login page', async () => {
    mockDashboard();
    auth.session = maya;
    auth.signOut.mockImplementation(() => {
      auth.session = null;
      return Promise.resolve({ data: { success: true }, error: null });
    });
    const user = userEvent.setup();
    renderApp('/');

    await user.click(screen.getByRole('button', { name: 'Open user menu' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Sign out' }));

    expect(auth.signOut).toHaveBeenCalledOnce();
    expect(await screen.findByLabelText('Email')).toBeInTheDocument();
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
  });
});

describe('home page', () => {
  beforeEach(() => {
    auth.session = maya;
  });

  it('greets the user and shows the dashboard', async () => {
    mockDashboard();
    renderApp('/');

    expect(
      await screen.findByText(
        "Welcome back, Maya. Here's how support is going.",
      ),
    ).toBeInTheDocument();
    expect(
      await screen.findByRole('region', { name: 'Key figures' }),
    ).toBeInTheDocument();
  });

  it('shows an error when the dashboard cannot load', async () => {
    mockApiGet().mockRejectedValue(apiErrorResponse(503));
    renderApp('/');

    expect(
      await screen.findByText('Could not load the dashboard.'),
    ).toBeInTheDocument();
  });
});

describe('account page', () => {
  beforeEach(() => {
    auth.session = maya;
  });

  it('opens from the user menu and shows the profile', async () => {
    mockDashboard();
    const user = userEvent.setup();
    renderApp('/');

    await user.click(screen.getByRole('button', { name: 'Open user menu' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Account' }));

    expect(
      await screen.findByRole('heading', { name: 'Account' }),
    ).toBeInTheDocument();
    expect(screen.getByText('maya.thompson@example.com')).toBeInTheDocument();
    expect(screen.getByText('Agent')).toBeInTheDocument();
  });
});

describe('settings page', () => {
  beforeEach(() => {
    auth.session = maya;
  });

  it('opens from the user menu and shows Appearance', async () => {
    mockDashboard();
    const user = userEvent.setup();
    renderApp('/');

    await user.click(screen.getByRole('button', { name: 'Open user menu' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Settings' }));

    expect(
      await screen.findByRole('heading', { name: 'Settings' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('radiogroup', { name: 'Theme' }),
    ).toBeInTheDocument();
  });

  it('changes the theme from the Appearance section', async () => {
    const user = userEvent.setup();
    renderApp('/settings');

    const dark = screen.getByRole('radio', { name: 'Dark' });
    expect(dark).toHaveAttribute('aria-checked', 'false');

    await user.click(dark);

    expect(dark).toHaveAttribute('aria-checked', 'true');
    expect(document.documentElement).toHaveClass('dark');
  });
});

describe('users page', () => {
  it('shows the page to admins', async () => {
    auth.session = { user: { ...maya.user, role: 'admin' } };
    renderApp('/users');

    expect(
      await screen.findByRole('heading', { name: 'Users' }),
    ).toBeInTheDocument();
  });

  it('sends agents home', async () => {
    mockDashboard();
    auth.session = maya;
    renderApp('/users');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Dashboard' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { name: 'Users' }),
    ).not.toBeInTheDocument();
  });

  it('sends signed-out visitors to the login page', () => {
    renderApp('/users');

    expect(screen.getByLabelText('Email')).toBeInTheDocument();
  });
});
