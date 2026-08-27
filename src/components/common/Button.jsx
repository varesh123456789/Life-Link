export const Button = ({ 
  children, 
  variant = 'primary', 
  type = 'button', 
  onClick, 
  disabled = false,
  className = '',
  size = 'md',
  ...props
}) => {
  const sizeClasses = {
    sm: 'px-3 py-1.5 text-xs rounded-lg',
    md: 'px-5 py-2.5 text-sm rounded-xl',
    lg: 'px-6 py-3 text-base rounded-xl',
  };

  const baseClasses = 'inline-flex items-center justify-center font-semibold transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-[#C8102E] cursor-pointer';
  
  const variantClasses = {
    primary: 'bg-gradient-to-r from-[#C8102E] to-[#E21A3A] text-white hover:brightness-110 shadow-md shadow-[#C8102E]/20 active:scale-[0.98]',
    secondary: 'bg-[var(--bg-surface-secondary)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-tertiary)] border border-[var(--border-medium)] active:scale-[0.98]',
    ghost: 'bg-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-secondary)] active:scale-[0.98]',
    outline: 'bg-transparent text-[var(--text-primary)] hover:bg-[var(--bg-surface-secondary)] border border-[var(--border-strong)] active:scale-[0.98]',
    danger: 'bg-red-600/90 text-white hover:bg-red-600 shadow-md shadow-red-600/20 active:scale-[0.98]',
    success: 'bg-emerald-600 text-white hover:bg-emerald-500 shadow-md shadow-emerald-600/20 active:scale-[0.98]',
  };

  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`${baseClasses} ${sizeClasses[size] || sizeClasses.md} ${variantClasses[variant] || variantClasses.primary} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
};
