import { useEffect, type RefObject } from 'react';
import type { UserListItem } from '@helpdesk/shared';
import { WarningCircleIcon } from '@phosphor-icons/react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { HttpError } from '@/lib/api';
import { useDeleteUser } from './users-api';

/** A 404: the user is gone already (e.g. deleted by another admin). */
function isAlreadyDeleted(error: unknown): boolean {
  return error instanceof HttpError && error.status === 404;
}

/** What the dialog shows for a failed delete, or null for none. */
function errorMessage(error: unknown): string | null {
  if (isAlreadyDeleted(error)) return null;
  return error instanceof HttpError && error.status === 403
    ? 'Admins cannot be deleted.'
    : 'Could not delete the user. Please try again.';
}

type DeleteUserDialogProps = {
  /** The user to delete. */
  user: UserListItem;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /**
   * Focused when the dialog is cancelled, typically the button that opened
   * it. Radix only returns focus to an `AlertDialogTrigger`, and this dialog
   * has none.
   */
  returnFocusTo?: RefObject<HTMLElement | null>;
};

/**
 * Asks the admin to confirm deleting a user. Deleting is a soft delete: the
 * user is signed out, can no longer sign in and leaves the user list. On
 * success (or when the user turns out to be gone already) the list refetches
 * and the dialog closes; other failures are shown in the dialog.
 */
export function DeleteUserDialog({
  user,
  open,
  onOpenChange,
  returnFocusTo,
}: DeleteUserDialogProps) {
  const deleteUser = useDeleteUser();
  const { reset: resetMutation } = deleteUser;

  // Each time it opens, forget the previous attempt (and its error).
  useEffect(() => {
    if (open) resetMutation();
  }, [open, resetMutation]);

  async function onConfirm() {
    try {
      await deleteUser.mutateAsync(user.id);
    } catch (failure) {
      // Anything but "already deleted" stays open and shows `error` below.
      if (!isAlreadyDeleted(failure)) return;
    }
    onOpenChange(false);
  }

  const pending = deleteUser.isPending;
  const error = deleteUser.isError ? errorMessage(deleteUser.error) : null;

  return (
    <AlertDialog
      open={open}
      // Stay open while the request runs, so its outcome is shown here.
      onOpenChange={(next) => !pending && onOpenChange(next)}
    >
      <AlertDialogContent
        onCloseAutoFocus={(event) => {
          const target = returnFocusTo?.current;
          // After a delete the row (and its button) is gone.
          if (target?.isConnected) {
            event.preventDefault();
            target.focus();
          }
        }}
      >
        <AlertDialogHeader>
          <AlertDialogTitle>Delete {user.name}?</AlertDialogTitle>
          <AlertDialogDescription>
            {user.name} ({user.email}) will be signed out and will no longer be
            able to sign in. They will be removed from the user list.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {error && (
          <Alert variant="destructive">
            <WarningCircleIcon aria-hidden />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
          <Button
            variant="destructive"
            disabled={pending}
            onClick={() => void onConfirm()}
          >
            {pending ? 'Deleting…' : 'Delete user'}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
