import { useState, useEffect } from 'react';
import { useLocation } from '../../context/LocationContext';

const LOCATION_PROMPT_KEY = 'lifelink_location_dismissed';

const POPULAR_CITIES = [
  'Delhi',
  'Mumbai',
  'Bangalore',
  'Pune',
  'Hyderabad',
  'Chennai',
  'Kolkata',
];

export const LocationPrompt = () => {
  const { location, isLocating, locationError, requestLocation, setManualLocation } = useLocation();
  const [isVisible, setIsVisible] = useState(false);
  const [showCityPicker, setShowCityPicker] = useState(false);

  useEffect(() => {
    // If location is already known or user previously dismissed, do not show
    if (location) {
      setIsVisible(false);
      return;
    }

    try {
      const dismissed = localStorage.getItem(LOCATION_PROMPT_KEY);
      if (!dismissed) {
        // Show 2 seconds after page load for non-intrusive appearance
        const timer = setTimeout(() => {
          setIsVisible(true);
        }, 2200);
        return () => clearTimeout(timer);
      }
    } catch (_) {
      // Fallback
    }
  }, [location]);

  const handleDismiss = () => {
    try {
      localStorage.setItem(LOCATION_PROMPT_KEY, 'true');
    } catch (_) {}
    setIsVisible(false);
  };

  const handleRequest = async () => {
    const loc = await requestLocation();
    if (loc) {
      setIsVisible(false);
    }
  };

  const handleSelectCity = async (cityName) => {
    try {
      // Resolve city coordinates against local registry
      const res = await fetch('/data/blood_banks.json');
      if (res.ok) {
        const data = await res.json();
        const banks = data.bloodBanks || [];
        const isValidCoord = (b) => {
          const lat = parseFloat(b?.lat);
          const lng = parseFloat(b?.lng);
          return (
            !Number.isNaN(lat) &&
            !Number.isNaN(lng) &&
            Math.abs(lat - lng) >= 0.01 &&
            lat >= 6.5 &&
            lat <= 37.5 &&
            lng >= 68.0 &&
            lng <= 97.5
          );
        };
        const candidates = banks.filter(
          (b) =>
            (b.city || '').toLowerCase().includes(cityName.toLowerCase()) ||
            (b.state || '').toLowerCase().includes(cityName.toLowerCase())
        );
        const match = candidates.find(isValidCoord) || candidates[0];
        const valid = isValidCoord(match);

        const locObj = {
          latitude: valid ? parseFloat(match.lat) : null,
          longitude: valid ? parseFloat(match.lng) : null,
          city: cityName,
          state: match?.state || '',
          district: match?.district || '',
          nearestBankName: match?.name || '',
          timestamp: Date.now(),
        };

        setManualLocation(locObj);
      }
    } catch (e) {
      console.warn('City selection failed:', e);
    }
    setIsVisible(false);
  };

  if (!isVisible || location) return null;

  return (
    <aside
      aria-label="Location permission"
      className="fixed bottom-20 right-4 sm:bottom-6 sm:right-6 z-[45] max-w-sm w-[calc(100vw-2rem)] sm:w-96 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl shadow-xl p-4 sm:p-5 backdrop-blur-lg animate-in fade-in slide-in-from-bottom-4 duration-300"
    >
      <div className="flex items-start justify-between gap-3 mb-2">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-[var(--color-primary-light)] text-[var(--color-primary)] flex items-center justify-center shrink-0">
            <svg
              className="w-4 h-4"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
              <circle cx="12" cy="10" r="3" />
            </svg>
          </div>
          <div>
            <h4 className="text-sm font-semibold text-[var(--text-primary)]">
              Find blood centers near you
            </h4>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Enable location for instant distance matching to blood banks and camps.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleDismiss}
          className="text-[var(--text-muted)] hover:text-[var(--text-primary)] p-1 rounded-md transition-colors"
          aria-label="Dismiss location prompt"
        >
          <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
      </div>

      {locationError && (
        <p className="text-[11px] text-[var(--color-error)] mb-3 bg-[var(--bg-surface-secondary)] p-2 rounded-lg">
          {locationError}
        </p>
      )}

      {showCityPicker ? (
        <div className="mt-3 pt-3 border-t border-[var(--border-subtle)]">
          <p className="text-xs font-medium text-[var(--text-secondary)] mb-2">
            Select your city:
          </p>
          <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto">
            {POPULAR_CITIES.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => handleSelectCity(c)}
                className="px-2.5 py-1 text-xs rounded-md bg-[var(--bg-surface-secondary)] hover:bg-[var(--color-primary)] hover:text-white border border-[var(--border-subtle)] text-[var(--text-primary)] transition-colors cursor-pointer"
              >
                {c}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setShowCityPicker(false)}
            className="text-[11px] text-[var(--text-muted)] hover:underline mt-2.5 block"
          >
            ← Back to auto-detect
          </button>
        </div>
      ) : (
        <div className="flex items-center gap-2 mt-3 pt-3 border-t border-[var(--border-subtle)]">
          <button
            type="button"
            onClick={handleRequest}
            disabled={isLocating}
            className="flex-1 py-2 px-3 text-xs font-semibold rounded-lg bg-[var(--color-primary)] text-[var(--text-inverse)] hover:bg-[var(--color-primary-hover)] disabled:opacity-50 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
          >
            {isLocating ? (
              <span>Detecting GPS…</span>
            ) : (
              <span>Use My Location</span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setShowCityPicker(true)}
            className="py-2 px-3 text-xs font-medium rounded-lg bg-[var(--bg-surface-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-subtle)] transition-colors cursor-pointer"
          >
            Choose City
          </button>
        </div>
      )}
    </aside>
  );
};
