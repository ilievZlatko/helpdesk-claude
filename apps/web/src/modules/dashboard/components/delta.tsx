import { ArrowDownIcon, ArrowUpIcon, MinusIcon } from '@phosphor-icons/react';
import { cn } from '@/lib/utils';

type DeltaProps = {
  /** Percent change, signed; null when there is nothing to compare with. */
  percent: number | null;
  /** Whether a rise is good (green), bad (red) or neither (gray). */
  upIs: 'good' | 'bad' | 'neutral';
  /** The comparison, e.g. "previous 30 days". */
  versus: string;
  /** Shown instead of "No data" when there's no percentage (e.g. a tiny base). */
  fallback?: string;
};

/**
 * A change against the previous period: an arrow and the percentage, with
 * the comparison spelled out. Colour says good or bad, and the arrow and
 * words carry it too, so colour is never the only signal.
 */
export function Delta({ percent, upIs, versus, fallback }: DeltaProps) {
  if (percent === null) {
    return (
      <span className="text-muted-foreground">
        {fallback ?? `No data for ${versus}`}
      </span>
    );
  }
  const direction = percent > 0 ? 'up' : percent < 0 ? 'down' : 'flat';
  const Icon =
    direction === 'up'
      ? ArrowUpIcon
      : direction === 'down'
        ? ArrowDownIcon
        : MinusIcon;
  const good =
    upIs === 'neutral' || direction === 'flat'
      ? null
      : (direction === 'up') === (upIs === 'good');
  return (
    <span className="inline-flex items-center gap-1 text-muted-foreground">
      <span
        className={cn(
          'inline-flex items-center gap-0.5 font-medium',
          good === true && 'text-label-green',
          good === false && 'text-label-red',
          good === null && 'text-foreground',
        )}
      >
        <Icon aria-hidden weight="bold" className="size-3" />
        {Math.abs(percent)}%
      </span>
      <span>
        {direction === 'flat' ? 'same as' : 'vs'} {versus}
      </span>
    </span>
  );
}
