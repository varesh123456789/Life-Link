import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { INDIA_STATES_DATA, MAP_VIEWBOX, projectGeoToSvg, findStateGeo } from '../../data/indiaStatesGeo';

// Helper to determine if a facility operates 24x7
const is24x7Facility = (b) => {
  if (!b || !b.serviceTime) return false;
  const t = b.serviceTime.toLowerCase();
  return (
    t.includes('24') ||
    t.includes('round the clock') ||
    t.includes('always') ||
    t === '24x7' ||
    t === '24 hrs' ||
    t === '24 hours'
  );
};

export const NetworkSection = ({ stats }) => {
  // ── Dataset loading ──────────────────────────────────────────────────────
  const [dataPayload, setDataPayload] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  // ── Priority Filters ─────────────────────────────────────────────────────
  const [selectedType, setSelectedType] = useState('All');
  const [selectedState, setSelectedState] = useState(null);
  const [selectedCity, setSelectedCity] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  // ── Map interaction ──────────────────────────────────────────────────────
  const [hoveredState, setHoveredState] = useState(null);
  const [activeBankPin, setActiveBankPin] = useState(null);
  const [detailModalBank, setDetailModalBank] = useState(null);

  // ── Directory pagination & refs ──────────────────────────────────────────
  const ITEMS_PER_PAGE = 20;
  const [currentPage, setCurrentPage] = useState(1);

  const searchInputRef = useRef(null);
  const directoryListRef = useRef(null);

  // ── Load dataset once ────────────────────────────────────────────────────
  useEffect(() => {
    let isMounted = true;
    const load = async () => {
      try {
        const res = await fetch('/data/blood_banks.json');
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json();
        if (isMounted) {
          setDataPayload(json);
          setIsLoading(false);
        }
      } catch (err) {
        console.error('Blood bank data load error:', err);
        if (isMounted) setIsLoading(false);
      }
    };
    load();
    return () => {
      isMounted = false;
    };
  }, []);

  // ── Close detail modal on Escape ─────────────────────────────────────────
  useEffect(() => {
    if (!detailModalBank) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') setDetailModalBank(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [detailModalBank]);

  // ── All States in Dataset (sorted alphabetically) ────────────────────────
  const allStates = useMemo(() => {
    if (!dataPayload) return [];
    return Object.keys(dataPayload.stateStats).sort((a, b) => a.localeCompare(b));
  }, [dataPayload]);

  // ── Dependent Cities List ────────────────────────────────────────────────
  const availableCities = useMemo(() => {
    if (!dataPayload || !selectedState) return [];
    const stateCities = new Set();

    if (dataPayload.stateStats[selectedState]?.cities) {
      dataPayload.stateStats[selectedState].cities.forEach((c) => {
        if (c && c.trim()) stateCities.add(c.trim());
      });
    } else {
      dataPayload.bloodBanks.forEach((b) => {
        if (b.state === selectedState && b.city && b.city.trim()) {
          stateCities.add(b.city.trim());
        }
      });
    }

    return Array.from(stateCities).sort((a, b) => a.localeCompare(b));
  }, [dataPayload, selectedState]);

  // ── State Geo Lookup & Controlled Auto-Zoom ViewBox ──────────────────────
  const selectedStateGeo = useMemo(() => {
    if (!selectedState) return null;
    return findStateGeo(selectedState);
  }, [selectedState]);

  const currentViewBox = useMemo(() => {
    if (selectedStateGeo?.viewBox) return selectedStateGeo.viewBox;
    return MAP_VIEWBOX.defaultViewBox;
  }, [selectedStateGeo]);

  // ── Filter & Search Logic (Fast & Memoized) ──────────────────────────────
  const filteredBanks = useMemo(() => {
    if (!dataPayload) return [];
    const q = searchQuery.trim().toLowerCase();

    return dataPayload.bloodBanks.filter((bank) => {
      if (selectedType !== 'All') {
        if (selectedType === 'Charity') {
          if (bank.category !== 'Charity' && bank.category !== 'Charitable') return false;
        } else if (bank.category !== selectedType) {
          return false;
        }
      }

      if (selectedState && bank.state !== selectedState) {
        return false;
      }

      if (selectedCity) {
        const bankCityNormalized = (bank.city || '').trim().toLowerCase();
        const selectedCityNormalized = selectedCity.trim().toLowerCase();
        if (bankCityNormalized !== selectedCityNormalized) {
          return false;
        }
      }

      if (q) {
        const hit =
          bank.name.toLowerCase().includes(q) ||
          bank.address.toLowerCase().includes(q) ||
          bank.city.toLowerCase().includes(q) ||
          bank.district.toLowerCase().includes(q) ||
          bank.state.toLowerCase().includes(q) ||
          bank.pincode.includes(q);
        if (!hit) return false;
      }

      return true;
    });
  }, [dataPayload, selectedType, selectedState, selectedCity, searchQuery]);

  // Reset pagination & active pin when filters change
  useEffect(() => {
    setCurrentPage(1);
    setActiveBankPin(null);
    if (directoryListRef.current) {
      directoryListRef.current.scrollTop = 0;
    }
  }, [selectedType, selectedState, selectedCity, searchQuery]);

  const totalPages = Math.ceil(filteredBanks.length / ITEMS_PER_PAGE) || 1;
  const paginatedBanks = useMemo(() => {
    const start = (currentPage - 1) * ITEMS_PER_PAGE;
    return filteredBanks.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredBanks, currentPage]);

  // ── Category Counts for Badge / Feedback ─────────────────────────────────
  const typeCounts = useMemo(() => {
    if (!dataPayload) return { All: 0, Government: 0, Charity: 0, Private: 0 };
    const subset = selectedState
      ? dataPayload.bloodBanks.filter((b) => b.state === selectedState)
      : dataPayload.bloodBanks;

    let gov = 0;
    let charity = 0;
    let pvt = 0;
    subset.forEach((b) => {
      if (b.category === 'Government') gov++;
      else if (b.category === 'Charity' || b.category === 'Charitable') charity++;
      else if (b.category === 'Private') pvt++;
    });

    return {
      All: subset.length,
      Government: gov,
      Charity: charity,
      Private: pvt,
    };
  }, [dataPayload, selectedState]);

  // National-level distribution markers (one per district/city cluster)
  const nationalOverviewPins = useMemo(() => {
    if (!dataPayload || selectedState) return [];
    const districtMap = new Map();
    dataPayload.bloodBanks.forEach((b) => {
      if (b.isValidCoord && b.lat && b.lng) {
        const key = `${b.state}|${b.district || b.city || ''}`.toLowerCase();
        if (!districtMap.has(key)) {
          districtMap.set(key, b);
        }
      }
    });
    return Array.from(districtMap.values())
      .map((b) => {
        const c = projectGeoToSvg(b.lat, b.lng);
        return { ...b, svgX: c?.x, svgY: c?.y };
      })
      .filter((p) => p.svgX != null && p.svgY != null);
  }, [dataPayload, selectedState]);

  // State-level facility markers (only the filtered set)
  const activeStatePins = useMemo(() => {
    if (!dataPayload || !selectedState) return [];
    return filteredBanks
      .filter((b) => b.isValidCoord && b.lat && b.lng)
      .map((b) => {
        const c = projectGeoToSvg(b.lat, b.lng);
        return { ...b, svgX: c?.x, svgY: c?.y };
      })
      .filter((p) => p.svgX != null && p.svgY != null);
  }, [dataPayload, selectedState, filteredBanks]);

  // ── Filter Interaction Handlers ──────────────────────────────────────────
  const handleTypeChange = (type) => setSelectedType(type);

  const handleSelectState = useCallback((stateName) => {
    if (!stateName) {
      setSelectedState(null);
      setSelectedCity('');
      setActiveBankPin(null);
      return;
    }
    setSelectedState(stateName);
    setSelectedCity('');
    setActiveBankPin(null);
  }, []);

  const handleCityChange = (city) => setSelectedCity(city);
  const handleSearchChange = (val) => setSearchQuery(val);

  const handleResetFilters = () => {
    setSelectedType('All');
    setSelectedState(null);
    setSelectedCity('');
    setSearchQuery('');
    setActiveBankPin(null);
  };

  const handleSelectBankFromList = (bank) => {
    if (bank.state !== selectedState) {
      setSelectedState(bank.state);
      setSelectedCity(bank.city || '');
    }
    if (bank.isValidCoord) {
      setActiveBankPin(bank);
    }
    setDetailModalBank(bank);
  };

  // ── Category Colour Badge Helper ─────────────────────────────────────────
  const catStyle = (cat) => {
    if (cat === 'Government') return 'app-status-success';
    if (cat === 'Charity' || cat === 'Charitable') return 'app-status-info';
    if (cat === 'Private') return 'app-status-purple';
    return 'app-status-warning';
  };

  // ── Map Polygon Fill Helper — theme-aware via CSS vars ───────────────────
  // 3-tier shading by bank density. Reads from --map-state-* tokens.
  const tierFill = (bankCount, isSelected, isHovered) => {
    if (isSelected) return 'var(--map-state-selected)';
    if (isHovered) return 'var(--map-state-hover)';
    if (bankCount > 150) return 'var(--map-state-high)';
    if (bankCount > 50) return 'var(--map-state-med)';
    return 'var(--map-state-base)';
  };

  const tierStroke = (isSelected, isHovered) => {
    if (isSelected) return 'var(--map-state-selected-stroke)';
    if (isHovered) return 'var(--color-primary)';
    return 'var(--map-state-stroke)';
  };

  // ── Pin colour by category (theme-aware via map-pin tokens) ──────────────
  const pinFill = (cat) => {
    if (cat === 'Government') return 'var(--map-pin-gov)';
    if (cat === 'Charity' || cat === 'Charitable') return 'var(--map-pin-charity)';
    if (cat === 'Private') return 'var(--map-pin-private)';
    return 'var(--map-pin-general)';
  };

  // ── Result Headline Generator ────────────────────────────────────────────
  const resultHeadline = useMemo(() => {
    const count = filteredBanks.length.toLocaleString();
    const typeLabel = selectedType === 'All' ? '' : `${selectedType === 'Charity' ? 'Charitable' : selectedType} `;

    if (selectedCity && selectedState) {
      return `Showing ${count} ${typeLabel}Blood Banks in ${selectedCity}, ${selectedState}`;
    }
    if (selectedState) {
      return `Showing ${count} ${typeLabel}Blood Banks in ${selectedState}`;
    }
    if (selectedType !== 'All') {
      return `Showing ${count} ${typeLabel}Blood Banks Across India`;
    }
    return `Showing ${count} Blood Banks Across India`;
  }, [filteredBanks.length, selectedType, selectedState, selectedCity]);

  const hasActiveFilters = selectedType !== 'All' || !!selectedState || !!selectedCity || !!searchQuery.trim();

  return (
    <section
      id="blood-bank-directory"
      className="py-[clamp(4rem,5vw+2rem,7rem)] bg-[var(--bg-canvas)] border-t border-[var(--border-subtle)] scroll-mt-20"
    >
      <div className="max-w-content-fluid mx-auto">
        {/* ── Section Header ── */}
        <div className="text-center max-w-3xl mx-auto mb-8 sm:mb-10">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-3">
            <span className="w-2 h-2 rounded-full bg-[var(--color-success)]" />
            {dataPayload
              ? `${dataPayload.metadata.totalRecords.toLocaleString()}+ Blood Bank Records`
              : '4,600+ Blood Bank Records'}
          </div>
          <h2 className="text-[clamp(1.65rem,2vw+0.85rem,2.75rem)] font-extrabold text-[var(--text-primary)] tracking-tight mb-3">
            Find a blood bank near you.
          </h2>
          <p className="text-xs sm:text-sm md:text-base text-[var(--text-secondary)] leading-relaxed mb-3">
            {dataPayload
              ? `Explore ${dataPayload.metadata.totalRecords.toLocaleString()}+ accredited blood centers across India by facility type, state, and city.`
              : 'Explore 4,600+ accredited blood centers across India by facility type, state, and city.'}
          </p>
          <div className="inline-flex items-center gap-2 text-[11px] sm:text-xs text-[var(--text-muted)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-3.5 py-1.5 rounded-xl max-w-xl mx-auto">
            <span>ℹ️</span>
            <span>Official directory for facility location, nodal officer, and direct phone contact. Live blood inventory available for select facilities; always call ahead to confirm availability.</span>
          </div>
        </div>

        {/* ── Unified Top Filters Card ── */}
        <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl p-4 sm:p-5 mb-6 shadow-[var(--card-shadow)]">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">

            {/* Filter 1 — Blood Bank Type */}
            <div className="flex flex-col gap-1.5 flex-1 min-w-[280px]">
              <label className="text-[11px] font-bold uppercase tracking-widest text-[var(--text-muted)] flex items-center justify-between">
                <span>Filter 1: Blood Bank Type</span>
                {selectedType !== 'All' && (
                  <span className="text-[10px] text-[var(--color-success)] font-medium">
                    {typeCounts[selectedType] || 0} facilities
                  </span>
                )}
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 bg-[var(--bg-surface-secondary)] rounded-md border border-[var(--border-subtle)]" role="radiogroup" aria-label="Blood Bank Type">
                {[
                  { id: 'All', label: 'All Types' },
                  { id: 'Government', label: 'Government' },
                  { id: 'Charity', label: 'Charitable' },
                  { id: 'Private', label: 'Private' },
                ].map((item) => {
                  const isActive = selectedType === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="radio"
                      aria-checked={isActive}
                      onClick={() => handleTypeChange(item.id)}
                      className={`px-2 py-2 rounded-md text-xs font-semibold transition-colors text-center truncate ${
                        isActive
                          ? 'bg-[var(--color-primary)] text-[var(--text-inverse)]'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-tertiary)]'
                      }`}
                      title={`${item.label} (${typeCounts[item.id] || 0})`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Filter 2 — State */}
            <div className="flex flex-col gap-1.5 flex-1 min-w-[200px]">
              <label htmlFor="filter-state" className="text-[11px] font-bold uppercase tracking-widest text-[var(--text-muted)] flex items-center justify-between">
                <span>Filter 2: State / UT</span>
                {selectedState && (
                  <span className="text-[10px] text-[var(--color-success)] font-medium">
                    {dataPayload?.stateStats[selectedState]?.totalBanks || 0} Banks
                  </span>
                )}
              </label>
              <div className="relative">
                <select
                  id="filter-state"
                  value={selectedState || ''}
                  onChange={(e) => handleSelectState(e.target.value || null)}
                  className="w-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] text-xs sm:text-sm rounded-md px-3.5 py-2.5 appearance-none focus:outline-none focus:border-[var(--color-primary)] focus:ring-1 focus:ring-[var(--color-primary)] transition-colors cursor-pointer"
                >
                  <option value="">All States & UTs (National View)</option>
                  {allStates.map((st) => (
                    <option key={st} value={st}>
                      {st} ({dataPayload?.stateStats[st]?.totalBanks || 0})
                    </option>
                  ))}
                </select>
                <div className="absolute right-3 top-3 pointer-events-none text-[var(--text-muted)] text-xs">
                  ▼
                </div>
              </div>
            </div>

            {/* Filter 3 — City */}
            <div className="flex flex-col gap-1.5 flex-1 min-w-[200px]">
              <label htmlFor="filter-city" className="text-[11px] font-bold uppercase tracking-widest text-[var(--text-muted)] flex items-center justify-between">
                <span>Filter 3: City</span>
                {selectedCity && (
                  <span className="text-[10px] text-[var(--color-success)] font-medium">Selected</span>
                )}
              </label>
              <div className="relative">
                <select
                  id="filter-city"
                  value={selectedCity}
                  onChange={(e) => handleCityChange(e.target.value)}
                  disabled={!selectedState || availableCities.length === 0}
                  className="w-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] text-xs sm:text-sm rounded-md px-3.5 py-2.5 appearance-none focus:outline-none focus:border-[var(--color-primary)] focus:ring-1 focus:ring-[var(--color-primary)] transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  {!selectedState ? (
                    <option value="">Select a state first</option>
                  ) : availableCities.length === 0 ? (
                    <option value="">No specific cities recorded</option>
                  ) : (
                    <>
                      <option value="">All Cities in {selectedState}</option>
                      {availableCities.map((city) => (
                        <option key={city} value={city}>
                          {city}
                        </option>
                      ))}
                    </>
                  )}
                </select>
                <div className="absolute right-3 top-3 pointer-events-none text-[var(--text-muted)] text-xs">
                  ▼
                </div>
              </div>
            </div>
          </div>

          {/* Active Filter Chips & Clear State Summary */}
          {hasActiveFilters && (
            <div className="mt-3.5 pt-3 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] text-[var(--text-muted)] font-semibold uppercase tracking-wider">
                  Active Filters:
                </span>

                {selectedType !== 'All' && (
                  <button
                    onClick={() => setSelectedType('All')}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[var(--bg-surface-secondary)] border border-[var(--border-medium)] text-[var(--text-primary)] hover:border-[var(--color-primary)] transition-colors text-xs"
                    title="Remove Type Filter"
                  >
                    <span>{selectedType === 'Charity' ? 'Charitable' : selectedType}</span>
                    <span className="text-[var(--color-primary)] font-bold">×</span>
                  </button>
                )}

                {selectedState && (
                  <button
                    onClick={() => handleSelectState(null)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[var(--bg-surface-secondary)] border border-[var(--border-medium)] text-[var(--text-primary)] hover:border-[var(--color-primary)] transition-colors text-xs"
                    title="Remove State Filter"
                  >
                    <span>{selectedState}</span>
                    <span className="text-[var(--color-primary)] font-bold">×</span>
                  </button>
                )}

                {selectedCity && (
                  <button
                    onClick={() => setSelectedCity('')}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[var(--bg-surface-secondary)] border border-[var(--border-medium)] text-[var(--text-primary)] hover:border-[var(--color-primary)] transition-colors text-xs"
                    title="Remove City Filter"
                  >
                    <span>{selectedCity}</span>
                    <span className="text-[var(--color-primary)] font-bold">×</span>
                  </button>
                )}

                {searchQuery.trim() && (
                  <button
                    onClick={() => setSearchQuery('')}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[var(--bg-surface-secondary)] border border-[var(--border-medium)] text-[var(--text-primary)] hover:border-[var(--color-primary)] transition-colors text-xs"
                    title="Clear Search Term"
                  >
                    <span>&ldquo;{searchQuery}&rdquo;</span>
                    <span className="text-[var(--color-primary)] font-bold">×</span>
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-[var(--color-primary-light)] hover:bg-[var(--color-primary)] hover:text-[var(--text-inverse)] border border-[var(--color-primary)]/20 text-[var(--color-primary)] hover:border-[var(--color-primary)] font-semibold text-xs transition-colors"
              >
                <span>↺</span>
                <span>Reset Filters</span>
              </button>
            </div>
          )}
        </div>

        {/* ── Main Panel: Map (left) + Directory (right) ── */}
        <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl shadow-[var(--card-shadow)] overflow-hidden">
          <div className="flex flex-col lg:flex-row">

            {/* ════ LEFT: Interactive India Map ════ */}
            <div className="lg:w-[56%] xl:w-[58%] border-b lg:border-b-0 lg:border-r border-[var(--border-subtle)] flex flex-col">

              {/* Map Bar */}
              <div className="px-5 py-3 border-b border-[var(--border-subtle)] flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs text-[var(--text-muted)] truncate">
                  <span className="font-bold text-[var(--text-primary)] uppercase tracking-wider text-[11px] flex-shrink-0">
                    Interactive India Map
                  </span>
                  <span className="text-[var(--border-strong)]">·</span>
                  <span className="truncate">
                    {selectedState
                      ? `Focused on ${selectedState} (Click again or use reset to view all)`
                      : 'Click any state on the map to zoom & filter'}
                  </span>
                </div>
                {selectedState && (
                  <button
                    type="button"
                    onClick={() => handleSelectState(null)}
                    className="text-[11px] text-[var(--color-primary)] hover:text-[var(--text-inverse)] bg-[var(--bg-surface-secondary)] border border-[var(--border-subtle)] hover:bg-[var(--color-primary)] hover:border-[var(--color-primary)] px-2.5 py-1 rounded-md transition-colors flex items-center gap-1 flex-shrink-0 ml-2"
                  >
                    ← Full India View
                  </button>
                )}
              </div>

              {/* SVG Map Canvas */}
              <div
                className="relative flex-1 min-h-[380px] sm:min-h-[440px] lg:min-h-0 flex items-center justify-center p-2 sm:p-4 touch-pan-y"
                style={{ backgroundColor: 'var(--map-canvas-bg)', touchAction: 'pan-y' }}
              >
                {isLoading ? (
                  <div className="text-[var(--text-muted)] text-sm animate-pulse py-24">
                    Loading India geographic boundaries…
                  </div>
                ) : (
                  <svg
                    viewBox={currentViewBox}
                    className="w-full h-full max-h-[640px]"
                    preserveAspectRatio="xMidYMid meet"
                    style={{ display: 'block', touchAction: 'pan-y' }}
                  >
                    {/* State polygons — fills/strokes driven by --map-state-* tokens */}
                    <g id="india-states-layer">
                      {INDIA_STATES_DATA.map((geo) => {
                        const isSelected = selectedState?.toLowerCase() === geo.name.toLowerCase();
                        const isHovered = hoveredState === geo.name;
                        const bankCount = dataPayload?.stateStats[geo.name]?.totalBanks || 0;

                        return (
                          <path
                            key={geo.id}
                            id={geo.id}
                            d={geo.d}
                            tabIndex={0}
                            role="button"
                            aria-label={`${geo.name}, ${bankCount} Blood Banks`}
                            className="cursor-pointer transition-colors duration-200"
                            fill={tierFill(bankCount, isSelected, isHovered)}
                            stroke={tierStroke(isSelected, isHovered)}
                            strokeWidth={isSelected ? 2.5 : isHovered ? 1.8 : 0.9}
                            onClick={() => {
                              if (!isSelected) {
                                handleSelectState(geo.name);
                              }
                            }}
                            onMouseEnter={() => setHoveredState(geo.name)}
                            onMouseLeave={() => setHoveredState(null)}
                            style={{ outline: 'none' }}
                          >
                            <title>{`${geo.name}: ${bankCount} Blood Banks (Click to focus)`}</title>
                          </path>
                        );
                      })}
                    </g>

                    {/* National overview markers (one per district cluster) */}
                    {!selectedState && (
                      <g id="national-markers">
                        {nationalOverviewPins.map((pin) => (
                          <g
                            key={`nat-${pin.id}`}
                            className="cursor-pointer"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleSelectState(pin.state);
                            }}
                          >
                            {/* Expanded hit-target for mobile taps */}
                            <circle
                              cx={pin.svgX}
                              cy={pin.svgY}
                              r={16}
                              fill="transparent"
                              style={{ pointerEvents: 'all' }}
                            />
                            <circle
                              cx={pin.svgX}
                              cy={pin.svgY}
                              r={3.2}
                              fill="var(--map-pin-general)"
                              opacity={0.85}
                              className="pointer-events-none"
                            />
                          </g>
                        ))}
                      </g>
                    )}

                    {/* State-zoomed facility pins */}
                    {selectedState && (
                      <g id="state-facility-markers">
                        {activeStatePins.map((pin) => {
                          const active = activeBankPin?.id === pin.id;
                          return (
                            <g
                              key={`st-pin-${pin.id}`}
                              className="cursor-pointer"
                              onClick={(e) => {
                                e.stopPropagation();
                                setActiveBankPin(pin);
                                setDetailModalBank(pin);
                              }}
                            >
                              {/* Expanded invisible touch hit target for mobile (minimum 40px hit area) */}
                              <circle
                                cx={pin.svgX}
                                cy={pin.svgY}
                                r={18}
                                fill="transparent"
                                style={{ pointerEvents: 'all' }}
                              />
                              <circle
                                cx={pin.svgX}
                                cy={pin.svgY}
                                r={active ? 6 : 4.2}
                                fill={pinFill(pin.category)}
                                stroke="var(--bg-surface)"
                                strokeWidth={active ? 2.5 : 1.2}
                                className="pointer-events-none"
                              >
                                <title>{`${pin.name} (${pin.category})`}</title>
                              </circle>
                            </g>
                          );
                        })}
                      </g>
                    )}
                  </svg>
                )}

                {/* Hover / Active state badge */}
                {(hoveredState || selectedState) && (
                  <div className="absolute bottom-3 left-3 bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] rounded-md px-3 py-1.5 text-xs shadow-[var(--card-shadow)] flex items-center gap-2 pointer-events-none">
                    <span className="w-2 h-2 rounded-full bg-[var(--color-primary)] flex-shrink-0" />
                    <span className="font-bold text-[var(--text-primary)]">
                      {hoveredState || selectedState}
                    </span>
                    <span className="text-[var(--text-muted)]">
                      ({dataPayload?.stateStats[hoveredState || selectedState]?.totalBanks || 0} Banks)
                    </span>
                  </div>
                )}
              </div>

              {/* Map Footer Legend */}
              <div className="px-5 py-2.5 bg-[var(--bg-surface-secondary)] border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between text-[10px] text-[var(--text-muted)] gap-2">
                <div className="flex items-center gap-3">
                  <span className="flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: 'var(--map-pin-gov)' }} /> Gov
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: 'var(--map-pin-charity)' }} /> Charitable
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: 'var(--map-pin-private)' }} /> Private
                  </span>
                </div>
                <span>
                  {dataPayload
                    ? `${dataPayload.metadata.validCoordinatesCount.toLocaleString()} mapped GPS locations`
                    : '643 mapped GPS locations'}
                </span>
              </div>
            </div>

            {/* ════ RIGHT: Search + Results + Directory ════ */}
            <div className="lg:w-[44%] xl:w-[42%] flex flex-col min-h-0">

              {/* Search Input */}
              <div className="p-4 sm:p-5 border-b border-[var(--border-subtle)]">
                <div className="relative">
                  <label htmlFor="dir-search" className="sr-only">
                    Search blood banks
                  </label>
                  <input
                    id="dir-search"
                    ref={searchInputRef}
                    type="text"
                    value={searchQuery}
                    onChange={(e) => handleSearchChange(e.target.value)}
                    placeholder="Search by facility name, address, or pincode..."
                    className="w-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-md pl-9 pr-8 py-2 text-xs sm:text-sm text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:outline-none focus:border-[var(--color-primary)] focus:ring-1 focus:ring-[var(--color-primary)] transition-colors"
                  />
                  <span className="absolute left-3 top-2.5 text-[var(--text-muted)] text-xs pointer-events-none">
                    🔍
                  </span>
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => handleSearchChange('')}
                      aria-label="Clear search text"
                      className="absolute right-3 top-2.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] text-xs"
                    >
                      ✕
                    </button>
                  )}
                </div>
              </div>

              {/* Dynamic Results Count Headline */}
              <div className="px-5 py-3 border-b border-[var(--border-subtle)] bg-[var(--bg-surface-secondary)] flex items-center justify-between">
                <div className="text-xs sm:text-sm font-bold text-[var(--text-primary)] truncate pr-2">
                  {resultHeadline}
                </div>
                {hasActiveFilters && (
                  <button
                    onClick={handleResetFilters}
                    className="text-[11px] text-[var(--color-primary)] hover:underline font-semibold flex-shrink-0"
                  >
                    Clear all
                  </button>
                )}
              </div>

              {/* Scrollable Results List */}
              <div
                ref={directoryListRef}
                className="flex-1 overflow-y-auto custom-scrollbar px-4 sm:px-5 py-2"
                style={{ maxHeight: '520px', minHeight: '360px' }}
              >
                {paginatedBanks.length === 0 ? (
                  <div className="text-center py-16 text-[var(--text-muted)] text-sm">
                    <div className="text-3xl mb-2">🔍</div>
                    <div className="font-bold text-[var(--text-primary)] text-sm mb-1">
                      No matching blood banks
                    </div>
                    <div className="text-xs text-[var(--text-muted)] max-w-xs mx-auto mb-4">
                      {selectedState && (selectedType !== 'All' || selectedCity || searchQuery.trim())
                        ? `No ${selectedType === 'Charity' ? 'Charitable' : selectedType} facilities matched in ${selectedState}.`
                        : selectedState
                        ? `No ${selectedType === 'Charity' ? 'Charitable' : selectedType} facilities recorded in ${selectedState} yet.`
                        : 'No records matched the selected criteria in this area.'}
                    </div>
                    <button
                      type="button"
                      onClick={handleResetFilters}
                      className="px-4 py-2 rounded-md bg-[var(--color-primary)] text-[var(--text-inverse)] text-xs font-semibold hover:bg-[var(--color-primary-hover)] transition-colors"
                    >
                      Reset Filters to Browse All
                    </button>
                  </div>
                ) : (
                  <div className="divide-y divide-[var(--border-subtle)]">
                    {paginatedBanks.map((bank) => (
                      <div
                        key={bank.id}
                        className="py-3 sm:py-3.5 flex items-start justify-between gap-3 cursor-pointer hover:bg-[var(--bg-surface-secondary)] rounded-md px-2.5 -mx-1 transition-colors group"
                        onClick={() => handleSelectBankFromList(bank)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            handleSelectBankFromList(bank);
                          }
                        }}
                        aria-label={`View details for ${bank.name}`}
                      >
                        <div className="flex-1 min-w-0">
                          <div className="text-xs sm:text-sm font-bold text-[var(--text-primary)] group-hover:text-[var(--color-primary)] transition-colors leading-snug line-clamp-2 mb-1">
                            {bank.name}
                          </div>

                          <div className="text-[11px] text-[var(--text-muted)] flex items-center gap-1.5 flex-wrap">
                            <span>{bank.city ? `${bank.city}, ` : ''}{bank.state}</span>
                            {bank.pincode && <span>· PIN {bank.pincode}</span>}
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 mt-2">
                            <span
                              className={`text-[9.5px] font-bold uppercase tracking-wider px-2 py-0.5 rounded ${catStyle(
                                bank.category
                              )}`}
                            >
                              {bank.category === 'Charity' ? 'Charitable' : bank.category}
                            </span>
                            {is24x7Facility(bank) ? (
                              <span className="text-[9.5px] font-bold app-status-success px-1.5 py-0.5 rounded">
                                24×7 Service
                              </span>
                            ) : bank.serviceTime ? (
                              <span className="text-[9.5px] text-[var(--text-muted)] bg-[var(--bg-surface-secondary)] px-1.5 py-0.5 rounded">
                                {bank.serviceTime}
                              </span>
                            ) : null}
                            <span className="text-[9.5px] text-[var(--text-muted)]">
                              Components: {bank.hasComponent ? 'YES' : 'NO'}
                            </span>
                          </div>

                          {(bank.contactNo || bank.mobile) && (
                            <div className="mt-1.5 text-[11px] text-[var(--text-secondary)] flex items-center gap-1">
                              <span>📞</span>
                              <span className="font-mono text-[10.5px]">
                                {bank.contactNo || bank.mobile}
                              </span>
                            </div>
                          )}
                        </div>

                        <div className="flex-shrink-0 pt-1 text-[var(--text-muted)] group-hover:text-[var(--color-primary)] transition-colors">
                          <span className="text-sm">›</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Pagination */}
              {totalPages > 1 && (
                <div className="px-5 py-3 border-t border-[var(--border-subtle)] flex items-center justify-between text-xs bg-[var(--bg-surface-secondary)]">
                  <button
                    type="button"
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    disabled={currentPage === 1}
                    className="px-3 py-1.5 rounded-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] hover:border-[var(--color-primary)] transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                  >
                    ← Prev
                  </button>
                  <span className="text-[var(--text-muted)] font-medium">
                    Page {currentPage} of {totalPages}
                  </span>
                  <button
                    type="button"
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    disabled={currentPage === totalPages}
                    className="px-3 py-1.5 rounded-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] hover:border-[var(--color-primary)] transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                  >
                    Next →
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ── Detail Facility Modal ── */}
      {detailModalBank && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDetailModalBank(null);
          }}
        >
          <div
            className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl max-w-2xl w-full p-5 sm:p-8 max-h-[90vh] overflow-y-auto shadow-[var(--modal-shadow)] relative custom-scrollbar"
            role="dialog"
            aria-modal="true"
            aria-labelledby="modal-bank-name"
          >
            <button
              onClick={() => setDetailModalBank(null)}
              aria-label="Close details"
              className="absolute top-5 right-5 w-8 h-8 rounded-full bg-[var(--bg-surface-secondary)] hover:bg-[var(--bg-surface-tertiary)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-primary)] text-sm transition-colors"
            >
              ✕
            </button>

            <div className="mb-4 pr-10">
              <div className="flex items-center gap-2 mb-1.5">
                <span
                  className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded ${catStyle(
                    detailModalBank.category
                  )}`}
                >
                  {detailModalBank.category === 'Charity' ? 'Charitable' : detailModalBank.category}
                </span>
                <span className="text-xs text-[var(--text-muted)]">
                  License: {detailModalBank.licenseNum || 'Registered'}
                </span>
              </div>
              <h3
                id="modal-bank-name"
                className="text-lg sm:text-2xl font-bold text-[var(--text-primary)]"
              >
                {detailModalBank.name}
              </h3>
            </div>

            <div className="bg-[var(--bg-surface-secondary)] border border-[var(--border-subtle)] rounded-lg p-3 sm:p-4 mb-5 text-xs text-[var(--text-secondary)] flex items-start gap-2.5">
              <span className="text-base">ℹ️</span>
              <div>
                <strong>Official Directory Entry:</strong> Information is drawn from official health records. Always call the facility to confirm staff availability before dispatching patients or voluntary donors.
              </div>
            </div>

            <div className="space-y-4 text-xs text-[var(--text-secondary)]">
              <div className="bg-[var(--bg-surface-secondary)] p-4 rounded-lg border border-[var(--border-subtle)]">
                <div className="text-[10px] uppercase font-bold text-[var(--text-muted)] mb-1">
                  Physical Address
                </div>
                <div className="text-sm font-semibold text-[var(--text-primary)]">
                  {detailModalBank.address || 'Address not listed'}
                </div>
                <div className="text-xs text-[var(--text-muted)] mt-1">
                  {detailModalBank.city ? `${detailModalBank.city}, ` : ''}
                  {detailModalBank.district ? `District ${detailModalBank.district}, ` : ''}
                  {detailModalBank.state}
                  {detailModalBank.pincode ? ` - ${detailModalBank.pincode}` : ''}
                </div>
                {detailModalBank.isValidCoord ? (
                  <div className="text-[11px] text-[var(--color-success)] mt-2 flex items-center gap-1.5">
                    <span>✓ GPS Coordinates:</span>
                    <span className="font-mono">
                      {detailModalBank.lat}° N, {detailModalBank.lng}° E
                    </span>
                  </div>
                ) : (
                  <div className="text-[11px] text-[var(--text-muted)] mt-2">
                    Coordinates unplottable on map (Registered via postal directory).
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="bg-[var(--bg-surface-secondary)] p-3.5 rounded-lg border border-[var(--border-subtle)]">
                  <div className="text-[10px] uppercase font-bold text-[var(--text-muted)] mb-1">
                    Direct Contact Numbers
                  </div>
                  {detailModalBank.contactNo ? (
                    <a
                      href={`tel:${detailModalBank.contactNo}`}
                      className="text-sm font-bold text-[var(--text-primary)] hover:text-[var(--color-primary)] block"
                    >
                      📞 {detailModalBank.contactNo}
                    </a>
                  ) : (
                    <span className="text-sm text-[var(--text-muted)]">Not provided</span>
                  )}
                  {detailModalBank.mobile && (
                    <div className="text-xs text-[var(--text-secondary)] mt-1">
                      Mobile:{' '}
                      <a
                        href={`tel:${detailModalBank.mobile}`}
                        className="hover:underline font-mono"
                      >
                        {detailModalBank.mobile}
                      </a>
                    </div>
                  )}
                  {detailModalBank.helpline && (
                    <div className="text-xs text-[var(--color-success)] mt-1 font-mono">
                      Helpline: {detailModalBank.helpline}
                    </div>
                  )}
                </div>

                <div className="bg-[var(--bg-surface-secondary)] p-3.5 rounded-lg border border-[var(--border-subtle)]">
                  <div className="text-[10px] uppercase font-bold text-[var(--text-muted)] mb-1">
                    Electronic Contact
                  </div>
                  {detailModalBank.email ? (
                    <a
                      href={`mailto:${detailModalBank.email}`}
                      className="text-xs font-bold text-[var(--text-primary)] hover:text-[var(--color-primary)] block truncate"
                    >
                      ✉️ {detailModalBank.email}
                    </a>
                  ) : (
                    <span className="text-xs text-[var(--text-muted)]">
                      Email not listed
                    </span>
                  )}
                  {detailModalBank.website && (
                    <a
                      href={detailModalBank.website}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs text-[var(--color-info)] hover:underline mt-1.5 block truncate"
                    >
                      🔗 {detailModalBank.website}
                    </a>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="bg-[var(--bg-surface-secondary)] p-3 rounded-lg border border-[var(--border-subtle)] text-center">
                  <div className="text-[10px] uppercase font-bold text-[var(--text-muted)]">
                    Service Timing
                  </div>
                  <div className="text-xs font-bold text-[var(--text-primary)] mt-1">
                    {detailModalBank.serviceTime || '24x7'}
                  </div>
                </div>
                <div className="bg-[var(--bg-surface-secondary)] p-3 rounded-lg border border-[var(--border-subtle)] text-center">
                  <div className="text-[10px] uppercase font-bold text-[var(--text-muted)]">
                    Blood Components
                  </div>
                  <div
                    className={`text-xs font-bold mt-1 ${
                      detailModalBank.hasComponent
                        ? 'text-[var(--color-success)]'
                        : 'text-[var(--text-muted)]'
                    }`}
                  >
                    {detailModalBank.hasComponent ? 'Available' : 'No'}
                  </div>
                </div>
                <div className="bg-[var(--bg-surface-secondary)] p-3 rounded-lg border border-[var(--border-subtle)] text-center">
                  <div className="text-[10px] uppercase font-bold text-[var(--text-muted)]">
                    Apheresis Unit
                  </div>
                  <div
                    className={`text-xs font-bold mt-1 ${
                      detailModalBank.hasApheresis
                        ? 'text-[var(--color-primary)]'
                        : 'text-[var(--text-muted)]'
                    }`}
                  >
                    {detailModalBank.hasApheresis ? 'Enabled' : 'No'}
                  </div>
                </div>
              </div>

              {detailModalBank.nodalOfficer && (
                <div className="bg-[var(--bg-surface-secondary)] p-3.5 rounded-lg border border-[var(--border-subtle)]">
                  <div className="text-[10px] uppercase font-bold text-[var(--text-muted)] mb-1">
                    Nodal Officer in Charge
                  </div>
                  <div className="text-xs font-semibold text-[var(--text-primary)]">
                    {detailModalBank.nodalOfficer}{' '}
                    {detailModalBank.qualNodal
                      ? `(${detailModalBank.qualNodal})`
                      : ''}
                  </div>
                  {detailModalBank.emailNodal && (
                    <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                      Email: {detailModalBank.emailNodal}
                    </div>
                  )}
                  {detailModalBank.contactNodal && (
                    <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                      Contact: {detailModalBank.contactNodal}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="mt-6 pt-4 border-t border-[var(--border-subtle)] flex justify-end">
              <button
                onClick={() => setDetailModalBank(null)}
                className="px-5 py-2 rounded-md bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-secondary)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)] transition-colors"
              >
                Close Facility View
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
