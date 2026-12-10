import React, { useEffect, useState } from 'react';
import type { CategoryConfig } from '../types';
import { resolveCategoryImageUrl } from '../utils/marketplaceLogic';
import { CategoryIcon } from './CategoryIcon';

interface CategoryThumbnailProps {
  category: Pick<CategoryConfig, 'id' | 'name' | 'iconName' | 'imageUrl'>;
  sizeClassName?: string;
  roundedClassName?: string;
  className?: string;
  testId?: string;
}

export const CategoryThumbnail: React.FC<CategoryThumbnailProps> = ({
  category,
  sizeClassName = 'h-20 w-20',
  roundedClassName = 'rounded-2xl',
  className = '',
  testId,
}) => {
  const resolvedSrc = resolveCategoryImageUrl(category);
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [resolvedSrc]);

  return (
    <div
      data-testid={testId}
      className={`relative aspect-square shrink-0 overflow-hidden bg-slate-100 ring-1 ring-slate-200/80 ${sizeClassName} ${roundedClassName} ${className}`}
    >
      {!imgError ? (
        <img
          src={resolvedSrc}
          alt={category.name || 'صورة القسم'}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setImgError(true)}
          className="h-full w-full object-cover object-center transition-transform duration-300 group-hover:scale-105"
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-emerald-50 via-slate-50 to-slate-100 text-emerald-700">
          <CategoryIcon iconName={category.iconName} className="h-7 w-7" />
        </div>
      )}
    </div>
  );
};
