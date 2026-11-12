import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useHomeNav } from './useHomeNav';
import { ThemeToggle } from '../common/ThemeToggle';

export const HomeNav = () => {
  const [isScrolled, setIsScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { isLoggedIn, userProfile, handleDashboard, handleSignOut } = useHomeNav();

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 20);
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Close mobile menu on escape key
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const navLinks = [
    { label: 'Services', href: '#services' },
    { label: 'Blood Banks', href: '#blood-bank-directory' },
    { label: 'Blood Compatibility', href: '#blood-compatibility' },
    { label: 'Trust & Safety', href: '#trust' },
    { label: 'FAQ', href: '#faq' },
  ];

  const handleNavClick = (e, href) => {
    e.preventDefault();
    setMobileMenuOpen(false);
    const targetElement = document.querySelector(href);
    if (targetElement) {
      targetElement.scrollIntoView({ behavior: 'smooth' });
    } else {
      window.location.href = '/' + href;
    }
  };

  return (
    <header
      className={`fixed top-0 left-0 right-0 z-50 transition-all duration-200 ${
        isScrolled
          ? 'backdrop-blur-md border-b border-[var(--border-subtle)] py-3'
          : 'bg-transparent py-4 sm:py-5'
      }`}
      style={isScrolled ? { backgroundColor: 'color-mix(in srgb, var(--bg-surface) 88%, transparent)' } : undefined}
    >
      <div className="max-w-content-fluid mx-auto">
        <div className="flex items-center justify-between">
          {/* Brand Mark & Name */}
          <Link
            to="/"
            className="flex items-center space-x-3 group focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] rounded-lg p-1"
            aria-label="LifeLink Home"
          >
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#B91C1C] to-[#7F1D1D] p-0.5 flex items-center justify-center group-hover:scale-105 transition-transform">
              <svg viewBox="0 0 24 24" fill="none" className="w-5 h-5 text-white" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 2C6.5 7.5 4 11.5 4 15a8 8 0 0 0 16 0c0-3.5-2.5-7.5-8-13z" fill="currentColor" fillOpacity="0.25" />
                <path d="M12 2C6.5 7.5 4 11.5 4 15a8 8 0 0 0 16 0c0-3.5-2.5-7.5-8-13z" />
                <path d="M12 9v6m-3-3h6" stroke="white" strokeWidth="2" strokeLinecap="round" />
              </svg>
            </div>
            <div className="flex flex-col">
              <span className="text-xl font-bold tracking-tight text-[var(--text-primary)] flex items-center gap-1">
                Life<span className="text-[var(--color-primary)]">Link</span>
              </span>
              <span className="text-[10px] tracking-wider uppercase text-[var(--text-muted)] font-semibold -mt-1">
                Blood Network
              </span>
            </div>
          </Link>

          {/* Desktop Navigation Links */}
          <nav className="hidden md:flex items-center space-x-1 lg:space-x-2 px-2 py-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
            {navLinks.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={(e) => handleNavClick(e, link.href)}
                className="text-xs lg:text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] px-3 py-1.5 rounded-full hover:bg-[var(--bg-surface-secondary)] transition-colors focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]"
              >
                {link.label}
              </a>
            ))}
          </nav>

          {/* Desktop Auth CTAs & Theme Toggle */}
          <div className="hidden md:flex items-center space-x-3">
            {isLoggedIn ? (
              <div className="flex items-center space-x-3">
                {userProfile?.name && (
                  <span className="text-xs text-[var(--text-secondary)] max-w-[140px] truncate">
                    Hi, <span className="font-semibold text-[var(--text-primary)]">{userProfile.name}</span>
                  </span>
                )}
                <button
                  type="button"
                  onClick={handleDashboard}
                  className="px-4 py-2 text-xs lg:text-sm font-semibold rounded-md bg-[var(--color-primary)] text-[var(--text-inverse)] hover:bg-[var(--color-primary-hover)] transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-[var(--bg-surface)] focus:ring-[var(--color-primary)] cursor-pointer"
                >
                  Dashboard
                </button>
                <ThemeToggle />
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="px-3 py-2 text-xs lg:text-sm font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-secondary)] rounded-md transition-colors focus:outline-none focus:ring-2 focus:ring-[var(--border-medium)] cursor-pointer"
                >
                  Logout
                </button>
              </div>
            ) : (
              <div className="flex items-center space-x-3">
                <ThemeToggle />
                <Link
                  to="/login"
                  className="px-3.5 py-2 text-xs lg:text-sm font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-secondary)] rounded-md transition-colors focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]"
                >
                  Login
                </Link>
                <Link
                  to="/register"
                  className="px-4 py-2 text-xs lg:text-sm font-semibold rounded-md bg-[var(--color-primary)] text-[var(--text-inverse)] hover:bg-[var(--color-primary-hover)] transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-[var(--bg-surface)] focus:ring-[var(--color-primary)]"
                >
                  Register
                </Link>
              </div>
            )}
          </div>

          {/* Mobile Header: Theme Toggle + Hamburger Button (>=44px touch target) */}
          <div className="flex md:hidden items-center space-x-2">
            <ThemeToggle />
            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="w-11 h-11 flex items-center justify-center rounded-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] cursor-pointer"
              aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? (
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                </svg>
              ) : (
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6h16M4 12h16M4 18h16" />
                </svg>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Drawer Navigation */}
      {mobileMenuOpen && (
        <div className="md:hidden bg-[var(--bg-surface)] border-b border-[var(--border-subtle)] px-4 pt-3 pb-6">
          <nav className="flex flex-col space-y-1">
            {navLinks.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={(e) => handleNavClick(e, link.href)}
                className="text-base font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] py-2.5 px-3 rounded-md hover:bg-[var(--bg-surface-secondary)] transition-colors"
              >
                {link.label}
              </a>
            ))}
          </nav>

          <div className="pt-4 mt-3 border-t border-[var(--border-subtle)] flex flex-col space-y-2">
            {isLoggedIn ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    handleDashboard();
                  }}
                  className="w-full py-3 text-center text-sm font-semibold rounded-md bg-[var(--color-primary)] text-[var(--text-inverse)] cursor-pointer"
                >
                  Go to Dashboard
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    handleSignOut();
                  }}
                  className="w-full py-2.5 text-center text-sm font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] bg-[var(--bg-surface-secondary)] border border-[var(--border-subtle)] rounded-md cursor-pointer"
                >
                  Logout
                </button>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  onClick={() => setMobileMenuOpen(false)}
                  className="w-full py-2.5 text-center text-sm font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] bg-[var(--bg-surface-secondary)] border border-[var(--border-subtle)] rounded-md"
                >
                  Login
                </Link>
                <Link
                  to="/register"
                  onClick={() => setMobileMenuOpen(false)}
                  className="w-full py-2.5 text-center text-sm font-semibold rounded-md bg-[var(--color-primary)] text-[var(--text-inverse)]"
                >
                  Register
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
};
