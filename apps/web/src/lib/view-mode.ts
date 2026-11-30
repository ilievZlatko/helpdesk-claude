import { useCallback, useState } from 'react';

/** How a list shows its items: table rows or a grid of cards. */
export type ViewMode = 'table' | 'grid';

function readStored(key: string, fallback: ViewMode): ViewMode {
  try {
    const stored = localStorage.getItem(key);
    return stored === 'table' || stored === 'grid' ? stored : fallback;
  } catch {
    // Storage can be blocked (privacy settings); use the default.
    return fallback;
  }
}

/**
 * A view mode remembered in this browser under `key` (localStorage), so each
 * person keeps the view they prefer.
 */
export function useStoredViewMode(
  key: string,
  fallback: ViewMode = 'table',
): [ViewMode, (mode: ViewMode) => void] {
  const [mode, setMode] = useState(() => readStored(key, fallback));
  const update = useCallback(
    (next: ViewMode) => {
      setMode(next);
      try {
        localStorage.setItem(key, next);
      } catch {
        // Not remembered; the choice still applies until the page reloads.
      }
    },
    [key],
  );
  return [mode, update];
}
