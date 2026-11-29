import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { UserRole, UserStatus, type UserListItem } from '@helpdesk/shared';
import { UsersTable } from '../components/users-table';

const NOW = new Date('2026-11-28T12:00:00.000Z');
const daysAgo = (days: number) =>
  new Date(NOW.getTime() - days * 24 * 60 * 60 * 1000).toISOString();

function makeUser(
  name: string,
  overrides: Partial<UserListItem> = {},
): UserListItem {
  const slug = name.toLowerCase().replace(/\W+/g, '.');
  return {
    id: `u_${slug}`,
    name,
    email: `${slug}@example.com`,
    role: UserRole.Agent,
    status: UserStatus.Active,
    image: null,
    createdAt: daysAgo(1),
    ...overrides,
  };
}

const admin = makeUser('Helpdesk Admin', {
  role: UserRole.Admin,
  createdAt: daysAgo(200),
});
const liam = makeUser('Liam Chen', {
  status: UserStatus.Deactivated,
  createdAt: daysAgo(40),
});
const maya = makeUser('Maya Thompson', {
  email: 'maya@support.example.com',
  createdAt: daysAgo(3),
});
const sofia = makeUser('Sofia Ramirez', { createdAt: daysAgo(10) });

function renderTable(users: UserListItem[]) {
  const user = userEvent.setup();
  render(<UsersTable users={users} />);
  return user;
}

/** The names in the body rows, top to bottom. */
function shownNames(): string[] {
  const rows = screen.getAllByRole('row').slice(1);
  return rows.map(
    (row) =>
      within(row).getAllByRole('cell')[0]!.querySelector('.truncate')!
        .textContent!,
  );
}

function columnHeader(name: string) {
  return screen.getByRole('columnheader', { name: new RegExp(name) });
}

type User = ReturnType<typeof userEvent.setup>;

/** Opens the filter panel of `column` ("User", "Role", …). */
async function openFilter(user: User, column: string) {
  await user.click(screen.getByRole('button', { name: `Filter by ${column}` }));
  await screen.findByRole('dialog', { name: `Filter by ${column}` });
}

/** Filters `column` to `option` and applies it. */
async function pickOption(user: User, column: string, option: string) {
  await openFilter(user, column);
  await user.click(screen.getByRole('radio', { name: option }));
  await user.click(screen.getByRole('button', { name: 'Apply' }));
}

/** Filters the User column by name or email and applies it. */
async function searchFor(user: User, text: string) {
  await openFilter(user, 'User');
  const box = screen.getByRole('searchbox', { name: 'Name or email' });
  await user.clear(box);
  await user.type(box, text);
  await user.click(screen.getByRole('button', { name: 'Apply' }));
}

/** Picks a value in a Select dropdown (e.g. "Rows per page"). */
async function choose(user: User, dropdown: string, option: string) {
  await user.click(screen.getByRole('combobox', { name: dropdown }));
  await user.click(await screen.findByRole('option', { name: option }));
}

/** 25 agents, "User 01" … "User 25". */
const manyUsers = Array.from({ length: 25 }, (_, i) =>
  makeUser(`User ${String(i + 1).padStart(2, '0')}`),
);

describe('UsersTable', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  describe('sorting', () => {
    it('sorts by name, ascending, by default', () => {
      renderTable([sofia, liam, admin, maya]);

      expect(shownNames()).toEqual([
        'Helpdesk Admin',
        'Liam Chen',
        'Maya Thompson',
        'Sofia Ramirez',
      ]);
      expect(columnHeader('User')).toHaveAttribute('aria-sort', 'ascending');
      expect(columnHeader('Role')).toHaveAttribute('aria-sort', 'none');
    });

    it('reverses the order when the sorted column is clicked again', async () => {
      const user = renderTable([sofia, liam, admin, maya]);

      await user.click(screen.getByRole('button', { name: 'User' }));

      expect(shownNames()).toEqual([
        'Sofia Ramirez',
        'Maya Thompson',
        'Liam Chen',
        'Helpdesk Admin',
      ]);
      expect(columnHeader('User')).toHaveAttribute('aria-sort', 'descending');
    });

    it('sorts by role', async () => {
      const user = renderTable([sofia, admin, liam]);

      await user.click(screen.getByRole('button', { name: 'Role' }));

      expect(shownNames()[0]).toBe('Helpdesk Admin');
      expect(columnHeader('Role')).toHaveAttribute('aria-sort', 'ascending');
      expect(columnHeader('User')).toHaveAttribute('aria-sort', 'none');
    });

    it('sorts by status', async () => {
      const user = renderTable([liam, sofia, admin]);

      await user.click(screen.getByRole('button', { name: 'Status' }));
      expect(shownNames().at(-1)).toBe('Liam Chen');

      await user.click(screen.getByRole('button', { name: 'Status' }));
      expect(shownNames()[0]).toBe('Liam Chen');
    });

    it('sorts by creation date, newest first on the first click', async () => {
      const user = renderTable([admin, liam, maya, sofia]);

      await user.click(screen.getByRole('button', { name: 'Created' }));

      expect(shownNames()).toEqual([
        'Maya Thompson',
        'Sofia Ramirez',
        'Liam Chen',
        'Helpdesk Admin',
      ]);
      expect(columnHeader('Created')).toHaveAttribute(
        'aria-sort',
        'descending',
      );
    });
  });

  describe('filtering', () => {
    it('has a filter button in every column header', () => {
      renderTable([admin]);

      for (const column of ['User', 'Role', 'Status', 'Created']) {
        expect(
          within(columnHeader(column)).getByRole('button', {
            name: `Filter by ${column}`,
          }),
        ).toBeInTheDocument();
      }
    });

    it('searches by name, ignoring case', async () => {
      const user = renderTable([admin, liam, maya, sofia]);

      await searchFor(user, 'LIAM');

      expect(shownNames()).toEqual(['Liam Chen']);
    });

    it('searches by email', async () => {
      const user = renderTable([admin, liam, maya, sofia]);

      await searchFor(user, 'support.example');

      expect(shownNames()).toEqual(['Maya Thompson']);
    });

    it('applies the search with Enter', async () => {
      const user = renderTable([admin, liam]);

      await openFilter(user, 'User');
      await user.type(
        screen.getByRole('searchbox', { name: 'Name or email' }),
        'liam{Enter}',
      );

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(shownNames()).toEqual(['Liam Chen']);
    });

    it('filters by role', async () => {
      const user = renderTable([admin, liam, maya]);

      await pickOption(user, 'Role', 'Admin');

      expect(shownNames()).toEqual(['Helpdesk Admin']);
    });

    it('filters by status', async () => {
      const user = renderTable([admin, liam, maya]);

      await pickOption(user, 'Status', 'Deactivated');

      expect(shownNames()).toEqual(['Liam Chen']);
    });

    it('filters by when the user was created', async () => {
      const user = renderTable([admin, liam, maya, sofia]);

      await pickOption(user, 'Created', 'Past 7 days');
      expect(shownNames()).toEqual(['Maya Thompson']);

      await pickOption(user, 'Created', 'Past 90 days');
      expect(shownNames()).toEqual([
        'Liam Chen',
        'Maya Thompson',
        'Sofia Ramirez',
      ]);
    });

    it('does not filter until Apply is clicked', async () => {
      const user = renderTable([admin, liam]);

      await openFilter(user, 'Role');
      await user.click(screen.getByRole('radio', { name: 'Admin' }));

      expect(shownNames()).toEqual(['Helpdesk Admin', 'Liam Chen']);
      await user.click(screen.getByRole('button', { name: 'Apply' }));
      expect(shownNames()).toEqual(['Helpdesk Admin']);
    });

    it('discards an unapplied choice when the panel is dismissed', async () => {
      const user = renderTable([admin, liam]);

      await openFilter(user, 'Role');
      await user.click(screen.getByRole('radio', { name: 'Admin' }));
      await user.keyboard('{Escape}');

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(shownNames()).toEqual(['Helpdesk Admin', 'Liam Chen']);

      // Reopening starts from the applied filter (none).
      await openFilter(user, 'Role');
      expect(screen.getByRole('radio', { name: 'Admin' })).not.toBeChecked();
    });

    it('shows the applied filter when reopened, and marks the column', async () => {
      const user = renderTable([admin, liam]);
      const button = () =>
        screen.getByRole('button', { name: 'Filter by Role' });
      expect(button()).toHaveAttribute('data-active', 'false');

      await pickOption(user, 'Role', 'Agent');

      expect(button()).toHaveAttribute('data-active', 'true');
      await openFilter(user, 'Role');
      expect(screen.getByRole('radio', { name: 'Agent' })).toBeChecked();
    });

    it('removes the filter with Clear', async () => {
      const user = renderTable([admin, liam]);
      await pickOption(user, 'Role', 'Admin');

      await openFilter(user, 'Role');
      await user.click(screen.getByRole('button', { name: 'Clear' }));

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(shownNames()).toEqual(['Helpdesk Admin', 'Liam Chen']);
      expect(
        screen.getByRole('button', { name: 'Filter by Role' }),
      ).toHaveAttribute('data-active', 'false');
    });

    it('combines filters on different columns', async () => {
      const user = renderTable([admin, liam, maya, sofia]);

      await pickOption(user, 'Role', 'Agent');
      await pickOption(user, 'Status', 'Active');
      await searchFor(user, 'a');

      expect(shownNames()).toEqual(['Maya Thompson', 'Sofia Ramirez']);
    });

    it('says so when nothing matches, with a way to clear every filter', async () => {
      const user = renderTable([admin, liam]);
      await pickOption(user, 'Role', 'Admin');
      await searchFor(user, 'nobody');

      expect(
        screen.getByText(/No users match these filters/),
      ).toBeInTheDocument();
      expect(screen.getByText('No users')).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Clear filters' }));
      expect(shownNames()).toHaveLength(2);
    });
  });

  describe('pagination', () => {
    it('shows 10 users per page by default', () => {
      renderTable(manyUsers);

      expect(shownNames()).toHaveLength(10);
      expect(shownNames()[0]).toBe('User 01');
      expect(screen.getByText('Showing 1–10 of 25 users')).toBeInTheDocument();
      expect(screen.getByText('Page 1 of 3')).toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: 'Previous page' }),
      ).toBeDisabled();
      expect(screen.getByRole('button', { name: 'First page' })).toBeDisabled();
    });

    it('moves between pages', async () => {
      const user = renderTable(manyUsers);

      await user.click(screen.getByRole('button', { name: 'Next page' }));
      expect(shownNames()[0]).toBe('User 11');
      expect(screen.getByText('Page 2 of 3')).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Last page' }));
      expect(shownNames()).toEqual([
        'User 21',
        'User 22',
        'User 23',
        'User 24',
        'User 25',
      ]);
      expect(screen.getByText('Showing 21–25 of 25 users')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled();

      await user.click(screen.getByRole('button', { name: 'Previous page' }));
      expect(shownNames()[0]).toBe('User 11');

      await user.click(screen.getByRole('button', { name: 'First page' }));
      expect(shownNames()[0]).toBe('User 01');
    });

    it('lets the user choose how many rows a page shows', async () => {
      const user = renderTable(manyUsers);
      await user.click(screen.getByRole('button', { name: 'Next page' }));

      await choose(user, 'Rows per page', '20');

      // Back to the first page, with 20 rows.
      expect(shownNames()).toHaveLength(20);
      expect(shownNames()[0]).toBe('User 01');
      expect(screen.getByText('Page 1 of 2')).toBeInTheDocument();
      expect(
        screen.getByRole('combobox', { name: 'Rows per page' }),
      ).toHaveTextContent('20');
    });

    it('offers 10, 20, 50 and 100 rows per page', async () => {
      const user = renderTable(manyUsers);

      await user.click(screen.getByRole('combobox', { name: 'Rows per page' }));

      expect(
        screen.getAllByRole('option').map((option) => option.textContent),
      ).toEqual(['10', '20', '50', '100']);
    });

    it('goes back to the first page when a filter changes', async () => {
      const user = renderTable(manyUsers);
      await user.click(screen.getByRole('button', { name: 'Last page' }));

      await searchFor(user, 'User 0');

      expect(screen.getByText('Page 1 of 1')).toBeInTheDocument();
      expect(shownNames()).toHaveLength(9);
    });

    it('pages the sorted order, not the loaded order', async () => {
      const user = renderTable(manyUsers);

      await user.click(screen.getByRole('button', { name: 'User' }));

      expect(shownNames()[0]).toBe('User 25');
    });
  });

  describe('row actions', () => {
    function renderWithActions(users: UserListItem[]) {
      const onEdit = vi.fn();
      const onDelete = vi.fn();
      const user = userEvent.setup();
      render(<UsersTable users={users} onEdit={onEdit} onDelete={onDelete} />);
      return { user, onEdit, onDelete };
    }

    it('has no action buttons or Actions column without the handlers', () => {
      renderTable([maya]);
      expect(
        screen.queryByRole('button', { name: /^(Edit|Delete) / }),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole('columnheader', { name: 'Actions' }),
      ).not.toBeInTheDocument();
    });

    it("calls onEdit with the row's user and its pencil button", async () => {
      const { user, onEdit } = renderWithActions([maya, sofia]);
      const pencil = screen.getByRole('button', { name: 'Edit Sofia Ramirez' });

      await user.click(pencil);

      expect(onEdit).toHaveBeenCalledExactlyOnceWith(sofia, pencil);
    });

    it("calls onDelete with the row's user and its trash button", async () => {
      const { user, onDelete, onEdit } = renderWithActions([maya, sofia]);
      const trash = screen.getByRole('button', {
        name: 'Delete Maya Thompson',
      });

      await user.click(trash);

      expect(onDelete).toHaveBeenCalledExactlyOnceWith(maya, trash);
      expect(onEdit).not.toHaveBeenCalled();
    });

    it('offers no delete button for admins', () => {
      renderWithActions([admin, maya]);
      expect(
        screen.getByRole('button', { name: 'Edit Helpdesk Admin' }),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: 'Delete Helpdesk Admin' }),
      ).not.toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: 'Delete Maya Thompson' }),
      ).toBeInTheDocument();
    });

    it('heads the actions column "Actions", with no sort or filter', () => {
      renderWithActions([maya]);
      const header = screen.getByRole('columnheader', { name: 'Actions' });
      expect(within(header).queryByRole('button')).not.toBeInTheDocument();
    });
  });
});
