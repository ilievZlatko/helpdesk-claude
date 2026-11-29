import { useEffect, type RefObject } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  updateUserSchema,
  type UpdateUserFormValues,
  type UpdateUserInput,
  type UserListItem,
} from '@helpdesk/shared';
import { WarningCircleIcon } from '@phosphor-icons/react';
import { useForm } from 'react-hook-form';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { FieldGroup } from '@/components/ui/field';
import { HttpError } from '@/lib/api';
import { UserFormFields } from './components/user-form-fields';
import { useUpdateUser } from './users-api';

/** The form's starting values: the user's data and an empty password. */
function formValues(user: UserListItem): UpdateUserFormValues {
  return { name: user.name, email: user.email, password: '' };
}

type EditUserDialogProps = {
  /** The user being edited. */
  user: UserListItem;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /**
   * Focused when the dialog closes, typically the button that opened it.
   * Radix only returns focus to a `DialogTrigger`, and this dialog has none.
   */
  returnFocusTo?: RefObject<HTMLElement | null>;
};

/**
 * The edit dialog for one user: the user form filled with their name and
 * email, validated with the shared `updateUserSchema`. The password starts
 * empty and is only changed when the admin types a new one. On success the
 * user list refetches and the dialog closes.
 */
export function EditUserDialog({
  user,
  open,
  onOpenChange,
  returnFocusTo,
}: EditUserDialogProps) {
  const updateUser = useUpdateUser();
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<UpdateUserFormValues, unknown, UpdateUserInput>({
    resolver: zodResolver(updateUserSchema),
    defaultValues: formValues(user),
  });
  const { reset: resetMutation } = updateUser;

  // Each time it opens, start from the user's current data (it may have
  // changed since the last edit) and forget earlier errors.
  useEffect(() => {
    if (open) {
      reset(formValues(user));
      resetMutation();
    }
  }, [open, user, reset, resetMutation]);

  async function onSubmit(input: UpdateUserInput) {
    try {
      await updateUser.mutateAsync({ id: user.id, input });
    } catch (error) {
      if (error instanceof HttpError && error.status === 409) {
        setError('email', {
          message: 'A user with this email already exists.',
        });
      } else if (error instanceof HttpError && error.status === 404) {
        setError('root', { message: 'This user no longer exists.' });
      } else {
        setError('root', {
          message: 'Could not save the changes. Please try again.',
        });
      }
      return;
    }
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="sm:max-w-md"
        onCloseAutoFocus={(event) => {
          const target = returnFocusTo?.current;
          // Skip it if the row is gone (e.g. filtered out after the edit).
          if (target?.isConnected) {
            event.preventDefault();
            target.focus();
          }
        }}
      >
        <form noValidate onSubmit={(e) => void handleSubmit(onSubmit)(e)}>
          <DialogHeader className="mb-6">
            <DialogTitle>Edit user</DialogTitle>
            <DialogDescription>
              Change {user.name}&rsquo;s details or set a new password.
            </DialogDescription>
          </DialogHeader>
          <FieldGroup>
            {errors.root && (
              <Alert variant="destructive">
                <WarningCircleIcon aria-hidden />
                <AlertDescription>{errors.root.message}</AlertDescription>
              </Alert>
            )}
            <UserFormFields
              idPrefix="edit-user"
              registered={{
                name: register('name'),
                email: register('email'),
                password: register('password'),
              }}
              errors={errors}
              passwordDescription="Leave blank to keep the current password."
            />
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="outline">
                  Cancel
                </Button>
              </DialogClose>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? 'Saving…' : 'Save changes'}
              </Button>
            </DialogFooter>
          </FieldGroup>
        </form>
      </DialogContent>
    </Dialog>
  );
}
