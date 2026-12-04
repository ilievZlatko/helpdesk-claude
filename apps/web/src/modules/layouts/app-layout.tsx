import type { ReactNode } from 'react';
import { Outlet } from 'react-router';
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from '@/components/ui/sidebar';
import { AppWallpaper } from '@/components/app-wallpaper';
import { cn } from '@/lib/utils';
import { UserMenu } from '@/modules/auth/user-menu';
import { ThemeSwitch } from '@/modules/theme/theme-switch';
import { AppSidebar } from './app-sidebar';
import { NotificationsMenu } from './notifications-menu';

/**
 * Shell for signed-in pages, in Apple's Liquid Glass style: a soft
 * wallpaper, the sidebar floating over it as a glass panel, and a toolbar of
 * floating glass capsules (sidebar toggle; search; notifications, theme
 * switch and user menu) that content scrolls under. The header itself has no
 * background: a full-width band would stop at the sidebar and show a seam.
 */
/** Round, borderless icon buttons inside the header's glass capsules,
 * filled only on hover. */
const headerIconButton =
  'border-0 bg-transparent text-foreground/80 shadow-none hover:bg-fill hover:text-foreground';

export function AppLayout({
  search,
}: {
  /**
   * The search field in the middle of the toolbar (the search module's
   * `GlobalSearch`, passed in by `App` so this module needn't depend on it).
   */
  search?: ReactNode;
}) {
  return (
    <SidebarProvider
      // Expanded width (shadcn's default is 16rem).
      style={{ '--sidebar-width': '14.5rem' } as React.CSSProperties}
      className="isolate"
    >
      <AppWallpaper />
      <AppSidebar />
      <SidebarInset className="bg-transparent">
        <header className="sticky top-0 z-10 flex h-16 items-center justify-between gap-3 px-4 sm:px-6">
          <div className="glass shrink-0 rounded-full p-1">
            <SidebarTrigger
              variant="ghost"
              size="icon-sm"
              className={cn('size-8 rounded-full', headerIconButton)}
            />
          </div>
          <div className="mx-auto flex w-full max-w-md justify-center">
            {search}
          </div>
          <div className="glass flex shrink-0 items-center gap-0.5 rounded-full p-1">
            <NotificationsMenu className={headerIconButton} />
            <ThemeSwitch className={headerIconButton} />
            <UserMenu />
          </div>
        </header>
        {/* SidebarInset is already the page's <main>. */}
        <div className="w-full flex-1 px-4 pt-2 pb-6 sm:px-8 md:pb-8">
          <Outlet />
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
