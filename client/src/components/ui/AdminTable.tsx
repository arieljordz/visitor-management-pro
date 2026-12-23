import React from 'react';
import { ArrowDown, ArrowDownWideNarrow, ArrowUp, ArrowUpDown, ArrowUpNarrowWide } from 'lucide-react';
import { useIsMobile } from '@/hooks/useMobile';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

/** Hides a column below this breakpoint (the table still scrolls sideways if needed). */
export type HideBelow = 'sm' | 'md' | 'lg' | 'xl' | '2xl';

const HIDE_CLASS: Record<HideBelow, string> = {
  sm: 'hidden sm:table-cell',
  md: 'hidden md:table-cell',
  lg: 'hidden lg:table-cell',
  xl: 'hidden xl:table-cell',
  '2xl': 'hidden 2xl:table-cell',
};

export interface Column {
  key: string;
  header: string;
  sortable?: boolean;
  hideBelow?: HideBelow;
  render?: (value: any, row: any) => React.ReactNode;
}

export interface AdminTableProps {
  columns: Column[];
  data: any[];
  sortColumn?: string;
  sortDirection?: 'asc' | 'desc';
  onSort?: (column: string) => void;
  loading?: boolean;
  emptyMessage?: string;
  /** On phones (< md), render each row as this card instead of a table row. */
  // never: accepts a renderer for any row type (rows are untyped here, like `data`).
  renderMobileCard?: (row: never) => React.ReactNode;
}

/** Phone replacement for clickable column headers: pick a column, flip the direction. */
const MobileSort: React.FC<{
  columns: Column[];
  sortColumn?: string;
  sortDirection?: 'asc' | 'desc';
  onSort: (column: string) => void;
}> = ({ columns, sortColumn, sortDirection, onSort }) => {
  const sortable = columns.filter((c) => c.sortable);
  if (sortable.length === 0) return null;
  return (
    <div className="mb-3 flex items-center gap-2">
      <Select value={sortColumn} onValueChange={(v) => v !== sortColumn && onSort(v)}>
        <SelectTrigger className="h-11 flex-1" aria-label="Sort by">
          <SelectValue placeholder="Sort by" />
        </SelectTrigger>
        <SelectContent>
          {sortable.map((c) => (
            <SelectItem key={c.key} value={c.key} className="min-h-11">
              {c.header}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Button
        type="button"
        variant="outline"
        size="icon"
        className="h-11 w-11"
        disabled={!sortColumn}
        aria-label={sortDirection === 'asc' ? 'Sorted ascending, switch to descending' : 'Sorted descending, switch to ascending'}
        onClick={() => sortColumn && onSort(sortColumn)}
      >
        {sortDirection === 'asc' ? <ArrowUpNarrowWide className="h-4 w-4" /> : <ArrowDownWideNarrow className="h-4 w-4" />}
      </Button>
    </div>
  );
};

const AdminTable: React.FC<AdminTableProps> = ({
  columns,
  data,
  sortColumn,
  sortDirection,
  onSort,
  loading = false,
  emptyMessage = 'No data available',
  renderMobileCard,
}) => {
  const isMobile = useIsMobile();

  const handleSort = (column: string) => {
    if (onSort) {
      onSort(column);
    }
  };

  const getSortIcon = (column: string) => {
    if (sortColumn !== column) return ArrowUpDown;
    return sortDirection === 'asc' ? ArrowUp : ArrowDown;
  };

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <div className="text-center">
          <div className="animate-spin h-8 w-8 border-4 border-primary border-t-transparent rounded-full mx-auto"></div>
          <p className="mt-2 text-muted-foreground">Loading...</p>
        </div>
      </div>
    );
  }

  if (data.length === 0) {
    return (
      <div className="flex h-40 items-center justify-center md:h-64">
        <p className="text-center text-muted-foreground">{emptyMessage}</p>
      </div>
    );
  }

  if (isMobile && renderMobileCard) {
    return (
      <div>
        {onSort && (
          <MobileSort columns={columns} sortColumn={sortColumn} sortDirection={sortDirection} onSort={handleSort} />
        )}
        <ul className="space-y-3">
          {data.map((row, index) => (
            <li key={row?.id ?? index}>{renderMobileCard(row as never)}</li>
          ))}
        </ul>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full">
        <thead>
          <tr className="border-b">
            {columns.map((column) => {
              const SortIcon = getSortIcon(column.key);
              const active = sortColumn === column.key;
              return (
              <th
                key={column.key}
                className={`whitespace-nowrap px-3 py-3 text-left text-sm font-medium text-muted-foreground 2xl:px-4 ${column.hideBelow ? HIDE_CLASS[column.hideBelow] : ''}`}
                aria-sort={active ? (sortDirection === 'asc' ? 'ascending' : 'descending') : undefined}
              >
                {column.sortable ? (
                  <button
                    type="button"
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-sm hover:text-foreground md:min-h-0"
                    onClick={() => handleSort(column.key)}
                  >
                    {column.header}
                    <SortIcon className={`h-3.5 w-3.5 ${active ? 'text-primary' : 'opacity-50'}`} aria-hidden />
                  </button>
                ) : (
                  column.header
                )}
              </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {data.map((row, index) => (
            <tr key={index} className="border-b transition-colors last:border-0 hover:bg-muted/50">
              {columns.map((column) => (
                <td
                  key={column.key}
                  className={`px-3 py-3 text-sm 2xl:px-4 ${column.hideBelow ? HIDE_CLASS[column.hideBelow] : ''}`}
                >
                  {column.render
                    ? column.render(row[column.key], row)
                    : row[column.key]
                  }
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

export default AdminTable;
