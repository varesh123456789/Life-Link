import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';

const LocationContext = createContext(null);

const STORAGE_KEY = 'lifelink_user_location';

/**
 * Calculates distance between two coordinates in kilometers using Haversine formula
 */
export function haversineDistanceKm(lat1, lon1, lat2, lon2) {
  if (lat1 == null || lon1 == null || lat2 == null || lon2 == null) return null;
  const p1 = typeof lat1 === 'number' ? lat1 : parseFloat(lat1);
  const p2 = typeof lon1 === 'number' ? lon1 : parseFloat(lon1);
  const p3 = typeof lat2 === 'number' ? lat2 : parseFloat(lat2);
  const p4 = typeof lon2 === 'number' ? lon2 : parseFloat(lon2);
  if (isNaN(p1) || isNaN(p2) || isNaN(p3) || isNaN(p4)) return null;

  const R = 6371; // Earth radius in km
  const dLat = ((p3 - p1) * Math.PI) / 180;
  const dLon = ((p4 - p2) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((p1 * Math.PI) / 180) *
      Math.cos((p3 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export const LocationProvider = ({ children }) => {
  const [location, setLocation] = useState(() => {
    try {
      const cached = localStorage.getItem(STORAGE_KEY);
      if (!cached) return null;
      const parsed = JSON.parse(cached);
      // Expire cached location after 15 minutes so stale coordinates aren't reused indefinitely
      if (!parsed || !parsed.timestamp || Date.now() - parsed.timestamp > 15 * 60 * 1000) {
        try { localStorage.removeItem(STORAGE_KEY); } catch (_) {}
        return null;
      }
      // Cleanse stale cache only when coordinates are within Pune while labeled as Solapur
      if (
        parsed &&
        parsed.city === 'Solapur' &&
        parsed.latitude > 18 &&
        parsed.latitude < 19 &&
        parsed.longitude > 73 &&
        parsed.longitude < 74
      ) {
        parsed.city = 'Pune';
        parsed.district = 'Pune';
        parsed.nearestBankName = 'Autus Blood Centre';
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
        } catch (_) {}
      }
      if (
        parsed &&
        parsed.city &&
        (/^\d|1st|2nd|3rd|floor|road|near|opp|hall|plot|bldg|survey|s\.no/i.test(parsed.city.trim()) ||
          parsed.city.trim().length < 3)
      ) {
        parsed.city = parsed.district || 'Pune';
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
        } catch (_) {}
      }
      return parsed;
    } catch (_) {
      return null;
    }
  });
  const [isLocating, setIsLocating] = useState(false);
  const [locationError, setLocationError] = useState(null);

  /**
   * Resolves nearest city and state by checking coordinates against blood bank registry
   */
  const resolveNearestCity = useCallback(async (lat, lng) => {
    try {
      const res = await fetch('/data/blood_banks.json');
      if (!res.ok) return null;
      const data = await res.json();
      const banks = data.bloodBanks || [];

      let closest = null;
      let minDistance = Infinity;

      for (const b of banks) {
        if (!b.lat || !b.lng) continue;
        const bLat = parseFloat(b.lat);
        const bLng = parseFloat(b.lng);
        if (isNaN(bLat) || isNaN(bLng)) continue;

        const d = haversineDistanceKm(lat, lng, bLat, bLng);
        if (d != null && d < minDistance) {
          minDistance = d;
          closest = b;
        }
      }

      if (closest) {
        const cleanCity = (c, d) => {
          const trimmed = (c || '').trim();
          if (!trimmed || trimmed.length < 3 || /^\d|1st|2nd|3rd|floor|road|near|opp|hall|plot|bldg|survey|s\.no/i.test(trimmed)) {
            return (d || '').trim() || 'your location';
          }
          return trimmed;
        };

        const resolvedCity = cleanCity(closest.city, closest.district);

        return {
          city: resolvedCity,
          state: closest.state || '',
          district: closest.district || '',
          nearestBankName: closest.name,
          distanceKm: Math.round(minDistance * 10) / 10,
        };
      }
    } catch (e) {
      console.warn('Failed to resolve nearest city:', e);
    }
    return null;
  }, []);

  /**
   * Prompts user for browser geolocation and resolves nearest city
   */
  const requestLocation = useCallback(async () => {
    if (typeof window === 'undefined' || !navigator.geolocation) {
      setLocationError('Geolocation is not supported by your browser.');
      return null;
    }

    setIsLocating(true);
    setLocationError(null);

    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        async (position) => {
          const { latitude, longitude, accuracy } = position.coords;
          const nearest = await resolveNearestCity(latitude, longitude);

          const locObj = {
            latitude,
            longitude,
            accuracy,
            city: nearest?.city || '',
            state: nearest?.state || '',
            district: nearest?.district || '',
            nearestBankName: nearest?.nearestBankName || '',
            distanceKm: nearest?.distanceKm ?? null,
            timestamp: Date.now(),
          };

          try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(locObj));
          } catch (_) {}

          setLocation(locObj);
          setIsLocating(false);
          resolve(locObj);
        },
        (error) => {
          let msg = 'Unable to retrieve location.';
          if (error.code === error.PERMISSION_DENIED) {
            msg = 'Location permission was denied. Please allow location access in your browser.';
          } else if (error.code === error.POSITION_UNAVAILABLE) {
            msg = 'Location information is currently unavailable.';
          } else if (error.code === error.TIMEOUT) {
            msg = 'Location request timed out. Please try again.';
          }
          setLocationError(msg);
          setIsLocating(false);
          resolve(null);
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
      );
    });
  }, [resolveNearestCity]);

  const setManualLocation = useCallback((locObj) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(locObj));
    } catch (_) {}
    setLocation(locObj);
    setLocationError(null);
  }, []);

  const clearLocation = useCallback(() => {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch (_) {}
    setLocation(null);
    setLocationError(null);
  }, []);

  return (
    <LocationContext.Provider
      value={{
        location,
        isLocating,
        locationError,
        requestLocation,
        setManualLocation,
        clearLocation,
        haversineDistanceKm,
      }}
    >
      {children}
    </LocationContext.Provider>
  );
};

export const useLocation = () => {
  const context = useContext(LocationContext);
  if (!context) {
    throw new Error('useLocation must be used within a LocationProvider');
  }
  return context;
};
