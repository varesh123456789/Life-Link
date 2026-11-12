import { useState, useEffect } from 'react';

/**
 * BackToTop - Floating button that appears after scrolling down 300px.
 * Smoothly scrolls to top when clicked. Uses the brand token so it
 * automatically follows the active theme.
 */
export const BackToTop = () => {
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    const toggleVisibility = () => {
      if (window.pageYOffset > 300) setIsVisible(true);
      else setIsVisible(false);
    };

    window.addEventListener('scroll', toggleVisibility);
    return () => window.removeEventListener('scroll', toggleVisibility);
  }, []);

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (!isVisible) return null;

  return (
    <button
      onClick={scrollToTop}
      className="fixed bottom-24 right-6 md:bottom-28 md:right-8 z-40 w-11 h-11 flex items-center justify-center rounded-full bg-[var(--color-primary)] text-white shadow-lg hover:shadow-xl hover:scale-110 focus:outline-none focus-ring-brand transition-all duration-200 animate-in fade-in slide-in-from-bottom-4"
      aria-label="Scroll to top"
      title="Back to top"
    >
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
        <path strokeLinecap="round" strokeLinejoin="round" d="M5 10l7-7m0 0l7 7m-7-7v18" />
      </svg>
    </button>
  );
};
