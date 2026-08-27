import { BLOOD_GROUP_COLORS } from '../../utils/bloodGroups';

export const Badge = ({ children, variant = 'default', bloodGroup, size = 'sm', className = '' }) => {
  const variants = {
    default: 'bg-[var(--bg-surface-secondary)] text-[var(--text-secondary)] border border-[var(--border-subtle)]',
    success: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 dark:border-emerald-500/30',
    warning: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 dark:border-amber-500/30',
    danger:  'bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/20 dark:border-red-500/30',
    info:    'bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20 dark:border-blue-500/30',
    purple:  'bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20 dark:border-purple-500/30',
  };

  const sizeClasses = {
    xs: 'px-2 py-0.5 text-[10px]',
    sm: 'px-2.5 py-1 text-xs',
    md: 'px-3 py-1.5 text-sm',
  };

  const bgStyle = bloodGroup ? (BLOOD_GROUP_COLORS[bloodGroup] || 'bg-red-600') : variants[variant] || variants.default;

  return (
    <span
      className={`inline-flex items-center justify-center font-bold tracking-wide rounded-full transition-colors ${sizeClasses[size] || sizeClasses.sm} ${
        bloodGroup ? bgStyle + ' text-white shadow-sm' : bgStyle
      } ${className}`}
    >
      {children}
    </span>
  );
};
