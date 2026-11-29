import { useMemo } from 'react';
import { UserRole, UserStatus, type UserListItem } from '@helpdesk/shared';
import { useTable } from '@tanstack/react-table';
import {
  ColumnFilter,
  OptionsFilterInput,
  TextFilterInput,
} from '@/components/column-filter';
import { DataTablePagination } from '@/components/data-table-pagination';
import { SortableColumnHeader } from '@/components/sortable-column-header';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { roleLabel } from '@/modules/auth/user-display';
import { ariaSort, columnHeaderLabelClass } from '@/lib/table';
import { cn } from '@/lib/utils';
import { statusLabels } from './user-labels';
import {
  ADDED_WITHIN_OPTIONS,
  features,
  initialState,
  userColumnClasses,
  userColumnLabels,
  userColumns,
  type UserColumnId,
  type UserDataColumnId,
  type UserRowAction,
} from './users-table-columns';

type UsersTableProps = {
  users: UserListItem[];
  currentUserId?: string;
  /**
   * With both, each row gets an edit (pencil) and, except for admins, a
   * delete (trash) button, which call these with the row's user and the
   * button itself.
   */
  onEdit?: UserRowAction;
  onDelete?: UserRowAction;
};

/**
 * The user list as a table. Each column header sorts its column and has a
 * filter (name or email, role, status, when the user was created) behind a
 * funnel button; the footer pages through the results with a choice of rows
 * per page. All of it runs on the loaded list.
 */
export function UsersTable({
  users,
  currentUserId,
  onEdit,
  onDelete,
}: UsersTableProps) {
  const columns = useMemo(
    () =>
      userColumns(
        currentUserId,
        onEdit && onDelete ? { onEdit, onDelete } : undefined,
      ),
    [currentUserId, onEdit, onDelete],
  );
  const table = useTable({
    features,
    columns,
    data: users,
    getRowId: (user) => user.id,
    initialState,
    // Always sorted by one column: clicking toggles asc/desc.
    enableSortingRemoval: false,
    enableMultiSort: false,
  });

  const { pagination, columnFilters } = table.state;
  const rows = table.getRowModel().rows;
  const leafColumns = table.getAllLeafColumns();

  return (
    <div>
      <Table className="table-fixed">
        <TableHeader>
          {table.getHeaderGroups().map((group) => (
            <TableRow key={group.id}>
              {group.headers.map((header) => {
                const id = header.column.id as UserColumnId;
                if (id === 'actions') {
                  return (
                    <TableHead
                      key={header.id}
                      className={userColumnClasses.actions.head}
                    >
                      <span className={columnHeaderLabelClass}>
                        {userColumnLabels.actions}
                      </span>
                    </TableHead>
                  );
                }
                const sorted = header.column.getIsSorted();
                return (
                  <TableHead
                    key={header.id}
                    className={userColumnClasses[id].head}
                    aria-sort={ariaSort(sorted)}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <SortableColumnHeader
                        label={userColumnLabels[id]}
                        sorted={sorted}
                        onToggle={() => header.column.toggleSorting()}
                      />
                      <UserColumnFilter
                        id={id}
                        value={
                          columnFilters.find((filter) => filter.id === id)
                            ?.value
                        }
                        onChange={(value) =>
                          header.column.setFilterValue(value)
                        }
                      />
                    </div>
                  </TableHead>
                );
              })}
            </TableRow>
          ))}
        </TableHeader>
        <TableBody>
          {rows.length === 0 ? (
            <TableRow className="hover:bg-transparent">
              <TableCell
                colSpan={leafColumns.length}
                className="py-10 text-center text-muted-foreground"
              >
                No users match these filters.{' '}
                <Button
                  variant="link"
                  className="h-auto p-0"
                  onClick={() => table.resetColumnFilters()}
                >
                  Clear filters
                </Button>
              </TableCell>
            </TableRow>
          ) : (
            rows.map((row) => (
              <TableRow key={row.id}>
                {row.getAllCells().map((cell) => (
                  <TableCell
                    key={cell.id}
                    className={cn(
                      userColumnClasses[cell.column.id as UserColumnId].cell,
                    )}
                  >
                    <table.FlexRender cell={cell} />
                  </TableCell>
                ))}
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
      <DataTablePagination
        pageIndex={pagination.pageIndex}
        pageSize={pagination.pageSize}
        pageCount={Math.max(table.getPageCount(), 1)}
        rowCount={table.getFilteredRowModel().rows.length}
        itemLabel="users"
        onPageIndexChange={(index) => table.setPageIndex(index)}
        onPageSizeChange={(size) =>
          table.setPagination({ pageIndex: 0, pageSize: size })
        }
      />
    </div>
  );
}

const roleOptions = Object.values(UserRole).map((role) => ({
  value: role,
  label: roleLabel(role) ?? role,
}));
const statusOptions = Object.values(UserStatus).map((status) => ({
  value: status,
  label: statusLabels[status],
}));
const addedOptions = ADDED_WITHIN_OPTIONS.map(({ days, label }) => ({
  value: String(days),
  label,
}));

type UserColumnFilterProps = {
  id: UserDataColumnId;
  /** The column's applied filter value (see users-table-columns.tsx). */
  value: unknown;
  onChange: (value: unknown) => void;
};

/** The filter behind a column header's funnel button. */
function UserColumnFilter({ id, value, onChange }: UserColumnFilterProps) {
  const label = userColumnLabels[id];
  switch (id) {
    case 'name':
      return (
        <ColumnFilter
          label={label}
          value={value as string | undefined}
          onChange={onChange}
          width="wide"
        >
          {(draft, setDraft) => (
            <TextFilterInput
              label="Name or email"
              placeholder="Name or email"
              value={draft}
              onChange={setDraft}
            />
          )}
        </ColumnFilter>
      );
    case 'role':
    case 'status':
      return (
        <ColumnFilter
          label={label}
          value={value as string | undefined}
          onChange={onChange}
        >
          {(draft, setDraft) => (
            <OptionsFilterInput
              label={label}
              options={id === 'role' ? roleOptions : statusOptions}
              value={draft}
              onChange={setDraft}
            />
          )}
        </ColumnFilter>
      );
    case 'createdAt':
      // The filter value is a number of days; the radio values are strings.
      return (
        <ColumnFilter
          label={label}
          value={value === undefined ? undefined : String(value)}
          onChange={(days) => onChange(days === undefined ? undefined : +days)}
        >
          {(draft, setDraft) => (
            <OptionsFilterInput
              label={label}
              options={addedOptions}
              value={draft}
              onChange={setDraft}
            />
          )}
        </ColumnFilter>
      );
  }
}
