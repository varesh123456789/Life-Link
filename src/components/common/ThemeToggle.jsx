import { useRef, useCallback } from 'react';
import { useTheme } from '../../context/ThemeContext';

/**
 * AnimatedThemeToggler / ThemeToggle
 *
 * Implements a pure React and CSS animated theme toggle with:
 * 1. Single source of truth via existing ThemeContext & useTheme()
 * 2. Circular expanding ripple using the native View Transitions API
 * 3. Graceful instant fallback for browsers lacking View Transitions or prefers-reduced-motion
 * 4. Smooth 60fps GPU-accelerated rotation & scaling animations between Sun & Moon icons
 * 5. Full adherence to LifeLink design tokens, touch targets, and accessibility requirements
 * 6. Zero additional npm dependencies (no framer-motion, no lucide-react)
 */
export const ThemeToggle = ({ className = '', ...props }) => {
  const { theme, toggleTheme, isDark } = useTheme();
  const buttonRef = useRef(null);
  const isTransitioningRef = useRef(false);

  const handleToggle = useCallback(
    async (event) => {
      // Prevent overlapping or rapid double triggers
      if (isTransitioningRef.current) return;

      // Check user motion preferences
      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      // Fallback: If View Transitions API is unsupported or user prefers reduced motion
      if (!document.startViewTransition || prefersReducedMotion) {
        toggleTheme();
        return;
      }

      isTransitioningRef.current = true;

      // Calculate origin coordinates from button bounding rect
      const rect = buttonRef.current?.getBoundingClientRect();
      const centerX = rect
        ? rect.left + rect.width / 2
        : (event?.clientX ?? window.innerWidth / 2);
      const centerY = rect
        ? rect.top + rect.height / 2
        : (event?.clientY ?? window.innerHeight / 2);

      // Max Euclidean distance to the farthest viewport corner
      const maxDistance = Math.hypot(
        Math.max(centerX, window.innerWidth - centerX),
        Math.max(centerY, window.innerHeight - centerY)
      );

      // Pass coordinates to CSS custom properties on documentElement for 60fps GPU compositor animation
      document.documentElement.style.setProperty('--ripple-x', `${Math.round(centerX)}px`);
      document.documentElement.style.setProperty('--ripple-y', `${Math.round(centerY)}px`);
      document.documentElement.style.setProperty('--ripple-r', `${Math.ceil(maxDistance)}px`);
      document.documentElement.classList.add('theme-transitioning');

      try {
        const nextTheme = isDark ? 'light' : 'dark';
        const transition = document.startViewTransition(() => {
          document.documentElement.setAttribute('data-theme', nextTheme);
          document.documentElement.classList.toggle('dark', nextTheme === 'dark');
          toggleTheme();
        });

        await transition.finished;
      } catch (err) {
        // If transition is aborted (e.g. user navigation), state is already cleanly committed
      } finally {
        document.documentElement.classList.remove('theme-transitioning');
        isTransitioningRef.current = false;
      }
    },
    [toggleTheme]
  );

  return (
    <button
      ref={buttonRef}
      type="button"
      data-testid="theme-toggle"
      onClick={handleToggle}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      className={`relative inline-flex items-center justify-center w-11 h-11 shrink-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-secondary)] hover:border-[var(--border-medium)] transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-canvas)] cursor-pointer select-none app-press ${className}`}
      {...props}
    >
      <span className="relative w-5 h-5 flex items-center justify-center pointer-events-none">
        {/* Sun Icon — visible in Dark mode (click to switch to Light) */}
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={`w-5 h-5 absolute inset-0 transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.4,0,0.2,1)] motion-reduce:transition-none ${
            isDark
              ? 'rotate-0 scale-100 opacity-100 text-[var(--text-primary)]'
              : 'rotate-90 scale-0 opacity-0 text-[var(--text-secondary)]'
          }`}
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2" />
          <path d="M12 20v2" />
          <path d="m4.93 4.93 1.41 1.41" />
          <path d="m17.66 17.66 1.41 1.41" />
          <path d="M2 12h2" />
          <path d="M20 12h2" />
          <path d="m6.34 17.66-1.41 1.41" />
          <path d="m19.07 4.93-1.41 1.41" />
        </svg>

        {/* Moon Icon — visible in Light mode (click to switch to Dark) */}
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={`w-5 h-5 absolute inset-0 transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.4,0,0.2,1)] motion-reduce:transition-none ${
            isDark
              ? '-rotate-90 scale-0 opacity-0 text-[var(--text-secondary)]'
              : 'rotate-0 scale-100 opacity-100 text-[var(--text-primary)]'
          }`}
          aria-hidden="true"
        >
          <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
        </svg>
      </span>
    </button>
  );
};

// Direct alias for drop-in compatibility with 21st.dev naming
export const AnimatedThemeToggler = ThemeToggle;

export default ThemeToggle;
