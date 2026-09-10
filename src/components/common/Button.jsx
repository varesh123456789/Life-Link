import { Spinner } from './Spinner';

/**
 * Button — primary action component.
 *
 * Backward compatible: existing variant / size / className / disabled / onClick
 * props still work exactly as before. New additive props:
 *   - icon:        ReactNode rendered before children (auto spacing via gap-2)
 *   - iconRight:   ReactNode rendered after children
 *   - loading:     replaces content with a Spinner and sets aria-busy
 *   - iconOnly:    renders a square button (size-aware) for icon-only triggers
 *   - subtle:      new low-contrast brand-tinted variant
 *   - fullWidth:   stretches to container width
 */
export const Button = ({
  children,
  variant = 'primary',
  type = 'button',
  onClick,
  disabled = false,
  className = '',
  size = 'md',
  icon = null,
  iconRight = null,
  loading = false,
  iconOnly = false,
  fullWidth = false,
  ...props
}) => {
  const sizeClasses = {
    sm: 'px-3 py-1.5 text-xs rounded-md',
    md: 'px-5 py-2.5 text-sm rounded-md',
    lg: 'px-6 py-3 text-base rounded-md',
  };
  const iconOnlySize = {
    sm: 'w-8 h-8',
    md: 'w-10 h-10',
    lg: 'w-12 h-12',
  };

  const baseClasses =
    'inline-flex items-center justify-center gap-2 font-semibold transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none cursor-pointer app-press';

  const variantClasses = {
    primary:
      'bg-[var(--color-primary)] text-[var(--text-inverse)] hover:bg-[var(--color-primary-hover)] shadow-xs',
    secondary:
      'bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-secondary)] border border-[var(--border-medium)]',
    ghost:
      'bg-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-secondary)]',
    outline:
      'bg-transparent text-[var(--text-primary)] hover:bg-[var(--bg-surface-secondary)] border border-[var(--border-strong)]',
    danger:
      'bg-[var(--color-danger)] text-[var(--text-inverse)] hover:opacity-90 shadow-xs',
    success:
      'bg-[var(--color-success)] text-[var(--text-inverse)] hover:opacity-90 shadow-xs',
    // New — low-contrast brand-tinted
    subtle:
      'bg-[var(--color-primary-light)] text-[var(--color-primary-text)] hover:bg-[var(--color-primary)] hover:text-[var(--text-inverse)] border border-[var(--color-primary)]/20',
  };

  // iconOnly collapses to a square; pad with 0 so the icon centers cleanly.
  const sizing = iconOnly
    ? (iconOnlySize[size] || iconOnlySize.md)
    : (sizeClasses[size] || sizeClasses.md);

  const isDisabled = disabled || loading;

  return (
    <button
      type={type}
      onClick={onClick}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      className={`${baseClasses} focus-ring-brand ${sizing} ${variantClasses[variant] || variantClasses.primary} ${fullWidth ? 'w-full' : ''} ${className}`}
      {...props}
    >
      {loading ? (
        <Spinner size="sm" label="Loading" />
      ) : (
        <>
          {icon}
          {children}
          {iconRight}
        </>
      )}
    </button>
  );
};
