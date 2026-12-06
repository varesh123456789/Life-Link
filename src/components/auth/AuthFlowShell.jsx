import { Link } from 'react-router-dom';
import { ThemeToggle } from '../common/ThemeToggle';
import { FloatingPaths, FloatingPathsBackdrop } from '../common/FloatingPaths';

export { FloatingPaths };

/**
 * Shared full-bleed animated auth backdrop used on Login and Registration screens.
 */
export const AuthFlowShell = ({ children }) => (
  <section className="relative min-h-screen flex flex-col justify-between overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)] transition-colors duration-200">
    {/* Full-bleed Flowing Red Paths Canvas flowing behind centered auth panel */}
    <FloatingPathsBackdrop variant="auth" fadeStart="45%" />

    {/* Unified Header */}
    <header className="relative z-10 p-4 sm:p-6 flex items-center justify-between w-full">
      <Link
        to="/"
        className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-2 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] rounded-lg hover:bg-[var(--bg-surface-hover)] transition-colors"
      >
        <svg viewBox="0 0 24 24" fill="none" className="w-4 h-4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="m15 18-6-6 6-6" />
        </svg>
        <span>Home</span>
      </Link>
      <ThemeToggle />
    </header>

    {/* Centered Foreground Slot */}
    <main className="relative z-10 flex-1 flex items-center justify-center px-4 py-8">
      {children}
    </main>

    <footer className="relative z-10 py-4 text-center text-xs text-[var(--text-muted)]">
      © {new Date().getFullYear()} LifeLink. National Emergency Blood Donation Network.
    </footer>
  </section>
);
