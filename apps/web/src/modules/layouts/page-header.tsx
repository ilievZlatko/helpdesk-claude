import type { ReactNode } from 'react';

type PageHeaderProps = {
  /** The page's h1. */
  title: ReactNode;
  /** One line under the title. */
  description?: ReactNode;
  /** Controls on the right of the title (e.g. a view switch). */
  actions?: ReactNode;
};

/**
 * The title block at the top of every signed-in page: an Apple-style large
 * title with a line of secondary text, and optional controls on the right.
 */
export function PageHeader({ title, description, actions }: PageHeaderProps) {
  return (
    <div className="flex items-end justify-between gap-4 pt-4 pb-2">
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <h1 className="text-[2rem] leading-tight font-bold">{title}</h1>
        {description && (
          <p className="text-[0.9375rem] text-muted-foreground">
            {description}
          </p>
        )}
      </div>
      {actions && (
        <div className="flex shrink-0 items-center gap-2">{actions}</div>
      )}
    </div>
  );
}
