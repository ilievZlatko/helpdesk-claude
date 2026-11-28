import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  createUserSchema,
  type CreateUserFormValues,
  type CreateUserInput,
} from '@helpdesk/shared';
import { PlusIcon, WarningCircleIcon } from '@phosphor-icons/react';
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
  DialogTrigger,
} from '@/components/ui/dialog';
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { HttpError } from '@/lib/api';
import { useCreateUser } from './users-api';

const emptyForm: CreateUserFormValues = { name: '', email: '', password: '' };

/**
 * The "New user" button and its dialog: a form (name, email, initial
 * password) validated with the shared `createUserSchema`. On success the user
 * list refetches and the dialog closes.
 */
export function CreateUserDialog() {
  const [open, setOpen] = useState(false);
  const createUser = useCreateUser();
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<CreateUserFormValues, unknown, CreateUserInput>({
    resolver: zodResolver(createUserSchema),
    defaultValues: emptyForm,
  });

  function onOpenChange(next: boolean) {
    // Closing (Cancel, ×, Escape, outside click) discards what was typed.
    if (!next) {
      reset(emptyForm);
      createUser.reset();
    }
    setOpen(next);
  }

  async function onSubmit(values: CreateUserInput) {
    try {
      await createUser.mutateAsync(values);
    } catch (error) {
      if (error instanceof HttpError && error.status === 409) {
        setError('email', {
          message: 'A user with this email already exists.',
        });
      } else {
        setError('root', {
          message: 'Could not create the user. Please try again.',
        });
      }
      return;
    }
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button>
          <PlusIcon aria-hidden />
          New user
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <form noValidate onSubmit={(e) => void handleSubmit(onSubmit)(e)}>
          <DialogHeader className="mb-6">
            <DialogTitle>New user</DialogTitle>
            <DialogDescription>
              Creates an agent who can sign in with this email and password.
            </DialogDescription>
          </DialogHeader>
          <FieldGroup>
            {errors.root && (
              <Alert variant="destructive">
                <WarningCircleIcon aria-hidden />
                <AlertDescription>{errors.root.message}</AlertDescription>
              </Alert>
            )}
            <Field data-invalid={!!errors.name}>
              <FieldLabel htmlFor="new-user-name">Name</FieldLabel>
              <Input
                id="new-user-name"
                autoComplete="off"
                aria-invalid={!!errors.name}
                {...register('name')}
              />
              <FieldError errors={[errors.name]} />
            </Field>
            <Field data-invalid={!!errors.email}>
              <FieldLabel htmlFor="new-user-email">Email</FieldLabel>
              <Input
                id="new-user-email"
                type="email"
                autoComplete="off"
                placeholder="name@company.com"
                aria-invalid={!!errors.email}
                {...register('email')}
              />
              <FieldError errors={[errors.email]} />
            </Field>
            <Field data-invalid={!!errors.password}>
              <FieldLabel htmlFor="new-user-password">Password</FieldLabel>
              <Input
                id="new-user-password"
                type="password"
                autoComplete="new-password"
                aria-invalid={!!errors.password}
                {...register('password')}
              />
              <FieldError errors={[errors.password]} />
            </Field>
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="outline">
                  Cancel
                </Button>
              </DialogClose>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? 'Creating…' : 'Create user'}
              </Button>
            </DialogFooter>
          </FieldGroup>
        </form>
      </DialogContent>
    </Dialog>
  );
}
