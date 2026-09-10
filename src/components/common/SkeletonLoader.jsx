/**
 * SkeletonLoader - Animated skeleton for loading states.
 * Uses surface tokens so it reads correctly in both light and dark modes.
 * Same 5 named exports and 6 variants as before.
 */

export const SkeletonLoader = ({ className = '', variant = 'default' }) => {
  const baseClasses =
    'animate-pulse bg-gradient-to-r from-[var(--bg-surface)] via-[var(--bg-surface-secondary)] to-[var(--bg-surface)] bg-[length:200%_100%] skeleton-shimmer';

  const variants = {
    default: `${baseClasses} rounded-lg ${className}`,
    card: `${baseClasses} rounded-2xl p-6 ${className}`,
    text: `${baseClasses} h-4 rounded ${className}`,
    title: `${baseClasses} h-6 rounded ${className}`,
    circle: `${baseClasses} rounded-full ${className}`,
    avatar: `${baseClasses} w-12 h-12 rounded-full ${className}`,
  };

  return <div className={variants[variant] || variants.default} />;
};

export const SkeletonCard = () => (
  <div className="bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-subtle)] p-6 space-y-4">
    <SkeletonLoader variant="title" className="w-3/4" />
    <div className="space-y-2">
      <SkeletonLoader variant="text" className="w-full" />
      <SkeletonLoader variant="text" className="w-5/6" />
      <SkeletonLoader variant="text" className="w-4/6" />
    </div>
    <div className="flex gap-2 pt-2">
      <SkeletonLoader className="h-9 w-24 rounded-lg" />
      <SkeletonLoader className="h-9 w-24 rounded-lg" />
    </div>
  </div>
);

export const SkeletonTable = ({ rows = 5 }) => (
  <div className="space-y-3">
    {Array.from({ length: rows }).map((_, i) => (
      <div key={i} className="flex items-center gap-4 p-4 bg-[var(--bg-surface)] rounded-xl border border-[var(--border-subtle)]">
        <SkeletonLoader variant="avatar" />
        <div className="flex-1 space-y-2">
          <SkeletonLoader variant="text" className="w-2/3" />
          <SkeletonLoader variant="text" className="w-1/2" />
        </div>
        <SkeletonLoader className="h-9 w-20 rounded-lg" />
      </div>
    ))}
  </div>
);

export const SkeletonProfile = () => (
  <div className="bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-subtle)] p-6 space-y-6">
    <div className="flex items-center gap-4">
      <SkeletonLoader variant="circle" className="w-20 h-20" />
      <div className="flex-1 space-y-2">
        <SkeletonLoader variant="title" className="w-48" />
        <SkeletonLoader variant="text" className="w-32" />
      </div>
    </div>
    <div className="space-y-3">
      <SkeletonLoader variant="text" className="w-full" />
      <SkeletonLoader variant="text" className="w-4/5" />
      <SkeletonLoader variant="text" className="w-3/5" />
    </div>
  </div>
);

export const SkeletonList = ({ items = 3 }) => (
  <div className="space-y-2">
    {Array.from({ length: items }).map((_, i) => (
      <div key={i} className="flex items-center gap-3 p-3 bg-[var(--bg-surface)] rounded-xl">
        <SkeletonLoader variant="circle" className="w-10 h-10" />
        <div className="flex-1 space-y-2">
          <SkeletonLoader variant="text" className="w-3/4" />
          <SkeletonLoader variant="text" className="w-1/2" />
        </div>
      </div>
    ))}
  </div>
);
