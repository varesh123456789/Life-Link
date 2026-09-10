/**
 * Spinner — accessible loading indicator.
 * Three sizes, brand-tinted ring that automatically follows the active theme
 * via the `--color-primary` CSS variable. Uses `role="status"` so screen
 * readers announce the loading state.
 */
export const Spinner = ({ size = 'md', label = 'Loading…', className = '' }) => {
  const sizes = {
    sm: 'w-4 h-4 border-2',
    md: 'w-6 h-6 border-2',
    lg: 'w-10 h-10 border-[3px]',
  };

  return (
    <span
      role="status"
      aria-label={label}
      className={`inline-block rounded-full animate-spin ${sizes[size]} ${className}`}
      style={{
        borderColor: 'var(--border-subtle)',
        borderTopColor: 'var(--color-primary)',
      }}
    >
      <span className="sr-only">{label}</span>
    </span>
  );
};
