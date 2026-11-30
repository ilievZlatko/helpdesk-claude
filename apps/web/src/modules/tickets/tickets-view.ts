import { useStoredViewMode } from '@/lib/view-mode';

/** localStorage key for the tickets page's table/card choice. */
export const TICKETS_VIEW_STORAGE_KEY = 'helpdesk-tickets-view';

/** The tickets page's view (table or cards), remembered in this browser. */
export function useTicketsView() {
  return useStoredViewMode(TICKETS_VIEW_STORAGE_KEY);
}
