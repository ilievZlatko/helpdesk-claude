import { MagnifyingGlassIcon } from '@phosphor-icons/react';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

/**
 * Search field in the header. Placeholder for now: it accepts input but does
 * not search anything yet.
 */
export function HeaderSearch({ className }: { className?: string }) {
  return (
    <div
      className={cn('glass relative w-full max-w-md rounded-full', className)}
    >
      <MagnifyingGlassIcon
        className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
        aria-hidden
      />
      <Input
        type="search"
        aria-label="Search"
        placeholder="Search…"
        className="h-10 rounded-full bg-transparent pl-9 focus-visible:bg-transparent md:text-[0.875rem]"
      />
    </div>
  );
}
