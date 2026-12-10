import { Link } from 'react-router-dom';
import { useHomeNav } from './useHomeNav';
import { usePwaInstall } from '../../hooks/usePwaInstall';
import { HeartPulseIcon } from '../ui/heart-pulse';

// Toggle to show/hide the Developer attribution & profile links row in the footer
const SHOW_DEVELOPER_SECTION = true;

// Centralized Developer Profile Links
const DEVELOPER_LINKS = [
  {
    name: 'GitHub',
    label: 'GitHub Profile',
    href: 'https://github.com/varesh123456789',
    isExternal: true,
    icon: (
      <svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true">
        <path fillRule="evenodd" clipRule="evenodd" d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z" />
      </svg>
    ),
  },
  {
    name: 'LinkedIn',
    label: 'LinkedIn Profile',
    href: 'https://www.linkedin.com/in/vareshdongre/',
    isExternal: true,
    icon: (
      <svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true">
        <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.46 10.9h2.77v8.37H6.46v-8.37M7.84 6.2a1.62 1.62 0 0 0-1.63 1.62c0 .9.73 1.63 1.63 1.63.9 0 1.63-.73 1.63-1.63A1.62 1.62 0 0 0 7.84 6.2z"/>
      </svg>
    ),
  },
  {
    name: 'Gmail',
    label: 'Email via Gmail',
    href: 'https://mail.google.com/mail/?view=cm&fs=1&to=vareshdongre45@gmail.com',
    mobileHref: 'mailto:vareshdongre45@gmail.com?subject=LifeLink%20Support',
    isExternal: true,
    icon: (
      <svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true">
        <path d="M20 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 4.25-8 5-8-5V6l8 5 8-5v2.25z"/>
      </svg>
    ),
  },
];

export const HomeFooter = () => {
  const { isLoggedIn, handleDashboard, handleSignOut } = useHomeNav();
  const { isInstallable, installApp } = usePwaInstall();
  const isMobileDevice =
    typeof navigator !== 'undefined' &&
    /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);

  const scrollToAnchor = (e, id) => {
    e.preventDefault();
    const elem = document.querySelector(id);
    if (elem) {
      elem.scrollIntoView({ behavior: 'smooth' });
    } else {
      window.location.href = '/' + id;
    }
  };

  return (
    <footer className="relative bg-[var(--bg-surface-sunken)] text-[var(--text-secondary)] border-t border-[var(--border-subtle)] pt-16 pb-36 sm:pb-16">
      <div className="max-w-content-fluid mx-auto">

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-10 pb-12 border-b border-[var(--border-subtle)]">

          {/* Col 1 & 2: Brand & Mission */}
          <div className="lg:col-span-2 space-y-4">
            <Link to="/" className="inline-flex items-center gap-2.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] rounded-lg">
              <div className="w-8 h-8 rounded-lg bg-[var(--color-primary)] flex items-center justify-center">
                <HeartPulseIcon size={18} className="text-white" />
              </div>
              <span className="text-lg font-semibold tracking-tight text-[var(--text-primary)]">
                LifeLink
              </span>
            </Link>

            <p className="text-sm text-[var(--text-muted)] max-w-sm leading-relaxed">
              Connecting blood. Connecting lives. A verified public healthcare coordination platform for donors, patients, and accredited blood centers.
            </p>

            <div className="text-xs text-[var(--text-muted)] tabular-nums">
              <span className="text-[var(--color-success)]">●</span> 6,552 blood banks catalogued across India.
            </div>
          </div>

          {/* Col 3: Navigation */}
          <div>
            <h4 className="text-xs font-semibold text-[var(--text-primary)] mb-4">
              Explore services
            </h4>
            <ul className="space-y-2.5 text-sm">
              <li>
                <a
                  href="#services"
                  onClick={(e) => scrollToAnchor(e, '#services')}
                  className="text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
                >
                  Core Services
                </a>
              </li>
              <li>
                <a
                  href="#blood-bank-directory"
                  onClick={(e) => scrollToAnchor(e, '#blood-bank-directory')}
                  className="text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
                >
                  Blood Bank Directory
                </a>
              </li>
              <li>
                <a
                  href="#blood-compatibility"
                  onClick={(e) => scrollToAnchor(e, '#blood-compatibility')}
                  className="text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
                >
                  Blood Compatibility
                </a>
              </li>
            </ul>
          </div>

          {/* Col 4: Trust & Support */}
          <div>
            <h4 className="text-xs font-semibold text-[var(--text-primary)] mb-4">
              Trust and guidance
            </h4>
            <ul className="space-y-2.5 text-sm">
              <li>
                <a
                  href="#trust"
                  onClick={(e) => scrollToAnchor(e, '#trust')}
                  className="text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
                >
                  Security & RLS
                </a>
              </li>
              <li>
                <a
                  href="#faq"
                  onClick={(e) => scrollToAnchor(e, '#faq')}
                  className="text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
                >
                  Frequently Asked Questions
                </a>
              </li>
              <li>
                <Link to="/blood-camps" className="text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors">
                  Donation Camps & Drives
                </Link>
              </li>
            </ul>
          </div>

          {/* Col 5: Account Access */}
          <div>
            <h4 className="text-xs font-semibold text-[var(--text-primary)] mb-4">
              Account access
            </h4>
            <div className="flex flex-col space-y-2">
              {isLoggedIn ? (
                <>
                  <button
                    type="button"
                    onClick={handleDashboard}
                    className="w-full min-h-[44px] py-2 px-3 inline-flex items-center justify-center text-xs font-semibold rounded-md bg-[var(--color-primary)] text-[var(--text-inverse)] hover:bg-[var(--color-primary-hover)] transition-colors cursor-pointer"
                  >
                    My Dashboard
                  </button>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="w-full min-h-[44px] py-2 px-3 inline-flex items-center justify-center text-xs font-semibold rounded-md bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-subtle)] transition-colors cursor-pointer"
                  >
                    Logout
                  </button>
                </>
              ) : (
                <>
                  <Link
                    to="/register"
                    className="w-full min-h-[44px] py-2 px-3 inline-flex items-center justify-center text-xs font-semibold rounded-md bg-[var(--color-primary)] text-[var(--text-inverse)] hover:bg-[var(--color-primary-hover)] transition-colors"
                  >
                    Register Now
                  </Link>
                  <Link
                    to="/login"
                    className="w-full min-h-[44px] py-2 px-3 inline-flex items-center justify-center text-xs font-semibold rounded-md bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-subtle)] transition-colors"
                  >
                    Member Login
                  </Link>
                </>
              )}
            </div>
          </div>

        </div>

        {/* Connect with the Developer */}
        {(SHOW_DEVELOPER_SECTION || isInstallable) && (
          <div className="py-6 border-b border-[var(--border-subtle)] flex flex-col sm:flex-row items-center justify-between gap-4">
            {SHOW_DEVELOPER_SECTION ? (
              <div className="flex items-center gap-2 text-center sm:text-left flex-wrap justify-center sm:justify-start">
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  Contact developer
                </span>
                <span className="inline-block w-1.5 h-1.5 rounded-full bg-[var(--color-primary)] opacity-80" />
                <span className="text-xs font-medium text-[var(--text-primary)]">
                  Varesh Dongre
                </span>
              </div>
            ) : (
              <div />
            )}

            <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3">
              {isInstallable && (
                <button
                  type="button"
                  onClick={installApp}
                  className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-lg text-xs font-medium text-white bg-[var(--color-primary)] hover:bg-[#B91C1C] transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/40"
                >
                  <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                    <path d="M12 3v12m0 0l-4-4m4 4l4-4M4 17v2a2 2 0 002 2h12a2 2 0 002-2v-2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  <span>Install LifeLink</span>
                </button>
              )}
              {SHOW_DEVELOPER_SECTION && DEVELOPER_LINKS.map((link) => {
                const useMobileHref = isMobileDevice && Boolean(link.mobileHref);
                const resolvedHref = useMobileHref ? link.mobileHref : link.href;
                const openInNewTab = link.isExternal && !useMobileHref;
                return (
                  <a
                    key={link.name}
                    href={resolvedHref}
                    {...(openInNewTab ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                    aria-label={link.label}
                    className="inline-flex items-center gap-2 min-h-[44px] px-3.5 py-2 rounded-lg text-xs font-medium text-[var(--text-secondary)] bg-[var(--bg-surface)] hover:text-[var(--text-primary)] border border-[var(--border-subtle)] hover:border-[var(--color-primary)] transition-colors duration-200 group focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/40"
                  >
                    <span className="w-4 h-4 flex items-center justify-center text-[var(--text-muted)] group-hover:text-[var(--color-primary)] transition-colors">
                      {link.icon}
                    </span>
                    <span>{link.name}</span>
                    {openInNewTab && (
                      <svg
                        className="w-3 h-3 text-[var(--text-muted)] opacity-60 group-hover:opacity-100 group-hover:text-[var(--color-primary)] transition-colors"
                        viewBox="0 0 12 12"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        aria-hidden="true"
                      >
                        <path d="M3.5 8.5L8.5 3.5M8.5 3.5H4.5M8.5 3.5V7.5" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    )}
                  </a>
                );
              })}
            </div>
          </div>
        )}

        {/* Footer Bottom Bar */}
        <div className="pt-8 flex flex-col sm:flex-row items-center justify-between text-xs text-[var(--text-muted)] gap-4 text-center sm:text-left">
          <p>© 2026 LifeLink. All rights reserved.</p>
          <div className="flex flex-wrap items-center justify-center sm:justify-end gap-x-4 gap-y-1 text-[11px] text-[var(--text-muted)]">
            <span>Strictly voluntary &amp; non-commercial public health initiative.</span>
            <span className="hidden sm:inline text-[var(--border-subtle)]">·</span>
            <Link to="/privacy" className="inline-flex items-center min-h-[32px] px-1 hover:text-[var(--text-primary)] transition-colors whitespace-nowrap">
              Privacy Policy
            </Link>
            <span className="text-[var(--border-subtle)]">·</span>
            <Link to="/terms" className="inline-flex items-center min-h-[32px] px-1 hover:text-[var(--text-primary)] transition-colors whitespace-nowrap">
              Terms &amp; Conditions
            </Link>
          </div>
        </div>

      </div>
    </footer>
  );
};
