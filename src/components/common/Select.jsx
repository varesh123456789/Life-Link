export const Select = ({ 
  label, 
  options, 
  error, 
  register, 
  required = false, 
  placeholder = 'Select...', 
  helperText,
  className = '',
  ...props 
}) => {
  return (
    <div className={`mb-4 ${className}`}>
      {label && (
        <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5">
          {label} {required && <span className="text-[#C8102E] dark:text-[#E21A3A]">*</span>}
        </label>
      )}
      <select
        className={`w-full px-4 py-2.5 bg-[var(--bg-surface)] border ${
          error
            ? 'border-red-500 ring-1 ring-red-500'
            : 'border-[var(--border-medium)] focus:border-[#C8102E] dark:focus:border-[#E21A3A] focus:ring-2 focus:ring-[#C8102E]/20'
        } rounded-xl text-[var(--text-primary)] outline-none transition-all text-sm font-medium cursor-pointer`}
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
      {helperText && !error && (
        <p className="text-[11px] text-[var(--text-muted)] mt-1">{helperText}</p>
      )}
      {error && (
        <p className="text-red-500 text-xs mt-1 font-semibold flex items-center gap-1">
          <span>⚠</span>
          <span>{error.message}</span>
        </p>
      )}
    </div>
  );
};
