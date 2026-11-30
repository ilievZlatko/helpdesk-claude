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
 * The title block at the top of every signed-in page. Its padding keeps it
 * clear of the app header above and of the page content below. The
 * description sits on the page gradient, so it uses darkened slate rather
 * than `text-muted-foreground`.
 */
export function PageHeader({ title, description, actions }: PageHeaderProps) {
  return (
    <div className="flex items-end justify-between gap-4 pt-4 pb-2">
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {description && (
          <p className="text-sm text-slate-600 dark:text-slate-400">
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
