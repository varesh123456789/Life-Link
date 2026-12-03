/**
 * Select — native select form field.
 *
 * Backward compatible: existing props preserved. New: `success`, `size`,
 * `iconLeft` for an inline indicator (e.g. a small chevron/badge).
 */
export const Select = ({
  label,
  options,
  error,
  register,
  required = false,
  placeholder = 'Select...',
  helperText,
  className = '',
  containerClassName = '',
  success = false,
  size = 'md',
  iconLeft = null,
  ...props
}) => {
  const sizeClasses = {
    sm: 'px-3 py-1.5 text-xs',
    md: 'px-4 py-2.5 text-sm',
    lg: 'px-4 py-3 text-base',
  };

  let stateClass = 'app-input';
  if (error) stateClass = 'app-input app-input-error';
  else if (success) stateClass = 'app-input app-input-success';

  const padLeft = iconLeft ? 'pl-10' : '';

  return (
    <div className={`mb-4 ${containerClassName}`}>
      {label && (
        <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
          {label} {required && <span className="text-[var(--color-primary)]">*</span>}
        </label>
      )}
      <div className="relative">
        {iconLeft && (
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none">
            {iconLeft}
          </span>
        )}
        <select
          className={`${stateClass} ${sizeClasses[size] || sizeClasses.md} ${padLeft} font-medium appearance-none cursor-pointer bg-[var(--bg-surface)] pr-9 ${className}`}
          style={{
            backgroundImage:
              "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")",
            backgroundRepeat: 'no-repeat',
            backgroundPosition: 'right 0.85rem center',
            backgroundSize: '12px 12px',
          }}
          {...register}
          {...props}
        >
          <option value="" className="text-[var(--text-muted)]">{placeholder}</option>
          {options.map((option) => {
            const val = typeof option === 'object' ? option.value : option;
            const labelText = typeof option === 'object' ? option.label : option;
            return (
              <option key={val} value={val} className="text-[var(--text-primary)] bg-[var(--bg-surface)]">
                {labelText}
              </option>
            );
          })}
        </select>
      </div>
      {helperText && !error && (
        <p className="text-[11px] text-[var(--text-muted)] mt-1">{helperText}</p>
      )}
      {error && (
        <p className="text-xs mt-1 font-medium flex items-center gap-1.5 text-[var(--color-danger)]">
          <svg className="w-3.5 h-3.5 flex-shrink-0" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <circle cx="8" cy="8" r="7" />
            <line x1="8" y1="5" x2="8" y2="9" />
            <circle cx="8" cy="11.5" r="0.5" fill="currentColor" />
          </svg>
          <span>{error.message}</span>
        </p>
      )}
    </div>
  );
};
