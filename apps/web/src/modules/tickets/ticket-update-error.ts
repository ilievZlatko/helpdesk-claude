import { HttpError } from '@/lib/api';

/**
 * What to tell the user when saving a change to a ticket fails. `badRequest`
 * explains a 400 (which depends on the field); the ticket is refetched after
 * any failure, so a 409 means it changed meanwhile and now shows how.
 */
export function ticketUpdateErrorMessage(
  error: unknown,
  badRequest = 'This change is not valid.',
): string {
  if (error instanceof HttpError) {
    if (error.status === 400) return badRequest;
    if (error.status === 404) return 'This ticket no longer exists.';
    if (error.status === 409) {
      return 'Someone else changed this ticket. It now shows the latest version.';
    }
  }
  return 'Could not save the change. Try again.';
}
