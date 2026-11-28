// Test helper for components that use TanStack Query: renders them inside a
// QueryClientProvider with a fresh client, so tests never share a cache.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, type RenderOptions } from '@testing-library/react';
import type { ReactElement, ReactNode } from 'react';

/**
 * A client for one test. Retries are off so a failed request shows its error
 * state right away, instead of after the app's retry delays.
 */
export function createTestQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
}

type RenderWithQueryOptions = Omit<RenderOptions, 'wrapper'> & {
  /** A client to use instead of a fresh one, e.g. to spy on it beforehand. */
  queryClient?: QueryClient;
};

/**
 * `render` from React Testing Library, wrapped in a QueryClientProvider.
 * Returns RTL's result plus the `queryClient`, to inspect or seed its cache.
 */
export function renderWithQuery(
  ui: ReactElement,
  {
    queryClient = createTestQueryClient(),
    ...options
  }: RenderWithQueryOptions = {},
) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return { ...render(ui, { wrapper, ...options }), queryClient };
}
