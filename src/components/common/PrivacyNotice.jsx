import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';

const COOKIE_CONSENT_KEY = 'lifelink-cookie-consent';

/**
 * PrivacyNotice - Non-intrusive privacy/cookie consent notice
 * Remembers user's choice in localStorage
 * (Renamed from CookieBanner to avoid ad-blocker interference)
 */
export const PrivacyNotice = () => {
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    // Check if user has already made a choice
    try {
      const consent = localStorage.getItem(COOKIE_CONSENT_KEY);
      if (!consent) {
        // Show banner after a brief delay for better UX
        const timer = setTimeout(() => {
          setIsVisible(true);
          window.dispatchEvent(new CustomEvent('lifelink-cookie-banner-state', { detail: { open: true } }));
        }, 1000);
        return () => clearTimeout(timer);
      }
    } catch (err) {
      console.warn('Unable to access localStorage for privacy notice:', err);
    }
  }, []);

  const handleAccept = () => {
    try {
      localStorage.setItem(COOKIE_CONSENT_KEY, 'accepted');
      setIsVisible(false);
      window.dispatchEvent(new CustomEvent('lifelink-cookie-banner-state', { detail: { open: false } }));
    } catch (err) {
      console.warn('Unable to save privacy consent:', err);
      setIsVisible(false);
    }
  };

  const handleDecline = () => {
    try {
      localStorage.setItem(COOKIE_CONSENT_KEY, 'declined');
      setIsVisible(false);
      window.dispatchEvent(new CustomEvent('lifelink-cookie-banner-state', { detail: { open: false } }));
    } catch (err) {
      console.warn('Unable to save privacy consent:', err);
      setIsVisible(false);
    }
  };

  if (!isVisible) return null;

  return (
    <div className="fixed bottom-0 left-0 right-0 z-[60] animate-in slide-in-from-bottom-4 duration-500">
      <div className="bg-[var(--bg-navbar)] backdrop-blur-xl border-t border-[var(--border-subtle)] shadow-2xl px-4 sm:px-6 md:px-8">
        <div className="max-w-content-fluid mx-auto py-3.5 sm:py-4">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            {/* Message */}
            <div className="flex-1">
              <p className="text-sm text-[var(--text-primary)] leading-relaxed">
                <span className="font-bold">🍪 We use cookies</span> to enhance your experience. By continuing to use LifeLink, you agree to our use of essential cookies for authentication and preferences.{' '}
                <Link 
                  to="/privacy" 
                  className="underline hover:text-[var(--color-primary)] transition-colors font-medium focus:outline-none focus:ring-1 focus:ring-[var(--color-primary)] rounded"
                >
                  Learn more
                </Link>
              </p>
            </div>

            {/* Actions */}
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <button
                onClick={handleDecline}
                className="flex-1 sm:flex-none px-4 py-2 text-sm font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors focus:outline-none focus:ring-2 focus:ring-[var(--border-medium)] rounded-lg"
              >
                Decline
              </button>
              <button
                onClick={handleAccept}
                className="flex-1 sm:flex-none px-4 py-2 text-sm font-semibold bg-[var(--color-primary)] text-[var(--text-inverse)] rounded-md hover:bg-[var(--color-primary-hover)] transition-colors focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] focus:ring-offset-2"
              >
                Accept
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
