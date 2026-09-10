/**
 * Card — surface container with optional header/footer regions.
 *
 * Backward compatible: existing props (title, subtitle, action, children,
 * className, headerClassName) still work. New additive props:
 *   - elevation: 'flat' | 'raised' (default) | 'floating'
 *   - interactive: adds hover-lift + focus ring (for clickable cards)
 *   - padding: 'sm' | 'md' (default) | 'lg' | 'none'
 *   - as: polymorphic element tag (default 'div')
 *
 * Plus compound subcomponents: <Card.Header>, <Card.Body>, <Card.Footer>,
 * <Card.Title>, <Card.Subtitle>, <Card.Action> for power users.
 */
const ELEVATION = {
  flat: 'shadow-none',
  raised: 'shadow-[var(--card-shadow)] hover:shadow-[var(--card-shadow-hover)]',
  floating: 'shadow-[var(--modal-shadow)]',
};

const PADDING = {
  none: '',
  sm: 'p-3 sm:p-4',
  md: 'p-5 sm:p-6',
  lg: 'p-6 sm:p-8',
};

const CardRoot = ({
  title,
  subtitle,
  action,
  children,
  className = '',
  headerClassName = '',
  elevation = 'raised',
  interactive = false,
  padding = 'md',
  as: Tag = 'div',
  ...rest
}) => {
  const interactiveClasses = interactive
    ? 'cursor-pointer transition-transform duration-200 hover:-translate-y-0.5 focus-within:ring-2 focus-within:ring-[var(--color-primary)] focus-within:ring-offset-2 focus-within:ring-offset-[var(--bg-canvas)]'
    : '';

  return (
    <Tag
      className={`rounded-2xl transition-shadow duration-200 border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] ${ELEVATION[elevation] || ELEVATION.raised} ${interactiveClasses} ${className}`}
      {...rest}
    >
      {(title || subtitle || action) && (
        <div className={`flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border-subtle)] ${PADDING[padding] || PADDING.md} ${headerClassName}`}>
          <div className="min-w-0">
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
      <div className={title || subtitle || action ? PADDING[padding] || PADDING.md : ''}>
        {children}
      </div>
    </Tag>
  );
};

// Compound subcomponents for users who want explicit regions
const Header = ({ children, className = '' }) => (
  <div className={`flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border-subtle)] p-5 sm:p-6 ${className}`}>
    {children}
  </div>
);

const Body = ({ children, className = '', padding = 'md' }) => (
  <div className={`${PADDING[padding] || PADDING.md} ${className}`}>{children}</div>
);

const Footer = ({ children, className = '' }) => (
  <div className={`border-t border-[var(--border-subtle)] bg-[var(--bg-surface-sunken)] p-4 sm:p-5 rounded-b-2xl ${className}`}>
    {children}
  </div>
);

const Title = ({ children, className = '' }) => (
  <h2 className={`text-lg sm:text-xl font-bold tracking-tight text-[var(--text-primary)] ${className}`}>
    {children}
  </h2>
);

const Subtitle = ({ children, className = '' }) => (
  <p className={`text-xs text-[var(--text-muted)] mt-0.5 leading-relaxed ${className}`}>
    {children}
  </p>
);

const Action = ({ children, className = '' }) => (
  <div className={`flex-shrink-0 ${className}`}>{children}</div>
);

// Attach subcomponents
export const Card = Object.assign(CardRoot, {
  Header,
  Body,
  Footer,
  Title,
  Subtitle,
  Action,
});
