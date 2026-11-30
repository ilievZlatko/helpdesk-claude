// Types and features for `ServerDataTable` (components/server-data-table.tsx):
// column definitions for it are built with `serverTableFeatures`.
import type { ReactNode } from 'react';
import {
  columnFilteringFeature,
  rowPaginationFeature,
  rowSortingFeature,
  tableFeatures,
} from '@tanstack/react-table';

/** What a column's filter control receives. */
export type ServerColumnFilterProps = {
  /** The column's label, e.g. "Status". */
  label: string;
  /** The applied filter, or `undefined`. */
  value: unknown;
  onChange: (value: unknown) => void;
  /** `icon` in a column header, `button` in the toolbar. */
  trigger: 'icon' | 'button';
  triggerClassName?: string;
};

/** Per-column presentation, as `meta` on the column definitions. */
export type ServerColumnMeta = {
  label: string;
  /** Header and cell classes (widths, breakpoints). */
  headClassName?: string;
  cellClassName?: string;
  /**
   * The breakpoint below which the table hides this column. Its filter then
   * also shows in the toolbar on those screens, so it stays reachable.
   */
  hiddenBelow?: 'sm' | 'lg';
  /** The column's filter control; the column isn't filterable without one. */
  filter?: (props: ServerColumnFilterProps) => ReactNode;
};

export const serverTableFeatures = tableFeatures({
  rowSortingFeature,
  columnFilteringFeature,
  rowPaginationFeature,
  columnMeta: {} as ServerColumnMeta,
});

export type ServerTableFeatures = typeof serverTableFeatures;
