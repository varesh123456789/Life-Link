const jitter = (i) => {
  const value = Math.sin(i + 1) * 10_000;
  return value - Math.floor(value);
};

const PATH_PRESETS = {
  auth: {
    wrapperClass: 'opacity-70',
    minWidth: 0.5,
    widthStep: 0.03,
    minOpacity: 0.14,
    opacityStep: 0.022,
    maxOpacity: 0.9,
    baseDuration: 20,
    durationSpread: 10,
  },
  ambient: {
    wrapperClass: 'lifelink-ambient-paths',
    minWidth: 0.4,
    widthStep: 0.02,
    minOpacity: 0.14,
    opacityStep: 0.02,
    maxOpacity: 0.85,
    baseDuration: 28,
    durationSpread: 14,
  },
};

/**
 * Animated crimson Bezier path layer rendered inside SVG viewBox 696x420.
 * Shared across full-contrast auth screens ('auth') and ultra-subtle homepage wallpaper ('ambient').
 */
export const FloatingPaths = ({ position, variant = 'auth' }) => {
  const preset = PATH_PRESETS[variant] || PATH_PRESETS.auth;

  const paths = Array.from({ length: 36 }, (_, i) => ({
    id: i,
    d: `M-${380 - i * 5 * position} -${189 + i * 6}C-${
      380 - i * 5 * position
    } -${189 + i * 6} -${312 - i * 5 * position} ${216 - i * 6} ${
      152 - i * 5 * position
    } ${343 - i * 6}C${616 - i * 5 * position} ${470 - i * 6} ${
      684 - i * 5 * position
    } ${875 - i * 6} ${684 - i * 5 * position} ${875 - i * 6}`,
    width: preset.minWidth + i * preset.widthStep,
    duration: preset.baseDuration + jitter(i) * preset.durationSpread,
    delay: -(jitter(i + 7) * 12).toFixed(2),
  }));

  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden="true">
      <svg
        className="h-full w-full text-[var(--color-primary)]"
        fill="none"
        viewBox="0 0 696 420"
        preserveAspectRatio="xMidYMid slice"
      >
        {paths.map((path) => (
          <path
            key={path.id}
            d={path.d}
            pathLength={1}
            stroke="currentColor"
            className={`lifelink-flow-path ${preset.wrapperClass}`}
            strokeOpacity={Math.min(
              preset.maxOpacity,
              preset.minOpacity + path.id * preset.opacityStep
            )}
            strokeWidth={path.width}
            strokeLinecap="round"
            style={{
              animationDuration: `${path.duration.toFixed(2)}s`,
              animationDelay: `${path.delay}s`,
            }}
          />
        ))}
      </svg>
    </div>
  );
};

/**
 * Full-viewport fixed backdrop pairing mirrored FloatingPaths layers with a bottom canvas fade.
 */
export const FloatingPathsBackdrop = ({
  variant = 'auth',
  fadeStart = variant === 'auth' ? '45%' : '82%',
  className = '',
}) => (
  <div
    className={`pointer-events-none fixed inset-0 z-0 overflow-hidden ${className}`}
    aria-hidden="true"
  >
    <FloatingPaths position={1} variant={variant} />
    <FloatingPaths position={-1} variant={variant} />
    <div
      className="absolute inset-0"
      style={{
        background: `linear-gradient(to bottom, transparent ${fadeStart}, var(--bg-canvas) 100%)`,
      }}
    />
  </div>
);
