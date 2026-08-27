export const Card = ({ title, subtitle, action, children, className = '', headerClassName = '' }) => {
  return (
    <div
      className={`rounded-2xl transition-all duration-200 border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[var(--card-shadow)] hover:shadow-[var(--card-shadow-hover)] p-5 sm:p-6 ${className}`}
    >
      {(title || subtitle || action) && (
        <div className={`flex flex-wrap items-start justify-between gap-3 mb-5 ${headerClassName}`}>
          <div>
            {title && (
              <h2 className="text-lg sm:text-xl font-bold tracking-tight text-[var(--text-primary)]">
                {title}
              </h2>
            )}
            {subtitle && (
              <p className="text-xs text-[var(--text-muted)] mt-0.5 leading-relaxed">
                {subtitle}
              </p>
            )}
          </div>
          {action && <div className="flex-shrink-0">{action}</div>}
        </div>
      )}
      {children}
    </div>
  );
};
