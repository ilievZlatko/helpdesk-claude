import { useCallback, useRef, useState } from 'react';
import type { UserListItem } from '@helpdesk/shared';
import { WarningCircleIcon } from '@phosphor-icons/react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { columnHeaderLabelClass } from '@/lib/table';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { UsersTable } from './components/users-table';
import {
  userColumnClasses,
  userColumnLabels,
} from './components/users-table-columns';
import { DeleteUserDialog } from './delete-user-dialog';
import { EditUserDialog } from './edit-user-dialog';
import { useUsers } from './users-api';

const userColumnIds = [
  'name',
  'role',
  'status',
  'createdAt',
  'actions',
] as const;

type UsersListProps = {
  /** The signed-in user's id, to mark their own row. */
  currentUserId?: string;
};

/**
 * The user list: a sortable, filterable, paginated table of every user, with
 * loading, error and empty states. Each row's pencil button opens the edit
 * dialog for that user, and its trash button (agents only) asks to confirm
 * deleting them.
 */
export function UsersList({ currentUserId }: UsersListProps) {
  const users = useUsers();
  // Kept after closing, so the dialog keeps its content while it animates out.
  const [editing, setEditing] = useState<UserListItem | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [deleting, setDeleting] = useState<UserListItem | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  // The row button that opened a dialog, focused again when it closes.
  const trigger = useRef<HTMLElement | null>(null);
  const onEdit = useCallback((user: UserListItem, button: HTMLElement) => {
    trigger.current = button;
    setEditing(user);
    setEditOpen(true);
  }, []);
  const onDelete = useCallback((user: UserListItem, button: HTMLElement) => {
    trigger.current = button;
    setDeleting(user);
    setDeleteOpen(true);
  }, []);

  if (users.isPending) return <UsersTableSkeleton />;

  if (users.isError) {
    return (
      <Alert variant="destructive">
        <WarningCircleIcon aria-hidden />
        <AlertTitle>Could not load users.</AlertTitle>
        <AlertDescription className="flex flex-wrap items-center gap-3">
          Check your connection and try again.
          <Button
            variant="outline"
            size="sm"
            onClick={() => void users.refetch()}
            disabled={users.isFetching}
          >
            Try again
          </Button>
        </AlertDescription>
      </Alert>
    );
  }

  if (users.data.length === 0) {
    return <p className="text-sm text-muted-foreground">No users yet.</p>;
  }

  return (
    <>
      <UsersTable
        users={users.data}
        currentUserId={currentUserId}
        onEdit={onEdit}
        onDelete={onDelete}
      />
      {editing && (
        <EditUserDialog
          user={editing}
          open={editOpen}
          onOpenChange={setEditOpen}
          returnFocusTo={trigger}
        />
      )}
      {deleting && (
        <DeleteUserDialog
          user={deleting}
          open={deleteOpen}
          onOpenChange={setDeleteOpen}
          returnFocusTo={trigger}
        />
      )}
    </>
  );
}

/** The real table's column headings, as plain text (the skeleton's header). */
function UsersTableSkeletonHeader() {
  return (
    <TableHeader>
      <TableRow>
        {userColumnIds.map((id) => (
          <TableHead key={id} className={userColumnClasses[id].head}>
            <span className={columnHeaderLabelClass}>
              {userColumnLabels[id]}
            </span>
          </TableHead>
        ))}
      </TableRow>
    </TableHeader>
  );
}

/** Placeholder widths per row, so the rows don't all look the same. */
const skeletonRows = [
  { name: 'w-32', email: 'w-48' },
  { name: 'w-24', email: 'w-40' },
  { name: 'w-36', email: 'w-52' },
  { name: 'w-28', email: 'w-44' },
  { name: 'w-32', email: 'w-36' },
];

/**
 * The table's shape while users load: the real header and columns with
 * placeholder cells, so nothing shifts when the data arrives. The table itself
 * is hidden from assistive tech; the wrapper announces the loading state.
 */
function UsersTableSkeleton() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading users">
      <Table className="table-fixed" aria-hidden>
        <UsersTableSkeletonHeader />
        <TableBody>
          {skeletonRows.map((row, i) => (
            <TableRow key={i} className="hover:bg-transparent">
              <TableCell>
                <div className="flex items-center gap-3">
                  <Skeleton className="size-8 shrink-0 rounded-full" />
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <Skeleton className={`h-4 max-w-full ${row.name}`} />
                    <Skeleton className={`h-3.5 max-w-full ${row.email}`} />
                    <Skeleton className="mt-1 h-5 w-14 rounded-full sm:hidden" />
                  </div>
                </div>
              </TableCell>
              <TableCell className="hidden sm:table-cell">
                <Skeleton className="h-5 w-14 rounded-full" />
              </TableCell>
              <TableCell>
                <Skeleton className="h-5 w-16 rounded-full" />
              </TableCell>
              <TableCell className="hidden lg:table-cell">
                <Skeleton className="h-4 w-24" />
              </TableCell>
              <TableCell className={userColumnClasses.actions.cell}>
                <Skeleton className="ml-auto h-8 w-[4.25rem] rounded-md" />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
