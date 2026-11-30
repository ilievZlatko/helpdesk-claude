import { LifebuoyIcon } from '@phosphor-icons/react';
import { cn } from '@/lib/utils';

const sizes = {
  sm: { box: 'size-8 rounded-[0.5rem]', icon: 'size-[1.125rem]' },
  lg: { box: 'size-16 rounded-[1rem]', icon: 'size-9' },
} as const;

/**
 * The app's icon, drawn like an iOS app icon: a rounded square with a soft
 * blue gradient, an inner highlight and a gentle shadow.
 */
export function AppIcon({
  size = 'sm',
  className,
}: {
  size?: keyof typeof sizes;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        'flex shrink-0 items-center justify-center bg-linear-to-b from-[#3d9bff] to-[#0060df] text-white shadow-[0_1px_2px_rgb(0_0_0/0.15),0_4px_12px_rgb(0_113_227/0.25)] ring-1 ring-white/20 ring-inset',
        sizes[size].box,
        className,
      )}
    >
      <LifebuoyIcon weight="bold" className={sizes[size].icon} />
    </span>
  );
}
