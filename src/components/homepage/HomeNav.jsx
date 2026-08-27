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
    { label: 'Features', href: '#features' },
    { label: 'How It Works', href: '#how-it-works' },
    { label: 'Network', href: '#network' },
    { label: 'Trust & Safety', href: '#trust' },
    { label: 'Impact', href: '#impact' },
    { label: 'FAQ', href: '#faq' },
  ];

  const handleNavClick = (e, href) => {
    e.preventDefault();
    setMobileMenuOpen(false);
    const targetElement = document.querySelector(href);
    if (targetElement) {
      targetElement.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <header
      className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${
        isScrolled
          ? 'home-nav-scrolled backdrop-blur-md border-b border-white/10 shadow-lg shadow-black/40 py-3.5'
          : 'bg-transparent py-5'
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between">
          {/* Brand Mark & Name */}
          <Link
            to="/"
            className="flex items-center space-x-3 group focus:outline-none focus:ring-2 focus:ring-[#C8102E] rounded-lg p-1"
            aria-label="LifeLink Home"
          >
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#E21A3A] to-[#990B22] p-0.5 shadow-md shadow-[#C8102E]/30 flex items-center justify-center group-hover:scale-105 transition-transform">
              <svg viewBox="0 0 24 24" fill="none" className="w-5 h-5 text-white" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 2C6.5 7.5 4 11.5 4 15a8 8 0 0 0 16 0c0-3.5-2.5-7.5-8-13z" fill="currentColor" fillOpacity="0.25" />
                <path d="M12 2C6.5 7.5 4 11.5 4 15a8 8 0 0 0 16 0c0-3.5-2.5-7.5-8-13z" />
                <path d="M12 9v6m-3-3h6" stroke="white" strokeWidth="2" strokeLinecap="round" />
              </svg>
            </div>
            <div className="flex flex-col">
              <span className="text-xl font-bold tracking-tight text-white flex items-center gap-1 homepage-heading nav-brand-text">
                Life<span className="text-[#E21A3A]">Link</span>
              </span>
              <span className="text-[10px] tracking-wider uppercase text-[#7F878F] font-semibold -mt-1 nav-brand-sub">
                Blood Network
              </span>
            </div>
          </Link>

          {/* Desktop Navigation Links */}
          <nav className="hidden md:flex items-center space-x-1 lg:space-x-2 bg-[#14171A]/70 px-4 py-1.5 rounded-full border border-white/5 shadow-inner nav-links-pill">
            {navLinks.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={(e) => handleNavClick(e, link.href)}
                className="text-sm font-medium text-[#C8CDD2] hover:text-white px-3 py-1.5 rounded-full hover:bg-white/5 transition-colors focus:outline-none focus:ring-2 focus:ring-[#C8102E] nav-link-item"
              >
                {link.label}
              </a>
            ))}
          </nav>

          {/* Desktop Auth CTAs & Theme Toggle */}
          {/* Exact order: [ LOGO ] → [ NAVIGATION ] → [ THEME TOGGLE ] → [ LOGIN ] */}
          <div className="hidden md:flex items-center space-x-3">
            {/* Theme Toggle directly beside Login */}
            <ThemeToggle />

            {isLoggedIn ? (
              <div className="flex items-center space-x-3">
                {userProfile?.name && (
                  <span className="text-xs text-[#C8CDD2] max-w-[140px] truncate">
                    Hi, <span className="font-semibold text-white">{userProfile.name}</span>
                  </span>
                )}
                <button
                  onClick={handleDashboard}
                  className="px-4 py-2 text-sm font-semibold rounded-lg bg-gradient-to-r from-[#C8102E] to-[#E21A3A] text-white hover:brightness-110 shadow-md shadow-[#C8102E]/30 transition-all focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-[#070708] focus:ring-[#C8102E]"
                >
                  Go to Dashboard
                </button>
                <button
                  onClick={handleSignOut}
                  className="px-3 py-2 text-sm font-semibold text-[#C8CDD2] hover:text-white hover:bg-white/5 rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-white/20"
                >
                  Logout
                </button>
              </div>
            ) : (
              <>
                <Link
                  to="/login"
                  className="px-4 py-2 text-sm font-semibold text-[#C8CDD2] hover:text-white hover:bg-white/5 rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-[#C8102E] nav-login-link"
                >
                  Login
                </Link>
                <Link
                  to="/register"
                  className="px-4 py-2 text-sm font-semibold rounded-lg bg-gradient-to-r from-[#C8102E] to-[#E21A3A] text-white hover:brightness-110 shadow-md shadow-[#C8102E]/25 transition-all focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-[#070708] focus:ring-[#C8102E]"
                >
                  Register
                </Link>
              </>
            )}
          </div>

          {/* Mobile Header: Theme Toggle + Hamburger Button (>=44px touch target) */}
          <div className="flex md:hidden items-center space-x-2">
            <ThemeToggle />
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="w-11 h-11 flex items-center justify-center rounded-lg bg-[#14171A] border border-white/10 text-[#C8CDD2] hover:text-white focus:outline-none focus:ring-2 focus:ring-[#C8102E] mobile-hamburger-btn"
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
        <div className="md:hidden bg-[#0D1013]/95 backdrop-blur-xl border-b border-white/10 px-4 pt-3 pb-6 animate-in slide-in-from-top-2 duration-200">
          <nav className="flex flex-col space-y-1">
            {navLinks.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={(e) => handleNavClick(e, link.href)}
                className="text-base font-medium text-[#C8CDD2] hover:text-white py-2.5 px-3 rounded-lg hover:bg-white/5 transition-colors"
              >
                {link.label}
              </a>
            ))}
          </nav>

          <div className="pt-4 mt-3 border-t border-white/10 flex flex-col space-y-2">
            {isLoggedIn ? (
              <>
                <button
                  onClick={() => {
                    setMobileMenuOpen(false);
                    handleDashboard();
                  }}
                  className="w-full py-3 text-center text-sm font-semibold rounded-lg bg-gradient-to-r from-[#C8102E] to-[#E21A3A] text-white shadow-md"
                >
                  Go to Dashboard
                </button>
                <button
                  onClick={() => {
                    setMobileMenuOpen(false);
                    handleSignOut();
                  }}
                  className="w-full py-2.5 text-center text-sm font-semibold text-[#C8CDD2] hover:text-white bg-[#14171A] border border-white/10 rounded-lg"
                >
                  Logout
                </button>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  onClick={() => setMobileMenuOpen(false)}
                  className="w-full py-2.5 text-center text-sm font-semibold text-[#C8CDD2] hover:text-white bg-[#14171A] border border-white/10 rounded-lg"
                >
                  Login
                </Link>
                <Link
                  to="/register"
                  onClick={() => setMobileMenuOpen(false)}
                  className="w-full py-2.5 text-center text-sm font-semibold rounded-lg bg-gradient-to-r from-[#C8102E] to-[#E21A3A] text-white shadow-md"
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
