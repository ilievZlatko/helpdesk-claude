// Column definitions for the users table (TanStack Table v9): the features it
// registers, how each column sorts and filters, and its layout classes.
import { UserRole, type UserListItem } from '@helpdesk/shared';
import {
  columnFilteringFeature,
  createColumnHelper,
  createFilteredRowModel,
  createPaginatedRowModel,
  createSortedRowModel,
  filterFn_equalsString,
  rowPaginationFeature,
  rowSortingFeature,
  sortFn_alphanumeric,
  sortFn_basic,
  tableFeatures,
  type FilterFn,
} from '@tanstack/react-table';
import { PencilSimpleIcon, TrashIcon } from '@phosphor-icons/react';
import { Button } from '@/components/ui/button';
import { UserAvatar } from '@/modules/auth/user-avatar';
import { RoleBadge, StatusBadge } from './user-badges';

export const features = tableFeatures({
  columnFilteringFeature,
  rowSortingFeature,
  rowPaginationFeature,
  filteredRowModel: createFilteredRowModel(),
  sortedRowModel: createSortedRowModel(),
  paginatedRowModel: createPaginatedRowModel(),
  filterFns: { equalsString: filterFn_equalsString },
  sortFns: { alphanumeric: sortFn_alphanumeric, basic: sortFn_basic },
});

type UsersFilterFn = FilterFn<typeof features, UserListItem>;

/** Name or email contains the search text (case-insensitive). */
const nameOrEmailFilter: UsersFilterFn = (row, _columnId, search: string) => {
  const query = search.trim().toLowerCase();
  const { name, email } = row.original;
  return (
    name.toLowerCase().includes(query) || email.toLowerCase().includes(query)
  );
};
nameOrEmailFilter.autoRemove = (value) => !String(value ?? '').trim();

const DAY_MS = 24 * 60 * 60 * 1000;

/** "Created" presets: users created within the last N days. */
export const ADDED_WITHIN_OPTIONS = [
  { days: 7, label: 'Past 7 days' },
  { days: 30, label: 'Past 30 days' },
  { days: 90, label: 'Past 90 days' },
  { days: 365, label: 'Past year' },
] as const;

const addedWithinFilter: UsersFilterFn = (row, _columnId, days: number) =>
  Date.parse(row.original.createdAt) >= Date.now() - days * DAY_MS;

const helper = createColumnHelper<typeof features, UserListItem>();

const dateFormat = new Intl.DateTimeFormat('en', { dateStyle: 'medium' });

/**
 * What a row's action buttons call, with the row's user and the button that
 * was clicked (so focus can return to it).
 */
export type UserRowAction = (user: UserListItem, trigger: HTMLElement) => void;

export type UserRowActions = {
  onEdit: UserRowAction;
  onDelete: UserRowAction;
};

/**
 * The columns. `currentUserId` marks the signed-in user's row; with
 * `actions` each row ends with an edit (pencil) and a delete (trash) button.
 * Admins can't be deleted, so their rows have no delete button. The columns
 * are rebuilt only when either argument changes.
 */
export function userColumns(
  currentUserId: string | undefined,
  actions?: UserRowActions,
) {
  const columns = helper.columns([
    helper.accessor('name', {
      header: 'User',
      sortFn: 'alphanumeric',
      filterFn: nameOrEmailFilter,
      cell: ({ row }) => {
        const user = row.original;
        return (
          // On small screens it also shows the role.
          <div className="flex items-center gap-3">
            <UserAvatar user={user} colorful />
            <div className="min-w-0">
              <div className="flex items-center gap-2 font-medium">
                <span className="truncate">{user.name}</span>
                {user.id === currentUserId && (
                  <span className="shrink-0 text-xs font-normal text-muted-foreground">
                    (you)
                  </span>
                )}
              </div>
              <div className="truncate text-muted-foreground">{user.email}</div>
              <div className="mt-1 sm:hidden">
                <RoleBadge role={user.role} />
              </div>
            </div>
          </div>
        );
      },
    }),
    helper.accessor('role', {
      header: 'Role',
      sortFn: 'alphanumeric',
      filterFn: 'equalsString',
      cell: ({ row }) => <RoleBadge role={row.original.role} />,
    }),
    helper.accessor('status', {
      header: 'Status',
      sortFn: 'alphanumeric',
      filterFn: 'equalsString',
      cell: ({ row }) => <StatusBadge status={row.original.status} />,
    }),
    helper.accessor('createdAt', {
      header: 'Created',
      // ISO 8601 strings sort chronologically; newest first on first click.
      sortFn: 'basic',
      sortDescFirst: true,
      filterFn: addedWithinFilter,
      cell: ({ row }) => (
        <time dateTime={row.original.createdAt}>
          {dateFormat.format(new Date(row.original.createdAt))}
        </time>
      ),
    }),
  ]);
  if (!actions) return columns;
  const { onEdit, onDelete } = actions;
  return [
    ...columns,
    helper.display({
      id: 'actions',
      cell: ({ row }) => {
        const user = row.original;
        return (
          <div className="inline-flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`Edit ${user.name}`}
              title="Edit"
              onClick={(event) => onEdit(user, event.currentTarget)}
            >
              <PencilSimpleIcon aria-hidden />
            </Button>
            {user.role === UserRole.Admin ? (
              // Keeps the pencils lined up across rows.
              <span className="size-8" aria-hidden />
            ) : (
              <Button
                variant="ghost"
                size="icon-sm"
                className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                aria-label={`Delete ${user.name}`}
                title="Delete"
                onClick={(event) => onDelete(user, event.currentTarget)}
              >
                <TrashIcon aria-hidden />
              </Button>
            )}
          </div>
        );
      },
    }),
  ];
}

/** The data columns, which sort and filter. */
export type UserDataColumnId = 'name' | 'role' | 'status' | 'createdAt';
/** Every column, including the edit button's. */
export type UserColumnId = UserDataColumnId | 'actions';

/**
 * Widths and breakpoints per column, shared by the table and its skeleton.
 * Fixed layout: Role, Status, Created and Actions get set shares of the width and User
 * takes the rest, truncating long names and emails, so nothing overflows.
 * Phones show User and Status (with the role under the email); tablets add
 * Role; desktops add Created.
 */
export const userColumnClasses: Record<
  UserColumnId,
  { head: string; cell: string }
> = {
  name: { head: '', cell: '' },
  role: {
    head: 'hidden sm:table-cell sm:w-[16%] lg:w-[15%]',
    cell: 'hidden sm:table-cell',
  },
  status: { head: 'w-[7.25rem] sm:w-[26%] lg:w-[18%]', cell: '' },
  createdAt: {
    head: 'hidden lg:table-cell lg:w-[17%]',
    cell: 'hidden text-muted-foreground lg:table-cell',
  },
  actions: { head: 'w-[5.25rem] text-right sm:w-24', cell: 'text-right' },
};

export const userColumnLabels: Record<UserColumnId, string> = {
  name: 'User',
  role: 'Role',
  status: 'Status',
  createdAt: 'Created',
  actions: 'Actions',
};

export const initialState = {
  sorting: [{ id: 'name', desc: false }],
  pagination: { pageIndex: 0, pageSize: 10 },
};
