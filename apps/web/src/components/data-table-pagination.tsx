import { useId } from 'react';
import {
  CaretDoubleLeftIcon,
  CaretDoubleRightIcon,
  CaretLeftIcon,
  CaretRightIcon,
} from '@phosphor-icons/react';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { PAGE_SIZE_OPTIONS } from '@/lib/table';

type DataTablePaginationProps = {
  /** Zero-based. */
  pageIndex: number;
  pageSize: number;
  /** At least 1, even when there are no rows. */
  pageCount: number;
  /** Rows across all pages (after filtering). */
  rowCount: number;
  /** What the rows are, for the summary: "Showing 1–10 of 23 users". */
  itemLabel: string;
  onPageIndexChange: (pageIndex: number) => void;
  onPageSizeChange: (pageSize: number) => void;
};

/**
 * The footer under a paginated table: which rows are showing, a "Rows per
 * page" dropdown, the page number and first/previous/next/last buttons.
 */
export function DataTablePagination({
  pageIndex,
  pageSize,
  pageCount,
  rowCount,
  itemLabel,
  onPageIndexChange,
  onPageSizeChange,
}: DataTablePaginationProps) {
  const pageSizeLabelId = useId();
  const first = rowCount === 0 ? 0 : pageIndex * pageSize + 1;
  const last = Math.min((pageIndex + 1) * pageSize, rowCount);
  const canPrevious = pageIndex > 0;
  const canNext = pageIndex < pageCount - 1;

  return (
    <div className="flex flex-col-reverse gap-3 pt-4 text-sm sm:flex-row sm:items-center sm:justify-between">
      <p className="text-muted-foreground" aria-live="polite">
        {rowCount === 0
          ? `No ${itemLabel}`
          : `Showing ${first}–${last} of ${rowCount} ${itemLabel}`}
      </p>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <div className="flex items-center gap-2">
          <span id={pageSizeLabelId} className="text-muted-foreground">
            Rows per page
          </span>
          <Select
            value={String(pageSize)}
            onValueChange={(value) => onPageSizeChange(Number(value))}
          >
            <SelectTrigger
              size="sm"
              className="w-[4.5rem]"
              aria-labelledby={pageSizeLabelId}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PAGE_SIZE_OPTIONS.map((size) => (
                <SelectItem key={size} value={String(size)}>
                  {size}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-center gap-2">
          <span className="tabular-nums">
            Page {pageIndex + 1} of {pageCount}
          </span>
          <div className="flex items-center gap-1">
            <Button
              variant="outline"
              size="icon-sm"
              className="hidden sm:inline-flex"
              aria-label="First page"
              disabled={!canPrevious}
              onClick={() => onPageIndexChange(0)}
            >
              <CaretDoubleLeftIcon aria-hidden />
            </Button>
            <Button
              variant="outline"
              size="icon-sm"
              aria-label="Previous page"
              disabled={!canPrevious}
              onClick={() => onPageIndexChange(pageIndex - 1)}
            >
              <CaretLeftIcon aria-hidden />
            </Button>
            <Button
              variant="outline"
              size="icon-sm"
              aria-label="Next page"
              disabled={!canNext}
              onClick={() => onPageIndexChange(pageIndex + 1)}
            >
              <CaretRightIcon aria-hidden />
            </Button>
            <Button
              variant="outline"
              size="icon-sm"
              className="hidden sm:inline-flex"
              aria-label="Last page"
              disabled={!canNext}
              onClick={() => onPageIndexChange(pageCount - 1)}
            >
              <CaretDoubleRightIcon aria-hidden />
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
