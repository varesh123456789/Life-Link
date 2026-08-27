import { useState, useEffect, useMemo, useRef } from 'react';
import { INDIA_STATES_DATA, MAP_VIEWBOX, projectGeoToSvg, findStateGeo } from '../../data/indiaStatesGeo';
import { useTheme } from '../../context/ThemeContext';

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
  const { isDark } = useTheme();

  // ── Dataset loading ──────────────────────────────────────────────────────
  const [dataPayload, setDataPayload] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  // ── Filter & Search ──────────────────────────────────────────────────────
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedState, setSelectedState] = useState(null);
  const [selectedDistrict, setSelectedDistrict] = useState('');
  const [selectedCity, setSelectedCity] = useState('');

  // ── Map interaction ──────────────────────────────────────────────────────
  const [hoveredState, setHoveredState] = useState(null);
  const [activeBankPin, setActiveBankPin] = useState(null);
  const [detailModalBank, setDetailModalBank] = useState(null);

  // ── Directory scrollable list ─────────────────────────────────────────────
  const ITEMS_PER_PAGE = 20;
  const [currentPage, setCurrentPage] = useState(1);

  const searchInputRef = useRef(null);
  const directoryListRef = useRef(null);

  // ── Load dataset ──────────────────────────────────────────────────────────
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

  // ── State geo lookup ──────────────────────────────────────────────────────
  const selectedStateGeo = useMemo(() => {
    if (!selectedState) return null;
    return findStateGeo(selectedState);
  }, [selectedState]);

  const currentViewBox = useMemo(() => {
    if (selectedStateGeo?.viewBox) return selectedStateGeo.viewBox;
    return MAP_VIEWBOX.defaultViewBox;
  }, [selectedStateGeo]);

  // ── Districts / Cities dropdowns ──────────────────────────────────────────
  const availableDistricts = useMemo(() => {
    if (!dataPayload) return [];
    if (selectedState && dataPayload.stateStats[selectedState])
      return dataPayload.stateStats[selectedState].districts;
    const s = new Set();
    dataPayload.bloodBanks.forEach((b) => {
      if (b.district) s.add(b.district);
    });
    return Array.from(s).sort();
  }, [dataPayload, selectedState]);

  const availableCities = useMemo(() => {
    if (!dataPayload) return [];
    if (selectedState && dataPayload.stateStats[selectedState]) {
      if (selectedDistrict) {
        const s = new Set();
        dataPayload.bloodBanks.forEach((b) => {
          if (
            b.state === selectedState &&
            b.district?.toLowerCase() === selectedDistrict.toLowerCase() &&
            b.city
          )
            s.add(b.city);
        });
        return Array.from(s).sort();
      }
      return dataPayload.stateStats[selectedState].cities;
    }
    const s = new Set();
    dataPayload.bloodBanks.forEach((b) => {
      if (b.city) s.add(b.city);
    });
    return Array.from(s).sort();
  }, [dataPayload, selectedState, selectedDistrict]);

  // ── Search & Filter Logic ────────────────────────────────────────────────
  const filteredBanks = useMemo(() => {
    if (!dataPayload) return [];
    const q = searchQuery.trim().toLowerCase();

    // 1. Global National Search mode
    if (q) {
      return dataPayload.bloodBanks.filter((bank) => {
        const hit =
          bank.name.toLowerCase().includes(q) ||
          bank.address.toLowerCase().includes(q) ||
          bank.city.toLowerCase().includes(q) ||
          bank.district.toLowerCase().includes(q) ||
          bank.state.toLowerCase().includes(q) ||
          bank.pincode.includes(q);
        if (!hit) return false;

        // If user intentionally picks a district or city *while* searching, filter within it
        if (
          selectedDistrict &&
          bank.district.toLowerCase() !== selectedDistrict.toLowerCase()
        )
          return false;
        if (selectedCity && bank.city.toLowerCase() !== selectedCity.toLowerCase())
          return false;
        return true;
      });
    }

    // 2. Hierarchical State / District / City navigation mode
    return dataPayload.bloodBanks.filter((bank) => {
      if (selectedState && bank.state !== selectedState) return false;
      if (
        selectedDistrict &&
        bank.district.toLowerCase() !== selectedDistrict.toLowerCase()
      )
        return false;
      if (selectedCity && bank.city.toLowerCase() !== selectedCity.toLowerCase())
        return false;
      return true;
    });
  }, [dataPayload, searchQuery, selectedState, selectedDistrict, selectedCity]);

  // Reset page + pin when filters change
  useEffect(() => {
    setCurrentPage(1);
    setActiveBankPin(null);
    if (directoryListRef.current) directoryListRef.current.scrollTop = 0;
  }, [searchQuery, selectedState, selectedDistrict, selectedCity]);

  const totalPages = Math.ceil(filteredBanks.length / ITEMS_PER_PAGE) || 1;
  const paginatedBanks = useMemo(() => {
    const start = (currentPage - 1) * ITEMS_PER_PAGE;
    return filteredBanks.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredBanks, currentPage]);

  // ── Dynamic Statistics (National & State level) ──────────────────────────
  // Verified Hospitals count sourced from platform stats (24)
  const verifiedHospitalsCount = stats?.verified_hospitals || 24;

  const currentStats = useMemo(() => {
    if (!dataPayload)
      return {
        total: 0,
        states: 0,
        districts: 0,
        cities: 0,
        components: 0,
        verifiedHospitals: verifiedHospitalsCount,
      };

    if (selectedState && dataPayload.stateStats[selectedState]) {
      const stateBanks = dataPayload.bloodBanks.filter(
        (b) => b.state === selectedState
      );
      const dists = new Set(stateBanks.map((b) => b.district).filter(Boolean))
        .size;
      const cities = new Set(stateBanks.map((b) => b.city).filter(Boolean)).size;
      const comps = stateBanks.filter((b) => b.hasComponent).length;

      return {
        total: stateBanks.length,
        states: 1,
        districts: dists,
        cities: cities,
        components: comps,
        verifiedHospitals: verifiedHospitalsCount,
      };
    }

    // National
    return {
      total: dataPayload.metadata.totalRecords,
      states: dataPayload.metadata.totalStates,
      districts: dataPayload.metadata.totalDistricts,
      cities: dataPayload.metadata.totalCities,
      components: dataPayload.bloodBanks.filter((b) => b.hasComponent).length,
      verifiedHospitals: verifiedHospitalsCount,
    };
  }, [dataPayload, selectedState, verifiedHospitalsCount]);

  // ── National Overview Sampling (Performance Optimized) ───────────────────
  // Requirement 7: Fast, clean national district-level representative nodes.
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

  // ── State Zoomed Facility Pins ───────────────────────────────────────────
  // Requirements 6 & 8: Show all facilities of the active state with pins.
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

  // ── Handlers ──────────────────────────────────────────────────────────────
  const handleSearchChange = (val) => {
    setSearchQuery(val);
    // When typing a new search query, clear stale sub-filters so they don't block
    if (val.trim()) {
      setSelectedDistrict('');
      setSelectedCity('');
    }
  };

  const handleSelectState = (name) => {
    if (!name) {
      setSelectedState(null);
      setSelectedDistrict('');
      setSelectedCity('');
      setActiveBankPin(null);
      return;
    }
    setSelectedState(name);
    setSelectedDistrict('');
    setSelectedCity('');
    setActiveBankPin(null);
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setSelectedState(null);
    setSelectedDistrict('');
    setSelectedCity('');
    setActiveBankPin(null);
  };

  // Requirement 8: Clicking a search result focuses its state, zooms map, and opens details
  const handleSelectBankFromList = (bank) => {
    if (bank.state !== selectedState) {
      setSelectedState(bank.state);
      setSelectedDistrict('');
      setSelectedCity('');
    }
    if (bank.isValidCoord) {
      setActiveBankPin(bank);
    }
    setDetailModalBank(bank);
  };

  // ── State list for dropdown ───────────────────────────────────────────────
  const allStates = useMemo(() => {
    if (!dataPayload) return [];
    return Object.keys(dataPayload.stateStats).sort();
  }, [dataPayload]);

  // ── Category colour helper ────────────────────────────────────────────────
  const catStyle = (cat) => {
    if (cat === 'Government')
      return 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20';
    if (cat === 'Charity')
      return 'bg-blue-500/10 text-blue-400 border-blue-500/20';
    return 'bg-red-500/10 text-red-400 border-red-500/20';
  };

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <section
      id="network"
      className="py-20 lg:py-28 bg-[#070708] relative overflow-hidden text-white"
    >
      {/* Ambient glows */}
      <div className="absolute top-1/4 -left-48 w-96 h-96 bg-[#C8102E]/10 rounded-full blur-[140px] pointer-events-none" />
      <div className="absolute top-2/3 -right-48 w-96 h-96 bg-[#E21A3A]/10 rounded-full blur-[140px] pointer-events-none" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        {/* ── Section Header ── */}
        <div className="text-center max-w-2xl mx-auto mb-10">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-[#14171A] border border-white/10 text-[11px] font-bold uppercase tracking-wider text-[#E21A3A] mb-4">
            <span className="w-2 h-2 rounded-full bg-[#22C55E] animate-pulse" />
            Blood-Bank Directory
          </div>
          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-white tracking-tight homepage-heading mb-4 uppercase">
            India, Connected by Blood.
          </h2>
          <p className="text-sm sm:text-base text-[#C8CDD2] leading-relaxed">
            Explore the blood-bank network across India. Select a state to
            discover the centres and network around you.
          </p>
        </div>

        {/* ── Main Panel: Map (left) + Directory sidebar (right) ── */}
        <div className="bg-[#0D1013] border border-white/10 rounded-3xl shadow-2xl overflow-hidden">
          <div className="flex flex-col lg:flex-row">
            {/* ════ LEFT: Interactive India Map ════ */}
            <div className="lg:w-[58%] border-b lg:border-b-0 lg:border-r border-white/8 flex flex-col">
              {/* Map header */}
              <div className="px-5 py-3.5 border-b border-white/8 flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs text-[#7F878F]">
                  <span className="font-bold text-white uppercase tracking-wider text-[11px]">
                    Interactive India Map
                  </span>
                  <span className="text-[#4A5158]">·</span>
                  <span>Select any state or UT to view its blood-bank network.</span>
                </div>
                {selectedState && (
                  <button
                    onClick={() => handleSelectState(null)}
                    className="map-back-btn text-[11px] text-[#E21A3A] hover:text-white bg-[#14171A] border border-white/10 hover:border-[#E21A3A] px-2.5 py-1 rounded-lg transition-all flex items-center gap-1 flex-shrink-0"
                  >
                    ← Back to India View
                  </button>
                )}
              </div>

              {/* SVG Map canvas */}
              <div className="relative flex-1 min-h-[420px] lg:min-h-0 flex items-center justify-center bg-[#0A0C0E] p-3 sm:p-5">
                {isLoading ? (
                  <div className="text-[#7F878F] text-sm animate-pulse py-24">
                    Loading blood bank network…
                  </div>
                ) : (
                  <svg
                    viewBox={currentViewBox}
                    className="w-full h-full max-h-[680px] transition-all duration-700 ease-out"
                    preserveAspectRatio="xMidYMid meet"
                    style={{ display: 'block' }}
                  >
                    <defs>
                      <filter
                        id="glow-red"
                        x="-20%"
                        y="-20%"
                        width="140%"
                        height="140%"
                      >
                        <feGaussianBlur stdDeviation="8" result="blur" />
                        <feComposite
                          in="SourceGraphic"
                          in2="blur"
                          operator="over"
                        />
                      </filter>
                    </defs>

                    {/* State polygons */}
                    <g>
                      {INDIA_STATES_DATA.map((geo) => {
                        const isSelected =
                          selectedState?.toLowerCase() ===
                          geo.name.toLowerCase();
                        const isHovered = hoveredState === geo.name;
                        const bankCount =
                          dataPayload?.stateStats[geo.name]?.totalBanks || 0;
                        return (
                          <path
                            key={geo.id}
                            id={geo.id}
                            d={geo.d}
                            tabIndex={0}
                            role="button"
                            aria-label={`${geo.name}, ${bankCount} blood banks`}
                            className={`map-state-path cursor-pointer ${
                              isSelected ? 'is-selected' : ''
                            }`}
                            fill={
                              isSelected
                                ? (isDark ? '#C8102E' : '#167D72')
                                : isHovered
                                ? (isDark ? '#3A141A' : '#E1ECE9')
                                : isDark
                                ? (bankCount > 150
                                  ? '#1A2228'
                                  : bankCount > 50
                                  ? '#161C20'
                                  : '#121518')
                                : (bankCount > 150
                                  ? '#BACBC7'
                                  : bankCount > 50
                                  ? '#CCD7D4'
                                  : '#D8E2DF')
                            }
                            stroke={
                              isSelected
                                ? '#FFFFFF'
                                : isHovered
                                ? (isDark ? '#C8102E' : '#167D72')
                                : (isDark
                                  ? 'rgba(255, 255, 255, 0.18)'
                                  : '#A9BBB6')
                            }
                            strokeWidth={
                              isSelected ? '2.5' : isHovered ? '1.8' : '0.8'
                            }
                            strokeLinejoin="round"
                            onClick={() => handleSelectState(geo.name)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                handleSelectState(geo.name);
                              }
                            }}
                            onMouseEnter={() => setHoveredState(geo.name)}
                            onMouseLeave={() => setHoveredState(null)}
                          >
                            <title>{`${geo.name}: ${bankCount} Blood Banks`}</title>
                          </path>
                        );
                      })}
                    </g>

                    {/* National overview network dots */}
                    {!selectedState && (
                      <g className="national-dots-group pointer-events-none">
                        {nationalOverviewPins.map((pin) => (
                          <g key={pin.id}>
                            <circle
                              cx={pin.svgX}
                              cy={pin.svgY}
                              r={3.8}
                              fill="#E21A3A"
                              opacity={0.85}
                            />
                            <circle
                              cx={pin.svgX}
                              cy={pin.svgY}
                              r={1.8}
                              fill="#FFFFFF"
                              opacity={0.9}
                            />
                          </g>
                        ))}
                      </g>
                    )}

                    {/* State zoomed facility pins */}
                    {selectedState && (
                      <g className="state-pins-group">
                        {activeStatePins.map((pin) => {
                          const active = activeBankPin?.id === pin.id;
                          return (
                            <g
                              key={pin.id}
                              className="cursor-pointer"
                              onClick={(e) => {
                                e.stopPropagation();
                                setActiveBankPin(pin);
                                setDetailModalBank(pin);
                              }}
                            >
                              <circle
                                cx={pin.svgX}
                                cy={pin.svgY}
                                r={active ? 14 : 7}
                                fill={
                                  pin.hasComponent
                                    ? 'rgba(34,197,94,0.35)'
                                    : 'rgba(226,26,58,0.4)'
                                }
                                className="animate-ping"
                                style={{
                                  animationDuration: active ? '1s' : '3s',
                                }}
                              />
                              <circle
                                cx={pin.svgX}
                                cy={pin.svgY}
                                r={active ? 6 : 4}
                                fill={pin.hasComponent ? '#22C55E' : '#E21A3A'}
                                stroke="#FFFFFF"
                                strokeWidth={active ? '2' : '1'}
                              />
                            </g>
                          );
                        })}
                      </g>
                    )}
                  </svg>
                )}

                {/* Hover badge */}
                {(hoveredState || selectedState) && (
                  <div className="absolute bottom-4 left-4 bg-[#070708]/90 backdrop-blur-sm border border-white/10 rounded-xl px-3 py-2 text-xs shadow-lg flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-[#E21A3A] flex-shrink-0" />
                    <span className="font-bold text-white">
                      {hoveredState || selectedState}
                    </span>
                    <span className="text-[#7F878F]">
                      (
                      {dataPayload?.stateStats[hoveredState || selectedState]
                        ?.totalBanks || 0}{' '}
                      Banks)
                    </span>
                  </div>
                )}
              </div>

              {/* Legend row + state jump dropdown */}
              <div className="px-5 py-3.5 border-t border-white/8 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-4 text-[11px] text-[#7F878F]">
                  <span className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#E21A3A] flex-shrink-0" />
                    Each point represents directory coverage.
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="state-jump"
                    className="text-[11px] text-[#7F878F] flex-shrink-0"
                  >
                    Jump to a state or UT
                  </label>
                  <select
                    id="state-jump"
                    value={selectedState || ''}
                    onChange={(e) => handleSelectState(e.target.value || null)}
                    className="bg-[#14171A] border border-white/15 text-white text-xs rounded-lg px-3 py-1.5 focus:outline-none focus:border-[#C8102E] transition-all"
                  >
                    <option value="">All India</option>
                    {allStates.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Source note */}
              <div className="px-5 py-2.5 bg-[#080A0C] border-t border-white/5 flex items-center justify-between text-[10px] text-[#4A5158]">
                <span>
                  {filteredBanks.length.toLocaleString()} directory records ·{' '}
                  {dataPayload?.bloodBanks.filter((b) => b.isValidCoord).length.toLocaleString() || 2439}{' '}
                  map-ready coordinates
                </span>
                <span>
                  State boundaries sourced exclusively for the LifeLink network
                  map
                </span>
              </div>
            </div>

            {/* ════ RIGHT: Stats + Search + Directory ════ */}
            <div className="lg:w-[42%] flex flex-col min-h-0">
              {/* ── Stats header ── */}
              <div className="px-6 pt-6 pb-4 border-b border-white/8">
                <div className="text-[10px] font-bold uppercase tracking-widest text-[#7F878F] mb-1">
                  {selectedState ? 'State Directory' : 'National Directory'}
                </div>
                <div className="text-xl font-extrabold text-white mb-3 homepage-heading uppercase">
                  {selectedState || 'India'}
                </div>

                {/* Primary stat: Total */}
                <div className="mb-4">
                  <span className="text-4xl font-extrabold text-white">
                    {currentStats.total.toLocaleString()}
                  </span>
                  <span className="text-[#7F878F] text-sm ml-2">blood banks</span>
                </div>

                {/* Secondary stats row: 4 metrics */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div className="bg-[#14171A] p-2.5 rounded-xl border border-white/5">
                    <div className="text-base font-bold text-white">
                      {selectedState
                        ? currentStats.districts
                        : currentStats.states}
                    </div>
                    <div className="text-[9.5px] uppercase text-[#7F878F] tracking-wider mt-0.5">
                      {selectedState ? 'Districts' : 'States'}
                    </div>
                  </div>
                  <div className="bg-[#14171A] p-2.5 rounded-xl border border-white/5">
                    <div className="text-base font-bold text-white">
                      {currentStats.cities.toLocaleString()}
                    </div>
                    <div className="text-[9.5px] uppercase text-[#7F878F] tracking-wider mt-0.5">
                      Cities
                    </div>
                  </div>
                  <div className="bg-[#14171A] p-2.5 rounded-xl border border-white/5">
                    <div className="text-base font-bold text-[#22C55E]">
                      {currentStats.components.toLocaleString()}
                    </div>
                    <div className="text-[9.5px] uppercase text-[#7F878F] tracking-wider mt-0.5">
                      Components
                    </div>
                  </div>
                  <div className="bg-[#14171A] p-2.5 rounded-xl border border-white/5">
                    <div className="text-base font-bold text-[#E21A3A]">
                      {currentStats.verifiedHospitals.toLocaleString()}
                    </div>
                    <div className="text-[9.5px] uppercase text-[#7F878F] tracking-wider mt-0.5">
                      Verified Hospitals
                    </div>
                  </div>
                </div>
              </div>

              {/* ── Find a Centre search ── */}
              <div className="px-6 py-4 border-b border-white/8">
                <div className="text-[10px] font-bold uppercase tracking-widest text-[#7F878F] mb-2.5">
                  Find a Centre
                </div>

                {/* Search box */}
                <div className="relative mb-3">
                  <label htmlFor="dir-search" className="sr-only">
                    Search blood banks
                  </label>
                  <input
                    id="dir-search"
                    ref={searchInputRef}
                    type="text"
                    value={searchQuery}
                    onChange={(e) => handleSearchChange(e.target.value)}
                    placeholder="Search city, district or blood bank"
                    className="w-full bg-[#14171A] border border-white/10 rounded-xl pl-9 pr-8 py-2.5 text-sm text-white placeholder-[#4A5158] focus:outline-none focus:border-[#C8102E] focus:ring-1 focus:ring-[#C8102E] transition-all"
                  />
                  <span className="absolute left-3 top-2.5 text-[#4A5158] text-sm pointer-events-none">
                    🔍
                  </span>
                  {searchQuery && (
                    <button
                      onClick={() => handleSearchChange('')}
                      aria-label="Clear search"
                      className="absolute right-3 top-2.5 text-[#4A5158] hover:text-white text-xs"
                    >
                      ✕
                    </button>
                  )}
                </div>

                {/* Note */}
                <p className="text-[10px] text-[#4A5158] mb-2.5">
                  Search spans the national directory, so it is never limited to
                  a previously selected state.
                </p>

                {/* District + City dropdowns */}
                <div className="flex gap-2">
                  <div className="flex-1">
                    <label htmlFor="dir-district" className="sr-only">
                      All districts
                    </label>
                    <select
                      id="dir-district"
                      value={selectedDistrict}
                      onChange={(e) => setSelectedDistrict(e.target.value)}
                      disabled={availableDistricts.length === 0}
                      className="w-full bg-[#14171A] border border-white/10 text-white text-xs rounded-lg px-3 py-2 focus:outline-none focus:border-[#C8102E] transition-all disabled:opacity-40"
                    >
                      <option value="">All districts</option>
                      {availableDistricts.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex-1">
                    <label htmlFor="dir-city" className="sr-only">
                      All cities
                    </label>
                    <select
                      id="dir-city"
                      value={selectedCity}
                      onChange={(e) => setSelectedCity(e.target.value)}
                      disabled={availableCities.length === 0}
                      className="w-full bg-[#14171A] border border-white/10 text-white text-xs rounded-lg px-3 py-2 focus:outline-none focus:border-[#C8102E] transition-all disabled:opacity-40"
                    >
                      <option value="">All cities</option>
                      {availableCities.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Reset link */}
                {(selectedState ||
                  selectedDistrict ||
                  selectedCity ||
                  searchQuery) && (
                  <button
                    onClick={handleResetFilters}
                    className="mt-2 text-[11px] text-[#E21A3A] hover:underline font-semibold flex items-center gap-1"
                  >
                    ↺ Reset Filters
                  </button>
                )}
              </div>

              {/* ── Directory Results (scrollable) ── */}
              <div className="flex flex-col flex-1 min-h-0">
                <div className="px-6 pt-3.5 pb-2 flex items-center justify-between">
                  <div className="text-[10px] font-bold uppercase tracking-widest text-[#7F878F]">
                    Directory Results
                  </div>
                  <div className="text-[10px] text-[#4A5158]">
                    {filteredBanks.length.toLocaleString()}{' '}
                    {searchQuery.trim()
                      ? 'centres found'
                      : selectedState
                      ? `centres in ${selectedState}`
                      : 'centres found'}
                  </div>
                </div>

                {/* Scrollable list */}
                <div
                  ref={directoryListRef}
                  className="flex-1 overflow-y-auto custom-scrollbar px-6 pb-4"
                  style={{ maxHeight: '420px' }}
                >
                  {paginatedBanks.length === 0 ? (
                    <div className="text-center py-12 text-[#4A5158] text-sm">
                      <div className="text-3xl mb-2">🔍</div>
                      <div className="font-semibold text-white text-xs mb-1">
                        No results
                      </div>
                      <div className="text-[11px]">
                        Try different filters or reset to browse all.
                      </div>
                      <button
                        onClick={handleResetFilters}
                        className="mt-3 px-4 py-1.5 rounded-lg bg-[#C8102E] text-white text-xs font-semibold hover:bg-[#A60D24] transition-all"
                      >
                        Reset
                      </button>
                    </div>
                  ) : (
                    <div className="divide-y divide-white/5">
                      {paginatedBanks.map((bank) => (
                        <div
                          key={bank.id}
                          className="py-3 flex items-start justify-between gap-3 cursor-pointer hover:bg-white/2 rounded-lg px-1 -mx-1 transition-all group"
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
                            {/* Name */}
                            <div className="text-xs font-semibold text-white group-hover:text-[#E21A3A] transition-colors leading-snug line-clamp-2 mb-1">
                              {bank.name}
                            </div>
                            {/* Location */}
                            <div className="text-[10px] text-[#7F878F]">
                              {bank.city ? `${bank.city}, ` : ''}
                              {bank.state}
                            </div>
                            {/* Feature badges */}
                            <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                              <span
                                className={`text-[9px] font-bold uppercase tracking-wider border px-1.5 py-0.5 rounded ${catStyle(
                                  bank.category
                                )}`}
                              >
                                {bank.category}
                              </span>
                              {is24x7Facility(bank) ? (
                                <span className="text-[9px] font-bold text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-1.5 py-0.5 rounded">
                                  24×7
                                </span>
                              ) : (
                                bank.serviceTime && (
                                  <span className="text-[9px] text-[#7F878F] bg-white/5 px-1.5 py-0.5 rounded">
                                    {bank.serviceTime}
                                  </span>
                                )
                              )}
                              <span className="text-[9px] text-[#7F878F]">
                                Components: {bank.hasComponent ? 'YES' : 'NO'}
                              </span>
                            </div>
                          </div>
                          {/* Map locate arrow */}
                          <div className="flex-shrink-0 pt-0.5">
                            {bank.isValidCoord && (
                              <span className="text-[#4A5158] group-hover:text-[#E21A3A] text-xs transition-colors">
                                ›
                              </span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Pagination */}
                {totalPages > 1 && (
                  <div className="px-6 py-3 border-t border-white/8 flex items-center justify-between text-xs">
                    <button
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      disabled={currentPage === 1}
                      className="px-3 py-1 rounded-lg bg-[#14171A] border border-white/10 text-white hover:border-[#C8102E] transition-all disabled:opacity-30 disabled:cursor-not-allowed"
                    >
                      ← Prev
                    </button>
                    <span className="text-[#7F878F]">
                      {currentPage} / {totalPages}
                    </span>
                    <button
                      onClick={() =>
                        setCurrentPage((p) => Math.min(totalPages, p + 1))
                      }
                      disabled={currentPage === totalPages}
                      className="px-3 py-1 rounded-lg bg-[#14171A] border border-white/10 text-white hover:border-[#C8102E] transition-all disabled:opacity-30 disabled:cursor-not-allowed"
                    >
                      Next →
                    </button>
                  </div>
                )}

                {/* Bottom note */}
                <div className="px-6 py-2.5 border-t border-white/5 text-[10px] text-[#4A5158]">
                  Showing the leading centres. Refine your search to narrow the
                  directory.
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ── Detail Modal ── */}
      {detailModalBank && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
          <div
            className="bg-[#0D1013] border border-white/15 rounded-3xl max-w-2xl w-full p-6 sm:p-8 max-h-[90vh] overflow-y-auto shadow-2xl relative custom-scrollbar"
            role="dialog"
            aria-modal="true"
            aria-labelledby="modal-bank-name"
          >
            {/* Close */}
            <button
              onClick={() => setDetailModalBank(null)}
              aria-label="Close details"
              className="absolute top-5 right-5 w-8 h-8 rounded-full bg-white/5 hover:bg-white/10 border border-white/10 flex items-center justify-center text-white text-sm transition-all"
            >
              ✕
            </button>

            {/* Header */}
            <div className="mb-4 pr-10">
              <div className="flex items-center gap-2 mb-1.5">
                <span
                  className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded border ${catStyle(
                    detailModalBank.category
                  )}`}
                >
                  {detailModalBank.category}
                </span>
                <span className="text-xs text-[#7F878F]">
                  License: {detailModalBank.licenseNum || 'Registered'}
                </span>
              </div>
              <h3
                id="modal-bank-name"
                className="text-xl sm:text-2xl font-bold text-white homepage-heading"
              >
                {detailModalBank.name}
              </h3>
            </div>

            {/* Notice */}
            <div className="bg-[#14171A] border border-white/5 rounded-2xl p-3.5 mb-6 text-xs text-[#C8CDD2] flex items-start gap-2.5">
              <span className="text-base">ℹ️</span>
              <div>
                <strong>Official Directory Entry:</strong> Operating hours and
                emergency stock vary. Always call the facility before
                dispatching patients or donors.
              </div>
            </div>

            {/* Details */}
            <div className="space-y-4 text-xs text-[#C8CDD2]">
              {/* Address */}
              <div className="bg-[#14171A] p-4 rounded-xl border border-white/5">
                <div className="text-[10px] uppercase font-bold text-[#7F878F] mb-1">
                  Physical Location & Address
                </div>
                <div className="text-sm font-semibold text-white">
                  {detailModalBank.address || 'Address not listed'}
                </div>
                <div className="text-xs text-[#7F878F] mt-1">
                  {detailModalBank.city ? `${detailModalBank.city}, ` : ''}
                  {detailModalBank.district
                    ? `District ${detailModalBank.district}, `
                    : ''}
                  {detailModalBank.state}
                  {detailModalBank.pincode
                    ? ` - ${detailModalBank.pincode}`
                    : ''}
                </div>
                {detailModalBank.isValidCoord ? (
                  <div className="text-[11px] text-[#22C55E] mt-2 flex items-center gap-1.5">
                    <span>✓ GPS Coordinates Verified:</span>
                    <span className="font-mono">
                      {detailModalBank.lat}° N, {detailModalBank.lng}° E
                    </span>
                  </div>
                ) : (
                  <div className="text-[11px] text-[#7F878F] mt-2">
                    Coordinates unplottable on map (Registered via postal
                    directory).
                  </div>
                )}
              </div>

              {/* Contact */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="bg-[#14171A] p-3.5 rounded-xl border border-white/5">
                  <div className="text-[10px] uppercase font-bold text-[#7F878F] mb-1">
                    Contact Numbers
                  </div>
                  {detailModalBank.contactNo ? (
                    <a
                      href={`tel:${detailModalBank.contactNo}`}
                      className="text-sm font-bold text-white hover:text-[#E21A3A] block"
                    >
                      📞 {detailModalBank.contactNo}
                    </a>
                  ) : (
                    <span className="text-sm text-[#7F878F]">Not provided</span>
                  )}
                  {detailModalBank.mobile && (
                    <div className="text-xs text-[#C8CDD2] mt-1">
                      Mobile:{' '}
                      <a
                        href={`tel:${detailModalBank.mobile}`}
                        className="hover:underline"
                      >
                        {detailModalBank.mobile}
                      </a>
                    </div>
                  )}
                  {detailModalBank.helpline && (
                    <div className="text-xs text-[#22C55E] mt-1">
                      Helpline: {detailModalBank.helpline}
                    </div>
                  )}
                </div>

                <div className="bg-[#14171A] p-3.5 rounded-xl border border-white/5">
                  <div className="text-[10px] uppercase font-bold text-[#7F878F] mb-1">
                    Online & Electronic Mail
                  </div>
                  {detailModalBank.email ? (
                    <a
                      href={`mailto:${detailModalBank.email}`}
                      className="text-xs font-bold text-white hover:text-[#E21A3A] block truncate"
                    >
                      ✉️ {detailModalBank.email}
                    </a>
                  ) : (
                    <span className="text-xs text-[#7F878F]">
                      Email not listed
                    </span>
                  )}
                  {detailModalBank.website && (
                    <a
                      href={detailModalBank.website}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs text-[#3B82F6] hover:underline mt-1.5 block truncate"
                    >
                      🔗 {detailModalBank.website}
                    </a>
                  )}
                </div>
              </div>

              {/* Capabilities */}
              <div className="grid grid-cols-3 gap-3">
                <div className="bg-[#14171A] p-3 rounded-xl border border-white/5 text-center">
                  <div className="text-[10px] uppercase font-bold text-[#7F878F]">
                    Service Timing
                  </div>
                  <div className="text-xs font-bold text-white mt-1">
                    {detailModalBank.serviceTime || '24x7'}
                  </div>
                </div>
                <div className="bg-[#14171A] p-3 rounded-xl border border-white/5 text-center">
                  <div className="text-[10px] uppercase font-bold text-[#7F878F]">
                    Blood Components
                  </div>
                  <div
                    className={`text-xs font-bold mt-1 ${
                      detailModalBank.hasComponent
                        ? 'text-[#22C55E]'
                        : 'text-[#7F878F]'
                    }`}
                  >
                    {detailModalBank.hasComponent ? 'Available' : 'No'}
                  </div>
                </div>
                <div className="bg-[#14171A] p-3 rounded-xl border border-white/5 text-center">
                  <div className="text-[10px] uppercase font-bold text-[#7F878F]">
                    Apheresis Unit
                  </div>
                  <div
                    className={`text-xs font-bold mt-1 ${
                      detailModalBank.hasApheresis
                        ? 'text-[#E21A3A]'
                        : 'text-[#7F878F]'
                    }`}
                  >
                    {detailModalBank.hasApheresis ? 'Enabled' : 'No'}
                  </div>
                </div>
              </div>

              {/* Nodal Officer */}
              {detailModalBank.nodalOfficer && (
                <div className="bg-[#14171A] p-3.5 rounded-xl border border-white/5">
                  <div className="text-[10px] uppercase font-bold text-[#7F878F] mb-1">
                    Nodal Officer in Charge
                  </div>
                  <div className="text-xs font-semibold text-white">
                    {detailModalBank.nodalOfficer}{' '}
                    {detailModalBank.qualNodal
                      ? `(${detailModalBank.qualNodal})`
                      : ''}
                  </div>
                  {detailModalBank.emailNodal && (
                    <div className="text-[11px] text-[#7F878F] mt-0.5">
                      Email: {detailModalBank.emailNodal}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Close footer */}
            <div className="mt-6 pt-4 border-t border-white/10 flex justify-end">
              <button
                onClick={() => setDetailModalBank(null)}
                className="px-5 py-2 rounded-xl bg-[#14171A] hover:bg-white/10 border border-white/10 text-xs font-semibold text-white transition-all"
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
