import React from 'react';
import type { LucideIcon } from 'lucide-react';

interface AdminCardProps {
  title: string;
  children: React.ReactNode;
  icon?: LucideIcon;
  className?: string;
  headerActions?: React.ReactNode;
}

const AdminCard: React.FC<AdminCardProps> = ({
  title,
  children,
  icon: Icon,
  className = '',
  headerActions
}) => {
  return (
    <div className={`min-w-0 rounded-lg border bg-card ${className}`}>
      {/* Wraps on phones: the actions drop below the title and go full width. */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3 md:px-6 md:py-4">
        <div className="flex min-w-0 items-center">
          {Icon && <Icon className="mr-2.5 h-5 w-5 shrink-0 text-primary" aria-hidden />}
          <h2 className="truncate text-lg font-semibold text-card-foreground">{title}</h2>
        </div>
        {headerActions && (
          <div className="flex w-full flex-wrap gap-2 sm:w-auto [&>*]:min-h-11 [&>*]:flex-1 sm:[&>*]:min-h-0 sm:[&>*]:flex-none">
            {headerActions}
          </div>
        )}
      </div>
      <div className="p-4 md:p-6">
        {children}
      </div>
    </div>
  );
};

export default AdminCard;
