import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createUserResponseSchema,
  updateUserResponseSchema,
  userListResponseSchema,
  type CreateUserInput,
  type UpdateUserInput,
  type UserListItem,
} from '@helpdesk/shared';
import { deleteRequest, getJson, patchJson, postJson } from '@/lib/api';

/** Query key for the user list; invalidate it after creating or editing users. */
export const usersQueryKey = ['users'] as const;

/** `GET /api/users` (admins only), validated against the shared schema. */
export async function fetchUsers(): Promise<UserListItem[]> {
  return (await getJson('/api/users', userListResponseSchema)).users;
}

/** All users, for the admin's user list. */
export function useUsers() {
  return useQuery({ queryKey: usersQueryKey, queryFn: fetchUsers });
}

/**
 * `POST /api/users` (admins only): creates an agent with an initial password
 * and returns it. Rejects with `HttpError` 409 when the email is taken.
 */
export async function createUser(
  input: CreateUserInput,
): Promise<UserListItem> {
  return (await postJson('/api/users', input, createUserResponseSchema)).user;
}

/** Creates a user, then refetches the user list. */
export function useCreateUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createUser,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: usersQueryKey }),
  });
}

/**
 * `PATCH /api/users/:id` (admins only): updates the name and email, and the
 * password when `input.password` is set. Returns the updated user. Rejects
 * with `HttpError` 409 when the email is taken and 404 for an unknown user.
 */
export async function updateUser(
  id: string,
  input: UpdateUserInput,
): Promise<UserListItem> {
  return (
    await patchJson(
      `/api/users/${encodeURIComponent(id)}`,
      input,
      updateUserResponseSchema,
    )
  ).user;
}

/** Updates a user, then refetches the user list. */
export function useUpdateUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateUserInput }) =>
      updateUser(id, input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: usersQueryKey }),
  });
}

/**
 * `DELETE /api/users/:id` (admins only): soft-deletes an agent. Rejects with
 * `HttpError` 403 for an admin and 404 for an unknown or already deleted user.
 */
export function deleteUser(id: string): Promise<void> {
  return deleteRequest(`/api/users/${encodeURIComponent(id)}`);
}

/** Deletes a user, then refetches the user list (also when it fails). */
export function useDeleteUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: deleteUser,
    // On failure too: a 404 means the user is already gone elsewhere.
    onSettled: () => queryClient.invalidateQueries({ queryKey: usersQueryKey }),
  });
}
