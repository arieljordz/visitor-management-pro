// components/common/PageHeader.tsx
import React from "react";

interface PageHeaderProps {
  title: string;
  description?: string;
  className?: string;
}

const PageHeader: React.FC<PageHeaderProps> = ({ title, description, className }) => {
  return (
    <div className={className}>
      <h1 className="text-2xl font-semibold text-foreground md:text-[1.75rem]">{title}</h1>
      {description && (
        <p className="mt-1 text-sm text-muted-foreground md:text-base">{description}</p>
      )}
    </div>
  );
};

export default PageHeader;
