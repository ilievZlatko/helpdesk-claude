import type { ReactNode } from 'react';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

type DataTableProps = {
  /** Column headings; numeric columns (all but the first) align right. */
  columns: string[];
  rows: ReactNode[][];
  /** Names the table for assistive tech. */
  caption: string;
};

/** A chart's table twin: plain rows with right-aligned numbers. */
export function DataTable({ columns, rows, caption }: DataTableProps) {
  return (
    <div className="max-h-72 overflow-y-auto">
      <Table>
        <caption className="sr-only">{caption}</caption>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            {columns.map((column, i) => (
              <TableHead key={column} className={i ? 'text-right' : ''}>
                {column}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((cells, r) => (
            <TableRow key={r}>
              {cells.map((cell, i) => (
                <TableCell
                  key={i}
                  className={i ? 'text-right tabular-nums' : ''}
                >
                  {cell}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
