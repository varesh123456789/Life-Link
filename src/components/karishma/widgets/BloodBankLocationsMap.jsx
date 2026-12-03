import React, { useState, useEffect } from "react";
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  useMap,
} from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

// Fix for default Leaflet marker assets in bundlers
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl:
    "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
  iconUrl:
    "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  shadowUrl:
    "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
});

// Cache for master registry and structured spatial indices
let cachedRegistry = null;

const cleanString = (str) =>
  (str || "").toLowerCase().replace(/[^a-z0-9]/g, "");

// Crisp, self-contained SVG pin with facility index number
const createBloodBankIcon = (index = 1, color = "#dc2626") => {
  const svgHtml = `
    <div style="position: relative; width: 32px; height: 42px; cursor: pointer;">
      <svg viewBox="0 0 32 42" width="32" height="42" fill="none" xmlns="http://www.w3.org/2000/svg" style="filter: drop-shadow(0 2px 4px rgba(0,0,0,0.35));">
        <path d="M16 0C7.163 0 0 7.163 0 16c0 11.2 16 26 16 26s16-14.8 16-26c0-8.837-7.163-16-16-16z" fill="${color}" />
        <circle cx="16" cy="15" r="9" fill="#ffffff" />
        <text x="16" y="19" font-size="11" font-weight="bold" fill="${color}" text-anchor="middle" font-family="system-ui, sans-serif">${index}</text>
      </svg>
    </div>
  `;

  return L.divIcon({
    html: svgHtml,
    className: "mo-custom-map-pin",
    iconSize: [32, 42],
    iconAnchor: [16, 42],
    popupAnchor: [0, -38],
  });
};

// Automatic bounds adjuster and size invalidator to prevent grey tiles
const MapController = ({ markers, isExpanded }) => {
  const map = useMap();

  useEffect(() => {
    if (map && map.scrollWheelZoom) {
      map.scrollWheelZoom.enable();
    }
  }, [map]);

  useEffect(() => {
    const timer = setTimeout(() => {
      map.invalidateSize();
    }, 120);
    return () => clearTimeout(timer);
  }, [map, isExpanded]);

  useEffect(() => {
    if (!markers || markers.length === 0) return;
    const validPositions = markers
      .map((m) => m.position)
      .filter((p) => Array.isArray(p) && p.length === 2 && !isNaN(p[0]) && !isNaN(p[1]));

    if (validPositions.length === 1) {
      map.setView(validPositions[0], 13);
    } else if (validPositions.length > 1) {
      const bounds = L.latLngBounds(validPositions);
      map.fitBounds(bounds, { padding: [35, 35], maxZoom: 14 });
    }
  }, [markers, map]);

  return null;
};

const isValidIndiaCoordinate = (latRaw, lngRaw) => {
  const lat = typeof latRaw === "number" ? latRaw : parseFloat(latRaw);
  const lng = typeof lngRaw === "number" ? lngRaw : parseFloat(lngRaw);
  if (isNaN(lat) || isNaN(lng) || (lat === 0 && lng === 0)) return false;
  if (Math.abs(lat - lng) < 0.01) return false;
  return lat >= 6.5 && lat <= 37.5 && lng >= 68.0 && lng <= 97.5;
};

export const BloodBankLocationsMap = ({
  facilities = [],
  targetCity = "",
  center = [18.5204, 73.8567],
  className = "",
}) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const [resolvedFacilities, setResolvedFacilities] = useState(facilities);

  // Validate India bounds unconditionally and resolve missing or corrupt coordinates from master registry
  useEffect(() => {
    let alive = true;

    async function ensureCoordinates() {
      const needsLookup = facilities.some(
        (f) => !isValidIndiaCoordinate(f.latitude, f.longitude)
      );

      if (!needsLookup) {
        setResolvedFacilities(
          facilities.map((f) => ({
            ...f,
            latitude: parseFloat(f.latitude),
            longitude: parseFloat(f.longitude),
          }))
        );
        return;
      }

      try {
        if (!cachedRegistry) {
          const res = await fetch("/data/blood_banks.json");
          const data = await res.json();
          const banks = data.bloodBanks || [];

          const byCityAndName = new Map();
          const byDistrictAndName = new Map();
          const byCleanName = new Map();

          for (const b of banks) {
            const lat = typeof b.lat === "number" ? b.lat : parseFloat(b.lat);
            const lng = typeof b.lng === "number" ? b.lng : parseFloat(b.lng);
            if (isNaN(lat) || isNaN(lng) || (lat === 0 && lng === 0)) continue;

            const cleanName = cleanString(b.name);
            const cleanCity = cleanString(b.city);
            const cleanDist = cleanString(b.district);
            const cleanState = cleanString(b.state);

            if (cleanCity && cleanName) {
              byCityAndName.set(`${cleanCity}_${cleanName}`, [lat, lng]);
            }
            if (cleanDist && cleanDist !== cleanCity && cleanName) {
              byDistrictAndName.set(`${cleanDist}_${cleanName}`, [lat, lng]);
            }

            const existing = byCleanName.get(cleanName) || [];
            existing.push({
              lat,
              lng,
              city: b.city,
              district: b.district,
              state: b.state,
              name: b.name,
              address: b.address || "",
            });
            byCleanName.set(cleanName, existing);
          }

          cachedRegistry = {
            banks,
            byCityAndName,
            byDistrictAndName,
            byCleanName,
          };
        }

        if (!alive) return;

        // 1. Determine active target city context from prop, facilities list, or addresses
        let activeCity = cleanString(targetCity);
        if (!activeCity) {
          for (const f of facilities) {
            if (f.city) {
              activeCity = cleanString(f.city);
              break;
            }
          }
        }
        if (!activeCity) {
          // Scan for common cities in addresses/names
          const allText = facilities.map((f) => `${f.name} ${f.address || ""}`).join(" ").toLowerCase();
          for (const c of ["pune", "mumbai", "delhi", "bangalore", "bengaluru", "hyderabad", "chennai", "kolkata", "jaipur", "ahmedabad", "nagpur", "lucknow"]) {
            if (allText.includes(c)) {
              activeCity = c;
              break;
            }
          }
        }

        // 2. Resolve initial candidate coordinates with strict city-scoping
        const initialResolved = facilities.map((f) => {
          if (f.latitude && f.longitude && !isNaN(parseFloat(f.latitude))) {
            return f;
          }

          const fClean = cleanString(f.name);
          const fCity = cleanString(f.city) || activeCity;

          let coords = null;

          // A. Exact city-scoped match
          if (fCity) {
            coords = cachedRegistry.byCityAndName.get(`${fCity}_${fClean}`);
            if (!coords) {
              coords = cachedRegistry.byDistrictAndName.get(`${fCity}_${fClean}`);
            }
          }

          // B. Target city / district localized search with substring or token match
          if (!coords && fCity) {
            const cityBanks = cachedRegistry.banks.filter((b) => {
              const bc = cleanString(b.city);
              const bd = cleanString(b.district);
              return bc === fCity || bd === fCity || bc.includes(fCity) || fCity.includes(bc);
            });

            // Try exact clean name match in this city
            let found = cityBanks.find((b) => cleanString(b.name) === fClean);

            // Try substring match in this city
            if (!found && fClean.length > 5) {
              found = cityBanks.find((b) => {
                const bc = cleanString(b.name);
                return bc.includes(fClean) || fClean.includes(bc);
              });
            }

            // Try core token overlap in this city (e.g., "Rotary", "Sanjeevani", "Hinjewadi")
            if (!found) {
              const tokens = (f.name || "")
                .toLowerCase()
                .split(/[\s,.-]+/)
                .filter((t) => t.length >= 4 && !["blood", "centre", "center", "bank", "hospital", "trust", "society"].includes(t));

              if (tokens.length > 0) {
                found = cityBanks.find((b) => {
                  const bLower = (b.name || "").toLowerCase();
                  return tokens.every((t) => bLower.includes(t));
                });
              }
            }

            if (found && found.lat && found.lng) {
              coords = [found.lat, found.lng];
            }
          }

          // C. Global clean name match with city disambiguation
          if (!coords) {
            const candidates = cachedRegistry.byCleanName.get(fClean);
            if (candidates && candidates.length > 0) {
              if (fCity) {
                const cityMatch = candidates.find((c) => {
                  const cc = cleanString(c.city);
                  const cd = cleanString(c.district);
                  return cc === fCity || cd === fCity;
                });
                if (cityMatch) coords = [cityMatch.lat, cityMatch.lng];
              }
              if (!coords) {
                coords = [candidates[0].lat, candidates[0].lng];
              }
            }
          }

          if (coords) {
            return {
              ...f,
              latitude: coords[0],
              longitude: coords[1],
            };
          }

          return f;
        });

        // 3. Geographic bounding validation & targeted disambiguation
        // Ensures all coordinates are within India (lat 6.5..37.5, lng 68.0..97.5)
        // Never strip genuine multi-city / state-wide / regional coordinates across India.
        const finalCorrected = initialResolved.map((f) => {
          const lat = typeof f.latitude === "number" ? f.latitude : parseFloat(f.latitude);
          const lng = typeof f.longitude === "number" ? f.longitude : parseFloat(f.longitude);
          if (isNaN(lat) || isNaN(lng)) return f;

          // Check if coordinates fall within India's geographic bounding box and are not mirrored lat===lng
          const isInsideIndia = isValidIndiaCoordinate(lat, lng);
          if (!isInsideIndia) {
            return {
              ...f,
              latitude: null,
              longitude: null,
            };
          }

          return {
            ...f,
            latitude: lat,
            longitude: lng,
          };
        });

        setResolvedFacilities(finalCorrected);
      } catch (e) {
        setResolvedFacilities(facilities);
      }
    }

    ensureCoordinates();
    return () => {
      alive = false;
    };
  }, [facilities, targetCity]);

  // Prepare valid marker list
  const markers = resolvedFacilities
    .map((fac, idx) => {
      const lat = typeof fac.latitude === "number" ? fac.latitude : parseFloat(fac.latitude);
      const lng = typeof fac.longitude === "number" ? fac.longitude : parseFloat(fac.longitude);

      if (isNaN(lat) || isNaN(lng)) return null;

      const destination = encodeURIComponent(
        [
          fac.name || fac.bankName,
          fac.address && !(fac.name || "").toLowerCase().includes(fac.address.toLowerCase()) ? fac.address : null,
          fac.city,
          "India",
        ]
          .filter(Boolean)
          .join(", ")
      );
      const gmapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${destination}`;

      return {
        id: fac.id || fac.bankId || idx,
        index: fac.index || idx + 1,
        position: [lat, lng],
        name: fac.name || fac.bankName || "Blood Bank",
        city: fac.city || "",
        address: fac.address || "",
        phone: fac.phone || (fac.phones && fac.phones[0]) || "",
        units: fac.stockUnits || fac.total || "",
        components: fac.components || [],
        gmapsUrl,
      };
    })
    .filter(Boolean);

  if (markers.length === 0) {
    return null;
  }

  const initialCenter = markers[0]?.position || center;

  return (
    <div
      className={`mo-map-card-container ${className}`}
      style={{
        marginTop: "12px",
        marginBottom: "12px",
        borderRadius: "12px",
        overflow: "hidden",
        border: "1px solid rgba(255, 255, 255, 0.12)",
        background: "rgba(18, 22, 28, 0.95)",
        boxShadow: "0 4px 20px rgba(0, 0, 0, 0.25)",
      }}
    >
      {/* Map Header */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "8px 12px",
          borderBottom: "1px solid rgba(255, 255, 255, 0.08)",
          background: "rgba(255, 255, 255, 0.03)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#ef4444" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
          <span style={{ fontSize: "12px", fontWeight: 600, color: "#e2e8f0" }}>
            Mapped Facilities
          </span>
          <span
            style={{
              fontSize: "10px",
              padding: "2px 6px",
              borderRadius: "10px",
              background: "rgba(239, 68, 68, 0.2)",
              color: "#f87171",
              fontWeight: 600,
            }}
          >
            {markers.length} {markers.length === 1 ? "bank" : "banks"} mapped
          </span>
        </div>

        <button
          type="button"
          onClick={() => setIsExpanded(!isExpanded)}
          style={{
            background: "transparent",
            border: "none",
            color: "#94a3b8",
            cursor: "pointer",
            fontSize: "11px",
            padding: "4px 8px",
            borderRadius: "4px",
            display: "flex",
            alignItems: "center",
            gap: "4px",
          }}
          title={isExpanded ? "Collapse map" : "Expand map"}
        >
          <span>{isExpanded ? "Collapse" : "Expand"}</span>
          <span>{isExpanded ? "▲" : "▼"}</span>
        </button>
      </div>

      {/* Map Canvas */}
      <div
        style={{
          height: isExpanded ? "380px" : "230px",
          width: "100%",
          position: "relative",
          transition: "height 0.2s ease-in-out",
        }}
      >
        <MapContainer
          center={initialCenter}
          zoom={12}
          style={{ height: "100%", width: "100%" }}
          scrollWheelZoom={true}
          attributionControl={false}
        >
          {/* Clear, highly readable OpenStreetMap layer without default watermark */}
          <TileLayer
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />

          <MapController markers={markers} isExpanded={isExpanded} />

          {markers.map((marker) => (
            <Marker
              key={marker.id}
              position={marker.position}
              icon={createBloodBankIcon(marker.index, "#dc2626")}
            >
              <Popup>
                <div style={{ minWidth: "170px", padding: "2px" }}>
                  <div style={{ fontSize: "10px", fontWeight: 700, color: "#dc2626", textTransform: "uppercase" }}>
                    Facility #{marker.index}
                  </div>
                  <div style={{ fontWeight: 700, fontSize: "13px", color: "#111827", margin: "2px 0 4px" }}>
                    {marker.name}
                  </div>
                  {marker.units && (
                    <div
                      style={{
                        display: "inline-block",
                        fontSize: "11px",
                        fontWeight: 600,
                        padding: "2px 6px",
                        borderRadius: "4px",
                        background: "#dcfce7",
                        color: "#15803d",
                        marginBottom: "4px",
                      }}
                    >
                      {marker.units} units reported
                    </div>
                  )}
                  {marker.address && (
                    <div style={{ fontSize: "11px", color: "#4b5563", marginBottom: "6px", lineHeight: "1.3" }}>
                      {marker.address}
                    </div>
                  )}
                  {marker.phone && (
                    <div style={{ fontSize: "11px", color: "#1f2937", marginBottom: "8px" }}>
                      <strong>Phone:</strong> {marker.phone}
                    </div>
                  )}
                  <a
                    href={marker.gmapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      display: "block",
                      textAlign: "center",
                      padding: "6px 10px",
                      background: "#2563eb",
                      color: "#ffffff",
                      borderRadius: "6px",
                      fontSize: "11px",
                      fontWeight: 600,
                      textDecoration: "none",
                      boxShadow: "0 1px 3px rgba(0,0,0,0.1)",
                    }}
                  >
                    Open in Google Maps →
                  </a>
                </div>
              </Popup>
            </Marker>
          ))}
        </MapContainer>
      </div>
    </div>
  );
};

export default BloodBankLocationsMap;
