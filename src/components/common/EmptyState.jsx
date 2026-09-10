/**
 * EmptyState — consistent zero-data placeholder.
 * Icon + title + description + optional CTA. Designed to read clearly in
 * both light and dark modes by using semantic surface/text tokens.
 */
export const EmptyState = ({
  icon = null,
  title = 'Nothing here yet',
  description = '',
  action = null,
  className = '',
}) => {
  return (
    <div
      className={`flex flex-col items-center justify-center text-center py-10 px-6 rounded-xl border border-dashed border-[var(--border-medium)] bg-[var(--bg-surface-sunken)] ${className}`}
    >
      {icon && (
        <div className="w-12 h-12 rounded-full bg-[var(--bg-surface-secondary)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-muted)] mb-4">
          {icon}
        </div>
      )}
      <h3 className="text-sm font-semibold text-[var(--text-primary)]">{title}</h3>
      {description && (
        <p className="mt-1 text-xs text-[var(--text-muted)] max-w-sm">{description}</p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
};
