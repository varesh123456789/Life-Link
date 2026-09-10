/**
 * Callout — inline semantic notice (info / success / warning / danger).
 * Renders an icon, a title, and an optional description. Uses the status
 * token bundle (--color-*, --color-*-bg, --color-*-border) so it auto-themes.
 */
const VARIANTS = {
  info: {
    classes: 'app-status-info',
    icon: (
      <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="10" />
        <path d="M12 8h.01M11 12h1v4h1" />
      </svg>
    ),
  },
  success: {
    classes: 'app-status-success',
    icon: (
      <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
        <path d="M22 4 12 14.01l-3-3" />
      </svg>
    ),
  },
  warning: {
    classes: 'app-status-warning',
    icon: (
      <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
        <path d="M12 9v4M12 17h.01" />
      </svg>
    ),
  },
  danger: {
    classes: 'app-status-danger',
    icon: (
      <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="10" />
        <path d="M15 9l-6 6M9 9l6 6" />
      </svg>
    ),
  },
};

export const Callout = ({
  variant = 'info',
  title,
  description,
  action = null,
  className = '',
}) => {
  const v = VARIANTS[variant] || VARIANTS.info;
  return (
    <div
      role={variant === 'danger' || variant === 'warning' ? 'alert' : 'status'}
      className={`flex items-start gap-3 p-4 rounded-xl border text-sm ${v.classes} ${className}`}
    >
      <span className="shrink-0 mt-0.5">{v.icon}</span>
      <div className="flex-1 min-w-0">
        {title && <p className="font-semibold leading-5">{title}</p>}
        {description && (
          <p className="mt-1 text-xs opacity-90 leading-relaxed">{description}</p>
        )}
        {action && <div className="mt-3">{action}</div>}
      </div>
    </div>
  );
};
