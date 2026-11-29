import type {
  FieldError as FormFieldError,
  UseFormRegisterReturn,
} from 'react-hook-form';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from '@/components/ui/field';
import { Input } from '@/components/ui/input';

type UserFormField = 'name' | 'email' | 'password';

type UserFormFieldsProps = {
  /** Prefix for the inputs' ids, unique per form (e.g. `new-user`). */
  idPrefix: string;
  /** `register('name')` etc. from the form's `useForm`. */
  registered: Record<UserFormField, UseFormRegisterReturn>;
  errors: Partial<Record<UserFormField, FormFieldError>>;
  /** Help text under the password field (e.g. "leave blank to keep it"). */
  passwordDescription?: string;
};

/**
 * The name, email and password inputs of the create and edit user forms.
 * Each form owns its `useForm` (with its own schema); this only lays out the
 * fields and their errors.
 */
export function UserFormFields({
  idPrefix,
  registered,
  errors,
  passwordDescription,
}: UserFormFieldsProps) {
  const id = (field: UserFormField) => `${idPrefix}-${field}`;
  const passwordDescriptionId = `${idPrefix}-password-description`;
  return (
    <>
      <Field data-invalid={!!errors.name}>
        <FieldLabel htmlFor={id('name')}>Name</FieldLabel>
        <Input
          id={id('name')}
          autoComplete="off"
          aria-invalid={!!errors.name}
          {...registered.name}
        />
        <FieldError errors={[errors.name]} />
      </Field>
      <Field data-invalid={!!errors.email}>
        <FieldLabel htmlFor={id('email')}>Email</FieldLabel>
        <Input
          id={id('email')}
          type="email"
          autoComplete="off"
          placeholder="name@company.com"
          aria-invalid={!!errors.email}
          {...registered.email}
        />
        <FieldError errors={[errors.email]} />
      </Field>
      <Field data-invalid={!!errors.password}>
        <FieldLabel htmlFor={id('password')}>Password</FieldLabel>
        <Input
          id={id('password')}
          type="password"
          autoComplete="new-password"
          aria-invalid={!!errors.password}
          aria-describedby={
            passwordDescription ? passwordDescriptionId : undefined
          }
          {...registered.password}
        />
        {passwordDescription && (
          <FieldDescription id={passwordDescriptionId}>
            {passwordDescription}
          </FieldDescription>
        )}
        <FieldError errors={[errors.password]} />
      </Field>
    </>
  );
}
