import { useState } from 'react';

/**
 * Input — text/password/email/etc. form field.
 *
 * Backward compatible: existing label / type / error / register / required /
 * helperText / className props still work. New additive props:
 *   - success:        boolean — green border + success focus ring
 *   - size:           'sm' | 'md' (default) | 'lg'
 *   - iconLeft:       ReactNode — icon inside the input on the left
 *   - iconRight:      ReactNode — icon inside the input on the right
 *                     (overrides the built-in password toggle if both present)
 *   - containerClassName: classes for the outer wrapper
 */
export const Input = ({
  label,
  type = 'text',
  error,
  register,
  required = false,
  helperText,
  className = '',
  containerClassName = '',
  success = false,
  size = 'md',
  iconLeft = null,
  iconRight = null,
  ...props
}) => {
  const [showPassword, setShowPassword] = useState(false);
  const isPasswordField = type === 'password';
  const inputType = isPasswordField && showPassword ? 'text' : type;

  const sizeClasses = {
    sm: 'px-3 py-1.5 text-xs',
    md: 'px-4 py-2.5 text-sm',
    lg: 'px-4 py-3 text-base',
  };

  // Build input classes
  let stateClass = 'app-input';
  if (error) stateClass = 'app-input app-input-error';
  else if (success) stateClass = 'app-input app-input-success';

  // Padding adjustments for icons
  const padLeft = iconLeft ? 'pl-10' : '';
  const padRight = (isPasswordField || iconRight) ? 'pr-10' : '';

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
        <input
          type={inputType}
          className={`${stateClass} ${sizeClasses[size] || sizeClasses.md} ${padLeft} ${padRight} font-medium ${className}`}
          {...register}
          {...props}
        />
        {iconRight && !isPasswordField && (
          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]">
            {iconRight}
          </span>
        )}
        {isPasswordField && (
          <button
            type="button"
            onClick={() => setShowPassword(!showPassword)}
            className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors focus:outline-none focus:text-[var(--color-primary)] cursor-pointer"
            aria-label={showPassword ? 'Hide password' : 'Show password'}
            tabIndex={0}
          >
            {showPassword ? (
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
              </svg>
            ) : (
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                <path strokeLinecap="round" strokeLinejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
              </svg>
            )}
          </button>
        )}
      </div>
      {helperText && !error && (
        <p className="text-[11px] text-[var(--text-muted)] mt-1">{helperText}</p>
      )}
      {error && (
        <p className="text-xs mt-1 font-medium flex items-center gap-1.5 text-[var(--color-danger)]">
          <svg className="w-3.5 h-3.5 text-[var(--color-danger)] shrink-0" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
            <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
          </svg>
          <span>{error.message}</span>
        </p>
      )}
    </div>
  );
};
