// components/common/PageHeader.tsx
import React from "react";

interface PageHeaderProps {
  title: string;
  description?: string;
  className?: string;
}

const PageHeader: React.FC<PageHeaderProps> = ({ title, description, className }) => {
  return (
    <div className={`mb-4 md:mb-6 ${className ?? ""}`}>
      <h1 className="text-2xl font-bold text-foreground md:text-3xl">{title}</h1>
      {description && (
        <p className="text-sm text-muted-foreground md:text-base">{description}</p>
      )}
    </div>
  );
};

export default PageHeader;
