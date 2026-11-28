import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createUserResponseSchema,
  userListResponseSchema,
  type CreateUserInput,
  type UserListItem,
} from '@helpdesk/shared';
import { getJson, postJson } from '@/lib/api';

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
