import { Link } from 'react-router-dom';
import { useHomeNav } from './useHomeNav';

export const HomeFooter = () => {
  const { isLoggedIn, handleDashboard, handleSignOut } = useHomeNav();

  const scrollToAnchor = (e, id) => {
    e.preventDefault();
    const elem = document.querySelector(id);
    if (elem) {
      elem.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <footer className="bg-[var(--bg-surface-sunken)] text-[var(--text-secondary)] border-t border-[var(--border-subtle)] pt-16 pb-12">
      <div className="max-w-content-fluid mx-auto">

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-10 pb-12 border-b border-[var(--border-subtle)]">

          {/* Col 1 & 2: Brand & Mission */}
          <div className="lg:col-span-2 space-y-4">
            <Link to="/" className="flex items-center space-x-3 group inline-flex focus:outline-none">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#B91C1C] to-[#7F1D1D] p-0.5 flex items-center justify-center">
                <svg viewBox="0 0 24 24" fill="none" className="w-5 h-5 text-white" stroke="currentColor" strokeWidth="2.2">
                  <path d="M12 2C6.5 7.5 4 11.5 4 15a8 8 0 0 0 16 0c0-3.5-2.5-7.5-8-13z" fill="currentColor" fillOpacity="0.25" />
                  <path d="M12 2C6.5 7.5 4 11.5 4 15a8 8 0 0 0 16 0c0-3.5-2.5-7.5-8-13z" />
                  <path d="M12 9v6m-3-3h6" stroke="white" strokeWidth="2" strokeLinecap="round" />
                </svg>
              </div>
              <span className="text-xl font-bold tracking-tight text-[var(--text-primary)]">
                Life<span className="text-[var(--color-primary)]">Link</span>
              </span>
            </Link>

            <p className="text-sm text-[var(--text-muted)] max-w-sm leading-relaxed">
              Connecting blood. Connecting lives. A verified public healthcare coordination platform for donors, patients, and accredited blood centers.
            </p>

            <div className="text-xs text-[var(--text-muted)]">
              <span className="text-[var(--color-success)]">●</span> 4,600+ Blood banks catalogued across India.
            </div>
          </div>

          {/* Col 3: Navigation */}
          <div>
            <h4 className="text-xs font-bold text-[var(--text-primary)] uppercase tracking-wider mb-4">
              Explore Services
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
            <h4 className="text-xs font-bold text-[var(--text-primary)] uppercase tracking-wider mb-4">
              Trust & Guidance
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
                <Link to="/login" className="text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors">
                  Staff / Admin Login
                </Link>
              </li>
            </ul>
          </div>

          {/* Col 5: Account Access */}
          <div>
            <h4 className="text-xs font-bold text-[var(--text-primary)] uppercase tracking-wider mb-4">
              Account Access
            </h4>
            <div className="flex flex-col space-y-2">
              {isLoggedIn ? (
                <>
                  <button
                    type="button"
                    onClick={handleDashboard}
                    className="w-full py-2 px-3 text-center text-xs font-bold rounded-md bg-[var(--color-primary)] text-[var(--text-inverse)] hover:bg-[var(--color-primary-hover)] transition-colors cursor-pointer"
                  >
                    My Dashboard
                  </button>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="w-full py-2 px-3 text-center text-xs font-semibold rounded-md bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-subtle)] transition-colors cursor-pointer"
                  >
                    Logout
                  </button>
                </>
              ) : (
                <>
                  <Link
                    to="/register"
                    className="w-full py-2 px-3 text-center text-xs font-bold rounded-md bg-[var(--color-primary)] text-[var(--text-inverse)] hover:bg-[var(--color-primary-hover)] transition-colors"
                  >
                    Register Now
                  </Link>
                  <Link
                    to="/login"
                    className="w-full py-2 px-3 text-center text-xs font-semibold rounded-md bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-subtle)] transition-colors"
                  >
                    Member Login
                  </Link>
                </>
              )}
            </div>
          </div>

        </div>

        {/* Footer Bottom Bar */}
        <div className="pt-8 flex flex-col sm:flex-row items-center justify-between text-xs text-[var(--text-muted)] gap-4 text-center sm:text-left">
          <p>© 2026 LifeLink. Community Engineering Project (CEP). All rights reserved.</p>
          <div className="flex flex-wrap items-center justify-center sm:justify-end gap-x-4 gap-y-1 text-[11px] text-[var(--text-muted)]">
            <span>Strictly voluntary &amp; non-commercial public health initiative.</span>
            <span className="hidden sm:inline text-[var(--border-subtle)]">·</span>
            <Link to="/privacy" className="hover:text-[var(--text-primary)] transition-colors whitespace-nowrap">
              Privacy Policy
            </Link>
            <span className="text-[var(--border-subtle)]">·</span>
            <Link to="/terms" className="hover:text-[var(--text-primary)] transition-colors whitespace-nowrap">
              Terms &amp; Conditions
            </Link>
          </div>
        </div>

      </div>
    </footer>
  );
};
