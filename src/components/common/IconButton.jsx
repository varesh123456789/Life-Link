/**
 * IconButton — square, icon-only button.
 * Use for compact actions like modal close, copy, back-to-top, theme toggle.
 * `aria-label` is required because the button has no visible text.
 */
export const IconButton = ({
  children,
  variant = 'ghost',
  size = 'md',
  className = '',
  ariaLabel,
  ...rest
}) => {
  const sizes = {
    sm: 'w-8 h-8',
    md: 'w-11 h-11 p-2',
    lg: 'w-12 h-12',
  };

  const variants = {
    ghost: 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]',
    solid: 'bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-subtle)] hover:bg-[var(--bg-surface-hover)]',
    brand: 'bg-[var(--color-primary)] text-white hover:brightness-110 shadow-sm',
    subtle: 'bg-[var(--bg-surface-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
  };

  return (
    <button
      type="button"
      aria-label={ariaLabel}
      className={`inline-flex items-center justify-center rounded-lg transition-colors duration-150 app-press focus-ring-brand ${sizes[size]} ${variants[variant]} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
};
