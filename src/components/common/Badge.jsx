import {
  BLOOD_GROUP_COLORS,
  BLOOD_GROUP_TEXT_COLORS,
  BLOOD_GROUP_COLORS_DARK,
  BLOOD_GROUP_TEXT_COLORS_DARK,
} from '../../utils/bloodGroups';

/**
 * Badge — small label/chip.
 *
 * Backward compatible. Additive props:
 *   - variant:    'default' | 'subtle' (new) | 'success' | 'warning' | 'danger' | 'info' | 'purple'
 *   - size:       'xs' | 'sm' | 'md' | 'lg' (new)
 *   - dot:        boolean — renders a 6px dot before the children
 *   - bloodGroup: string — renders a muted colored chip via BLOOD_GROUP_COLORS
 */
export const Badge = ({
  children,
  variant = 'default',
  bloodGroup,
  size = 'sm',
  className = '',
  dot = false,
}) => {
  const variants = {
    default: 'bg-[var(--bg-surface-secondary)] text-[var(--text-secondary)] border border-[var(--border-subtle)]',
    subtle:  'bg-transparent text-[var(--text-muted)] border border-[var(--border-subtle)]',
    success: 'app-status-success',
    warning: 'app-status-warning',
    danger:  'app-status-danger',
    info:    'app-status-info',
    purple:  'bg-purple-100 text-purple-800 border border-purple-200 dark:bg-purple-950/30 dark:text-purple-300 dark:border-purple-800/40',
  };

  const sizeClasses = {
    xs: 'px-2 py-0.5 text-[10px] gap-1',
    sm: 'px-2.5 py-1 text-xs gap-1.5',
    md: 'px-3 py-1.5 text-sm gap-1.5',
    lg: 'px-3.5 py-2 text-sm gap-2',
  };

  if (bloodGroup) {
    const bg      = BLOOD_GROUP_COLORS[bloodGroup]      || 'bg-red-100';
    const text    = BLOOD_GROUP_TEXT_COLORS[bloodGroup] || 'text-red-800';
    const bgDark  = BLOOD_GROUP_COLORS_DARK[bloodGroup]      || 'dark:bg-red-950/40';
    const textDk  = BLOOD_GROUP_TEXT_COLORS_DARK[bloodGroup] || 'dark:text-red-300';
    return (
      <span
        className={`inline-flex items-center justify-center font-bold tracking-wide rounded-md transition-colors ${sizeClasses[size] || sizeClasses.sm} ${bg} ${text} ${bgDark} ${textDk} border border-current/10 ${className}`}
      >
        {dot && <span aria-hidden="true" className="inline-block w-1.5 h-1.5 rounded-full bg-current opacity-70" />}
        {children}
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center justify-center font-bold tracking-wide rounded-md transition-colors ${sizeClasses[size] || sizeClasses.sm} ${variants[variant] || variants.default} ${className}`}
    >
      {dot && <span aria-hidden="true" className="inline-block w-1.5 h-1.5 rounded-full bg-current opacity-70" />}
      {children}
    </span>
  );
};
