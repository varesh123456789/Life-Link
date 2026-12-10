import { useState, useEffect, useMemo, useCallback } from 'react';
import { supabase } from '../lib/supabaseClient';
import { Navbar } from '../components/common/Navbar';
import { HomeFooter } from '../components/homepage/HomeFooter';
import { useTheme } from '../context/ThemeContext';

// ─── Constants ────────────────────────────────────────────────────────────────
const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const COMPONENTS = [
  { key: 'WB',   label: 'Whole Blood',              short: 'Whole Blood' },
  { key: 'PRBC', label: 'Packed Red Blood Cells',   short: 'Packed RBC'  },
  { key: 'FFP',  label: 'Fresh Frozen Plasma',      short: 'FFP'         },
  { key: 'PL',   label: 'Plasma',                   short: 'Plasma'      },
  { key: 'PLT',  label: 'Platelet Concentrate',     short: 'Platelets'   },
  { key: 'SDP',  label: 'Single Donor Platelets',   short: 'SDP'         },
  { key: 'RDP',  label: 'Random Donor Platelets',   short: 'RDP'         },
  { key: 'CP',   label: 'Cryoprecipitate',          short: 'Cryo'        },
];

const CATEGORY_LABELS = {
  government: 'GOVERNMENT',
  public:     'GOVERNMENT',
  charitable: 'CHARITABLE / VOLUNTARY',
  trust:      'CHARITABLE / VOLUNTARY',
  society:    'CHARITABLE / VOLUNTARY',
  voluntary:  'CHARITABLE / VOLUNTARY',
  'red cross':'RED CROSS',
  private:    'PRIVATE',
};

// ─── Helpers ──────────────────────────────────────────────────────────────────
function getCleanBankName(bank) {
  if (!bank?.name) return 'Blood Centre';
  let name = bank.name.trim();
  if (/^[-,\s]*$/.test(name) || name.toLowerCase() === 'null') {
    return [bank.district, bank.city, bank.state].filter(Boolean)[0]
      ? `${[bank.district || bank.city].filter(Boolean)[0]} Blood Centre`
      : 'Regional Blood Centre';
  }
  return name.replace(/^[-,\s/]+|[-,\s/]+$/g, '').trim() || 'Blood Centre';
}

function getCategoryLabel(cat) {
  const c = (cat || '').toLowerCase();
  for (const [k, v] of Object.entries(CATEGORY_LABELS)) {
    if (c.includes(k)) return v;
  }
  return 'PRIVATE';
}

function getCityDisplay(bank) {
  const c = bank.city || bank.district || '';
  if (!c || /^[-,\s]*$/.test(c) || c.toLowerCase() === 'null') return '';
  return c.trim();
}

function getAddress(bank) {
  const a = bank.address || '';
  if (!a || /^[-,\s]*$/.test(a) || a.toLowerCase() === 'null') return '';
  return a.trim();
}

// ─── Stock Matrix Modal ────────────────────────────────────────────────────────
function StockModal({ bank, stockData, onClose }) {
  useEffect(() => {
    const esc = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [onClose]);

  const categoryLabel = getCategoryLabel(bank.category || bank.facility_type);
  const cityDisplay   = getCityDisplay(bank);
  const cleanName     = getCleanBankName(bank);
  const address       = getAddress(bank);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Stock details for ${cleanName}`}
    >
      <div
        className="w-full max-w-4xl max-h-[90vh] overflow-y-auto flex flex-col bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal header */}
        <div className="px-6 py-4 flex items-start justify-between gap-4 border-b border-[var(--border-subtle)]">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5 mb-1.5 flex-wrap">
              <span className="text-xs font-medium text-[var(--text-secondary)] bg-[var(--bg-surface-secondary)] border border-[var(--border-subtle)] rounded-md px-2 py-0.5">
                {categoryLabel}
              </span>
              {bank.phone && bank.phone !== '-' && (
                <span className="text-xs font-mono tabular-nums text-[var(--text-muted)]">
                  {bank.phone}
                </span>
              )}
            </div>
            <h2 className="text-lg font-semibold text-[var(--text-primary)] leading-snug">
              {cleanName}
            </h2>
            {address && (
              <p className="text-xs text-[var(--text-muted)] mt-1">
                {address}
              </p>
            )}
            {(cityDisplay || bank.state) && (
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                {[cityDisplay, bank.state].filter(Boolean).join(', ')}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-secondary)] transition-colors duration-150 shrink-0 cursor-pointer"
            aria-label="Close stock details"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Matrix */}
        <div className="px-6 py-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <p className="text-xs font-medium text-[var(--text-secondary)]">
              Blood component availability
            </p>
            {stockData?.lastUpdated && (
              <p className="text-xs text-[var(--text-muted)]">
                Updated{' '}
                <span className="font-medium tabular-nums text-[var(--text-secondary)]">
                  {new Date(stockData.lastUpdated).toLocaleDateString('en-IN', {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </p>
            )}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-[var(--border-subtle)]">
                  <th className="text-left py-2.5 pr-4 font-medium text-[var(--text-muted)]">
                    Component
                  </th>
                  {BLOOD_GROUPS.map((g) => (
                    <th
                      key={g}
                      className="text-center py-2.5 px-2 font-semibold text-[var(--color-primary)]"
                    >
                      {g}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {COMPONENTS.map((comp) => {
                  const compData = stockData?.byComponent?.[comp.label] || stockData?.byComponent?.[comp.short] || {};
                  return (
                    <tr key={comp.key}>
                      <td className="py-2.5 pr-4 font-medium text-[var(--text-secondary)]">
                        {comp.label}
                      </td>
                      {BLOOD_GROUPS.map((g) => {
                        const units = Number(compData[g] || 0);
                        return (
                          <td key={g} className="text-center py-2.5 px-2">
                            {units > 0 ? (
                              <span className="inline-block font-medium font-mono tabular-nums text-xs px-2 py-0.5 rounded-md text-emerald-700 dark:text-emerald-400 bg-emerald-500/10">
                                {units}
                              </span>
                            ) : (
                              <span className="text-[var(--text-muted)]">—</span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {!stockData && (
            <div className="mt-4 p-3.5 text-center text-xs text-[var(--text-muted)] bg-[var(--bg-surface-secondary)] rounded-lg border border-[var(--border-subtle)]">
              No current stock data reported for this facility
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs border-t border-[var(--border-subtle)] text-[var(--text-muted)]">
          <span>
            National helpline <span className="font-medium tabular-nums text-[var(--text-secondary)]">104 / 1910</span>
          </span>
          {bank.phone && bank.phone !== '-' && (
            <a
              href={`tel:${bank.phone}`}
              className="inline-flex items-center gap-1.5 font-medium px-4 py-2 rounded-lg bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white text-xs transition-colors duration-150"
            >
              <span>Call facility</span>
              <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M5 12h14m-7-7 7 7-7 7" />
              </svg>
            </a>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Main Page ─────────────────────────────────────────────────────────────────
export const BloodBankDirectoryPage = () => {
  const { theme } = useTheme();
  const isLight = theme === 'light';

  // ── State ────────────────────────────────────────────────────────────────────
  const [allBanks, setAllBanks]     = useState([]);
  const [loading, setLoading]       = useState(true);
  const [loadError, setLoadError]   = useState(null);

  const [searchQuery, setSearchQuery]       = useState('');
  const [selectedState, setSelectedState]   = useState('');
  const [selectedCity, setSelectedCity]     = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [currentPage, setCurrentPage]       = useState(1);
  const PER_PAGE = 15;

  const [activeModal, setActiveModal]   = useState(null);
  const [stockMap, setStockMap]         = useState({});
  const [stockLoading, setStockLoading] = useState(false);

  // ── Color tokens ─────────────────────────────────────────────────────────────
  const colors = isLight
    ? {
        bg:              '#F6F4F1',
        surface:         '#FFFFFF',
        surfaceSecondary:'#F3F1EE',
        textPrimary:     '#171518',
        textSecondary:   '#444044',
        textMuted:       '#817B75',
        border:          '#D8D3CE',
        borderSubtle:    '#E8E4DF',
        brand:           '#B51F28',
        filterBg:        '#FAFAF8',
        headerBg:        '#F0EDE9',
        rowHover:        '#F7F5F2',
      }
    : {
        bg:              '#0B0A0D',
        surface:         '#0F0E12',
        surfaceSecondary:'#141218',
        textPrimary:     '#EDEAE4',
        textSecondary:   '#A09A94',
        textMuted:       '#5C5650',
        border:          '#222026',
        borderSubtle:    '#1A1820',
        brand:           '#C0212B',
        filterBg:        '#0C0B0F',
        headerBg:        '#111016',
        rowHover:        '#141318',
      };

  // ── Fetch all banks in parallel ───────────────────────────────────────────────
  useEffect(() => {
    let alive = true;
    (async () => {
      setLoading(true);
      setLoadError(null);
      try {
        const PAGE_SIZE = 1000;
        const { data: firstPage, count, error: firstErr } = await supabase
          .from('blood_banks')
          .select('id,source_id,name,city,district,state,address,pincode,phone,category,facility_type,component_enabled,verified,latitude,longitude', { count: 'exact' })
          .not('name', 'eq', '-, -')
          .order('name')
          .range(0, PAGE_SIZE - 1);
        if (firstErr) throw firstErr;

        const allRows = [...(firstPage || [])];
        if (count && count > PAGE_SIZE && alive) {
          const remainingOffsets = [];
          for (let offset = PAGE_SIZE; offset < count; offset += PAGE_SIZE) {
            remainingOffsets.push(offset);
          }
          const restPages = await Promise.all(
            remainingOffsets.map((offset) =>
              supabase
                .from('blood_banks')
                .select('id,source_id,name,city,district,state,address,pincode,phone,category,facility_type,component_enabled,verified,latitude,longitude')
                .not('name', 'eq', '-, -')
                .order('name')
                .range(offset, offset + PAGE_SIZE - 1)
            )
          );
          restPages.forEach(({ data }) => {
            if (data?.length) allRows.push(...data);
          });
        }
        const combined = allRows.filter(b => b.name && !/^[-,\s]*$/.test(b.name));

        if (alive) { setAllBanks(combined); setLoading(false); }
      } catch (err) {
        if (alive) { setLoadError('Failed to load. Please refresh.'); setLoading(false); }
      }
    })();
    return () => { alive = false; };
  }, []);

  // ── Derived filter lists ───────────────────────────────────────────────────────
  const availableStates = useMemo(() => {
    const s = new Set();
    allBanks.forEach(b => { if (b.state && !/^[-,\s]*$/.test(b.state)) s.add(b.state.trim()); });
    return [...s].sort();
  }, [allBanks]);

  const availableCities = useMemo(() => {
    if (!selectedState) return [];
    const s = new Set();
    allBanks.forEach(b => {
      if ((b.state || '').trim() === selectedState) {
        const c = (b.city || b.district || '').trim();
        if (c && !/^[-,\s]*$/.test(c)) s.add(c);
      }
    });
    return [...s].sort();
  }, [allBanks, selectedState]);

  const handleStateChange = useCallback((val) => {
    setSelectedState(val);
    setSelectedCity('');
    setCurrentPage(1);
  }, []);

  // ── Filtered + paginated ───────────────────────────────────────────────────────
  const filtered = useMemo(() => {
    let list = allBanks;
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      list = list.filter(b =>
        [b.name, b.city, b.district, b.state, b.address, b.phone, b.pincode]
          .some(v => (v || '').toLowerCase().includes(q))
      );
    }
    if (selectedState) list = list.filter(b => (b.state || '').trim() === selectedState);
    if (selectedCity) {
      const t = selectedCity.trim().toLowerCase();
      list = list.filter(b =>
        (b.city || '').trim().toLowerCase() === t ||
        (b.district || '').trim().toLowerCase() === t
      );
    }
    if (selectedCategory !== 'All') {
      const t = selectedCategory.toLowerCase();
      list = list.filter(b => (b.category || b.facility_type || '').toLowerCase().includes(t));
    }
    return list;
  }, [allBanks, searchQuery, selectedState, selectedCity, selectedCategory]);

  const totalPages  = Math.max(1, Math.ceil(filtered.length / PER_PAGE));
  const paginated   = useMemo(() => filtered.slice((currentPage-1)*PER_PAGE, currentPage*PER_PAGE), [filtered, currentPage]);
  const startRecord = filtered.length === 0 ? 0 : (currentPage-1)*PER_PAGE + 1;
  const endRecord   = Math.min(currentPage*PER_PAGE, filtered.length);

  // ── Fetch stock for visible page ─────────────────────────────────────────────
  useEffect(() => {
    let alive = true;
    const currentBanks = paginated.filter(b => Boolean(b.id));
    if (!currentBanks.length) {
      setStockLoading(false);
      return;
    }

    (async () => {
      setStockLoading(true);
      try {
        const currentBankIds = currentBanks.map(b => b.id).filter(Boolean);
        
        // 1. Get mappings for visible bank UUIDs
        const { data: mappings, error: mapErr } = await supabase
          .from('stock_bank_mapping')
          .select('blood_bank_id, source_bank_id')
          .in('blood_bank_id', currentBankIds);
          
        if (mapErr || !mappings) return;

        // 2. Get staging stock for the mapped source_bank_ids
        const mappedSourceIds = mappings.map(m => m.source_bank_id).filter(Boolean);
        if (!mappedSourceIds.length) return;

        // Batch source IDs to avoid 1000-row truncation limit in Supabase and fetch in parallel
        const CHUNK_SIZE = 5;
        const chunks = [];
        for (let i = 0; i < mappedSourceIds.length; i += CHUNK_SIZE) {
          chunks.push(mappedSourceIds.slice(i, i + CHUNK_SIZE));
        }

        const chunkResults = await Promise.all(
          chunks.map(async (chunk) => {
            try {
              const { data, error } = await supabase
                .from('blood_stock_import_staging')
                .select('bank_id, component, blood_group, blood_group_canonical, stock_count, last_updated')
                .in('bank_id', chunk);
              return !error && data ? data : [];
            } catch (e) {
              console.warn('Staging batch fetch warning:', e);
              return [];
            }
          })
        );
        const stagingData = chunkResults.flat();

        // 3. Build mapping dictionary: source_bank_id -> blood_bank_id (UUID)
        const srcToBloodId = {};
        mappings.forEach(m => {
          srcToBloodId[m.source_bank_id] = m.blood_bank_id;
        });

        // 4. Aggregate
        const map = {};
        
        // Initialize ALL mapped banks with empty stock so they get a valid entry
        mappings.forEach(m => {
          map[m.blood_bank_id] = { total: 0, byComponent: {}, lastUpdated: null, hasStock: false };
        });

        stagingData.forEach(row => {
          const bid = srcToBloodId[row.bank_id];
          if (!bid) return;
          
          if (!map[bid]) map[bid] = { total: 0, byComponent: {}, lastUpdated: null, hasStock: false };
          
          const comp = (row.component || '').trim() || 'Whole Blood';
          const rawGrp = row.blood_group_canonical || row.blood_group || 'Unknown';
          const grp = rawGrp.replace(/−/g, '-').replace(/Ve$/i, '').trim();
          const units = Number(row.stock_count) || 0;
          
          if (!map[bid].byComponent[comp]) map[bid].byComponent[comp] = {};
          map[bid].byComponent[comp][grp] = (map[bid].byComponent[comp][grp] || 0) + units;
          map[bid].total += units;
          
          if (row.last_updated) {
            const ts = new Date(row.last_updated);
            if (!map[bid].lastUpdated || ts > new Date(map[bid].lastUpdated)) {
              map[bid].lastUpdated = row.last_updated;
            }
          }
        });

        Object.keys(map).forEach(bid => {
          if (map[bid].total > 0) {
            map[bid].hasStock = true;
          }
        });

        if (alive) {
          setStockMap(prev => ({ ...prev, ...map }));
        }
      } catch (e) {
        console.error("Stock fetch error:", e);
      } finally {
        if (alive) setStockLoading(false);
      }
    })();
    return () => { alive = false; };
  }, [paginated]);

  // ── Fallback fetch for active modal bank if not already in stockMap ───────────
  useEffect(() => {
    if (!activeModal?.id || stockMap[activeModal.id]) return;
    let alive = true;
    (async () => {
      try {
        const { data: mappings } = await supabase
          .from('stock_bank_mapping')
          .select('blood_bank_id, source_bank_id')
          .eq('blood_bank_id', activeModal.id);
        if (!mappings?.length || !alive) return;
        const sourceBankId = mappings[0].source_bank_id;
        const { data: stagingData } = await supabase
          .from('blood_stock_import_staging')
          .select('bank_id, component, blood_group, blood_group_canonical, stock_count, last_updated')
          .eq('bank_id', sourceBankId);
        if (!stagingData || !alive) return;
        const bid = activeModal.id;
        const bankStock = { total: 0, byComponent: {}, lastUpdated: null, hasStock: false };
        stagingData.forEach(row => {
          const comp = (row.component || '').trim() || 'Whole Blood';
          const rawGrp = row.blood_group_canonical || row.blood_group || 'Unknown';
          const grp = rawGrp.replace(/−/g, '-').replace(/Ve$/i, '').trim();
          const units = Number(row.stock_count) || 0;
          if (!bankStock.byComponent[comp]) bankStock.byComponent[comp] = {};
          bankStock.byComponent[comp][grp] = (bankStock.byComponent[comp][grp] || 0) + units;
          bankStock.total += units;
          if (row.last_updated) {
            const ts = new Date(row.last_updated);
            if (!bankStock.lastUpdated || ts > new Date(bankStock.lastUpdated)) {
              bankStock.lastUpdated = row.last_updated;
            }
          }
        });
        bankStock.hasStock = bankStock.total > 0;
        setStockMap(prev => ({ ...prev, [bid]: bankStock }));
      } catch {
        /* silent */
      }
    })();
    return () => { alive = false; };
  }, [activeModal, stockMap]);


  // ── Reset ─────────────────────────────────────────────────────────────────────
  const reset = () => {
    setSearchQuery('');
    setSelectedState('');
    setSelectedCity('');
    setSelectedCategory('All');
    setCurrentPage(1);
  };

  // ── Build result description string ──────────────────────────────────────────
  const resultDesc = (() => {
    const parts = [];
    if (selectedState) parts.push(`in ${selectedState}`);
    if (selectedCategory !== 'All') parts.push(`· ${selectedCategory}`);
    return parts.join(' ');
  })();

  // ─── Input/Select shared style ────────────────────────────────────────────────
  const inputStyle = {
    backgroundColor: colors.filterBg,
    color: colors.textPrimary,
    border: `1px solid ${colors.border}`,
    outline: 'none',
    fontSize: '13px',
    padding: '8px 12px',
    width: '100%',
  };

  // ─── Render ───────────────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col justify-between transition-colors duration-150">
      <div>
        <Navbar />

        <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 md:py-10 space-y-6">
          {/* Page Header */}
          <header className="space-y-1">
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--text-primary)]">
              Blood bank directory
            </h1>
            <p className="text-sm text-[var(--text-secondary)]">
              Accredited blood centers and live component availability across India
            </p>
          </header>

          {/* Filter bar */}
          <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-xl p-4 sm:p-5 space-y-3">
            {/* Row 1: Search + State */}
            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <svg
                  className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <circle cx="11" cy="11" r="8" />
                  <path d="m21 21-4.3-4.3" />
                </svg>
                <input
                  type="text"
                  aria-label="Search blood bank by facility name, city, or PIN"
                  placeholder="Search facility, city, or PIN"
                  value={searchQuery}
                  onChange={e => { setSearchQuery(e.target.value); setCurrentPage(1); }}
                  className="w-full h-11 min-h-[44px] pl-10 pr-10 bg-[var(--bg-surface-secondary)] border border-[var(--border-subtle)] rounded-lg text-sm text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:ring-2 focus:ring-[var(--color-primary)]/20 focus:border-[var(--color-primary)] outline-none transition-colors duration-150"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => { setSearchQuery(''); setCurrentPage(1); }}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-md flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                    aria-label="Clear search"
                  >
                    <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M18 6 6 18M6 6l12 12" />
                    </svg>
                  </button>
                )}
              </div>

              <select
                aria-label="Filter by state or union territory"
                value={selectedState}
                onChange={e => handleStateChange(e.target.value)}
                className="w-full sm:w-56 h-11 min-h-[44px] px-3 bg-[var(--bg-surface-secondary)] border border-[var(--border-subtle)] rounded-lg text-xs font-medium text-[var(--text-primary)] focus:border-[var(--color-primary)] outline-none cursor-pointer shrink-0"
              >
                <option value="">All states &amp; UTs</option>
                {availableStates.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>

            {/* Row 2: City + Category + Reset */}
            <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center">
              <select
                aria-label="Filter by city"
                value={selectedCity}
                disabled={!selectedState}
                onChange={e => { setSelectedCity(e.target.value); setCurrentPage(1); }}
                className="w-full sm:w-auto sm:flex-1 h-11 min-h-[44px] px-3 bg-[var(--bg-surface-secondary)] border border-[var(--border-subtle)] rounded-lg text-xs font-medium text-[var(--text-primary)] focus:border-[var(--color-primary)] outline-none cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed shrink-0"
              >
                <option value="">
                  {selectedState ? `All cities in ${selectedState}` : 'Select a state first'}
                </option>
                {availableCities.map(c => <option key={c} value={c}>{c}</option>)}
              </select>

              <select
                aria-label="Filter by facility type"
                value={selectedCategory}
                onChange={e => { setSelectedCategory(e.target.value); setCurrentPage(1); }}
                className="w-full sm:w-56 h-11 min-h-[44px] px-3 bg-[var(--bg-surface-secondary)] border border-[var(--border-subtle)] rounded-lg text-xs font-medium text-[var(--text-primary)] focus:border-[var(--color-primary)] outline-none cursor-pointer shrink-0"
              >
                <option value="All">All types</option>
                <option value="Government">Government</option>
                <option value="Charitable">Charitable / Voluntary</option>
                <option value="Private">Private</option>
                <option value="Red Cross">Red Cross</option>
              </select>

              {(searchQuery || selectedState || selectedCity || selectedCategory !== 'All') && (
                <button
                  type="button"
                  onClick={reset}
                  className="h-11 min-h-[44px] px-4 rounded-lg text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-subtle)] hover:bg-[var(--bg-surface-secondary)] inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors duration-150 shrink-0"
                >
                  <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
                    <path d="M3 3v5h5" />
                  </svg>
                  <span>Reset</span>
                </button>
              )}
            </div>
          </div>

          {/* Directory Ledger Container */}
          <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-xl overflow-hidden">
            {/* Result count bar */}
            {!loading && !loadError && (
              <div className="flex items-center justify-between px-5 py-3 text-xs text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
                <span className="tabular-nums">
                  <span className="font-semibold text-[var(--text-primary)] text-sm">
                    {filtered.length.toLocaleString()}
                  </span>
                  {' '}blood banks {resultDesc}
                </span>
                <span className="tabular-nums">Page {currentPage} of {totalPages}</span>
              </div>
            )}

            {/* Column header row (Desktop only) */}
            {!loading && !loadError && (
              <div
                className="hidden md:grid bg-[var(--bg-surface-secondary)] border-b border-[var(--border-subtle)] px-5 py-3 text-xs font-medium text-[var(--text-muted)]"
                style={{ gridTemplateColumns: '2.6fr 1.1fr 1.5fr 0.9fr 0.7fr' }}
              >
                <div>Facility</div>
                <div className="pl-4">Location</div>
                <div className="pl-4">Availability</div>
                <div className="pl-4">Updated</div>
                <div className="pl-4 text-right">Action</div>
              </div>
            )}

            {/* Loading */}
            {loading && (
              <div className="py-16 text-center text-[var(--text-muted)] space-y-3">
                <div className="inline-block w-7 h-7 rounded-full border-2 border-[var(--border-subtle)] border-t-[var(--color-primary)] animate-spin" />
                <p className="text-xs font-medium text-[var(--text-secondary)]">
                  Loading blood bank directory
                </p>
              </div>
            )}

            {/* Error */}
            {loadError && !loading && (
              <div className="py-14 px-4 text-center space-y-3">
                <p className="text-sm text-[var(--color-primary)]">{loadError}</p>
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="px-4 py-2 rounded-lg text-xs font-medium text-[var(--text-primary)] border border-[var(--border-subtle)] hover:bg-[var(--bg-surface-secondary)] cursor-pointer transition-colors duration-150"
                >
                  Reload
                </button>
              </div>
            )}

            {/* Bank rows */}
            {!loading && !loadError && (
              <>
                {paginated.length === 0 ? (
                  <div className="py-16 px-4 text-center text-[var(--text-muted)] text-xs space-y-2">
                    <p className="text-sm font-medium text-[var(--text-primary)]">No blood banks match your filters</p>
                    <button
                      type="button"
                      onClick={reset}
                      className="text-xs font-medium text-[var(--color-primary)] hover:underline cursor-pointer"
                    >
                      Reset filters
                    </button>
                  </div>
                ) : (
                  <div className="divide-y divide-[var(--border-subtle)]">
                    {paginated.map((bank) => {
                      const cleanName   = getCleanBankName(bank);
                      const cityDisplay = getCityDisplay(bank);
                      const address     = getAddress(bank);
                      const catLabel    = getCategoryLabel(bank.category || bank.facility_type);
                      const stock       = stockMap[bank.id];
                      const hasStock    = stock && stock.total > 0;

                      return (
                        <div key={bank.id}>
                          {/* Mobile Card View (< 768px) */}
                          <div className="block md:hidden p-4 space-y-3">
                            <div className="space-y-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-xs font-medium text-[var(--text-secondary)] bg-[var(--bg-surface-secondary)] border border-[var(--border-subtle)] rounded-md px-2 py-0.5">
                                  {catLabel}
                                </span>
                                {bank.phone && bank.phone !== '-' && (
                                  <a
                                    href={`tel:${bank.phone}`}
                                    className="inline-flex items-center min-h-[32px] px-2 py-1 rounded-md text-xs font-mono tabular-nums text-[var(--color-primary)] font-medium hover:underline"
                                  >
                                    {bank.phone}
                                  </a>
                                )}
                                {bank._distanceKm != null && (
                                  <span className="text-xs font-mono tabular-nums text-[var(--color-primary)] font-medium">
                                    {bank._distanceKm} km away
                                  </span>
                                )}
                              </div>
                              <h2 className="font-medium text-sm text-[var(--text-primary)] leading-snug pt-0.5">
                                {cleanName}
                              </h2>
                              {(cityDisplay || bank.state) && (
                                <p className="text-xs text-[var(--text-secondary)]">
                                  {[cityDisplay, bank.state].filter(Boolean).join(', ')}
                                </p>
                              )}
                              {address && (
                                <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                                  {address}
                                </p>
                              )}
                            </div>

                            <div className="flex items-center justify-between pt-2.5 border-t border-[var(--border-subtle)] gap-2">
                              <div className="flex-1 min-w-0">
                                {stockLoading && !stock ? (
                                  <div className="flex items-center gap-2">
                                    <div className="w-3 h-3 rounded-full border-2 border-[var(--border-subtle)] border-t-[var(--color-primary)] animate-spin" />
                                    <span className="text-xs text-[var(--text-muted)]">Checking units…</span>
                                  </div>
                                ) : hasStock ? (
                                  <div>
                                    <span className="inline-flex items-center gap-1.5 text-xs font-medium tabular-nums text-emerald-600 dark:text-emerald-400">
                                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                      {stock.total} units available
                                    </span>
                                    {stock?.lastUpdated && (
                                      <p className="text-xs tabular-nums text-[var(--text-muted)] mt-0.5">
                                        Updated {new Date(stock.lastUpdated).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                                      </p>
                                    )}
                                  </div>
                                ) : (
                                  <span className="text-xs text-[var(--text-muted)]">
                                    No current stock data
                                  </span>
                                )}
                              </div>

                              <button
                                type="button"
                                onClick={() => setActiveModal(bank)}
                                className="inline-flex items-center gap-1.5 min-h-[40px] bg-[var(--bg-surface-secondary)] border border-[var(--border-subtle)] hover:border-[var(--color-primary)] rounded-lg text-[var(--text-primary)] px-3.5 py-2 text-xs font-medium cursor-pointer whitespace-nowrap transition-colors duration-150"
                              >
                                <span>View units</span>
                                <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                  <path d="M5 12h14m-7-7 7 7-7 7" />
                                </svg>
                              </button>
                            </div>
                          </div>

                          {/* Desktop Row View (>= 768px) */}
                          <div
                            className="hidden md:grid px-5 py-4 hover:bg-[var(--bg-surface-secondary)]/60 transition-colors duration-150 items-start"
                            style={{ gridTemplateColumns: '2.6fr 1.1fr 1.5fr 0.9fr 0.7fr' }}
                          >
                            {/* Col 1: Bank / Address */}
                            <div className="pr-5 space-y-1.5">
                              <p className="font-medium text-sm text-[var(--text-primary)] leading-snug">
                                {cleanName}
                              </p>
                              {address && (
                                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                                  {address}
                                </p>
                              )}
                              <div className="flex items-center flex-wrap gap-2.5 pt-0.5">
                                <span className="text-xs font-medium text-[var(--text-secondary)] bg-[var(--bg-surface-secondary)] border border-[var(--border-subtle)] rounded-md px-2 py-0.5">
                                  {catLabel}
                                </span>
                                {bank.phone && bank.phone !== '-' && (
                                  <a
                                    href={`tel:${bank.phone}`}
                                    className="text-xs font-mono tabular-nums text-[var(--text-secondary)] hover:text-[var(--color-primary)] hover:underline"
                                  >
                                    {bank.phone}
                                  </a>
                                )}
                              </div>
                            </div>

                            {/* Col 2: Location */}
                            <div className="pl-4 space-y-0.5">
                              {cityDisplay && (
                                <p className="font-medium text-sm text-[var(--text-primary)]">
                                  {cityDisplay}
                                </p>
                              )}
                                {bank.state && (
                                  <p className="text-xs text-[var(--text-secondary)]">
                                    {bank.state}
                                  </p>
                                )}
                                {bank._distanceKm != null && (
                                  <p className="text-xs font-mono tabular-nums text-[var(--color-primary)] font-medium">
                                    {bank._distanceKm} km away
                                  </p>
                                )}
                            </div>

                            {/* Col 3: Availability */}
                            <div className="pl-4 space-y-0.5">
                              {stockLoading && !stock ? (
                                <div className="flex items-center gap-2">
                                  <div className="w-3 h-3 rounded-full border-2 border-[var(--border-subtle)] border-t-[var(--color-primary)] animate-spin" />
                                  <span className="text-xs text-[var(--text-muted)]">Checking units…</span>
                                </div>
                              ) : hasStock ? (
                                <>
                                  <p className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                    Stock available
                                  </p>
                                  <p className="text-xs tabular-nums text-[var(--text-secondary)]">
                                    {stock.total} units available
                                  </p>
                                </>
                              ) : (
                                <>
                                  <p className="text-xs font-medium text-[var(--text-muted)]">
                                    No stock data
                                  </p>
                                  <p className="text-xs text-[var(--text-muted)]">
                                    Not reported
                                  </p>
                                </>
                              )}
                            </div>

                            {/* Col 4: Updated */}
                            <div className="pl-4 space-y-0.5">
                              <p className="text-xs text-[var(--text-muted)]">Updated</p>
                              {stockLoading && !stock ? (
                                <p className="text-xs text-[var(--text-muted)]">…</p>
                              ) : stock?.lastUpdated ? (
                                <p className="text-xs tabular-nums text-[var(--text-secondary)]">
                                  {new Date(stock.lastUpdated).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                                </p>
                              ) : (
                                <p className="text-xs text-[var(--text-muted)]">—</p>
                              )}
                            </div>

                            {/* Col 5: Action */}
                            <div className="pl-4 text-right">
                              <button
                                type="button"
                                onClick={() => setActiveModal(bank)}
                                className="inline-flex items-center gap-1 text-xs font-medium text-[var(--color-primary)] hover:underline cursor-pointer"
                              >
                                <span>View units</span>
                                <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                  <path d="M5 12h14m-7-7 7 7-7 7" />
                                </svg>
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Pagination */}
                {totalPages > 1 && (
                  <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-t border-[var(--border-subtle)] text-xs text-[var(--text-secondary)]">
                    <span className="tabular-nums">
                      Showing {startRecord}–{endRecord} of {filtered.length.toLocaleString()} facilities
                    </span>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={currentPage <= 1}
                        onClick={() => setCurrentPage(1)}
                        className="h-8 px-2 rounded-lg border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-secondary)] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition-colors duration-150 flex items-center justify-center"
                        aria-label="First page"
                      >
                        <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="m11 17-5-5 5-5M18 17l-5-5 5-5" />
                        </svg>
                      </button>
                      <button
                        type="button"
                        disabled={currentPage <= 1}
                        onClick={() => setCurrentPage(p => p - 1)}
                        className="h-8 px-2.5 rounded-lg border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-secondary)] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition-colors duration-150 inline-flex items-center gap-1"
                      >
                        <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="m15 18-6-6 6-6" />
                        </svg>
                        <span>Prev</span>
                      </button>

                      {buildPageNumbers(currentPage, totalPages).map((p, i) =>
                        p === '…' ? (
                          <span key={`ellipsis-${i}`} className="px-1.5 text-[var(--text-muted)]">…</span>
                        ) : (
                          <button
                            key={p}
                            type="button"
                            onClick={() => setCurrentPage(p)}
                            className={`h-8 min-w-[32px] px-2 rounded-lg text-xs tabular-nums border cursor-pointer transition-colors duration-150 ${
                              p === currentPage
                                ? 'bg-[var(--color-primary)] border-[var(--color-primary)] text-white font-medium'
                                : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-secondary)]'
                            }`}
                          >
                            {p}
                          </button>
                        )
                      )}

                      <button
                        type="button"
                        disabled={currentPage >= totalPages}
                        onClick={() => setCurrentPage(p => p + 1)}
                        className="h-8 px-2.5 rounded-lg border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-secondary)] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition-colors duration-150 inline-flex items-center gap-1"
                      >
                        <span>Next</span>
                        <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="m9 18 6-6-6-6" />
                        </svg>
                      </button>
                      <button
                        type="button"
                        disabled={currentPage >= totalPages}
                        onClick={() => setCurrentPage(totalPages)}
                        className="h-8 px-2 rounded-lg border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-secondary)] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition-colors duration-150 flex items-center justify-center"
                        aria-label="Last page"
                      >
                        <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="m6 17 5-5-5-5M13 17l5-5-5-5" />
                        </svg>
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </main>
      </div>

      <HomeFooter />

      {/* Stock Modal */}
      {activeModal && (
        <StockModal
          bank={activeModal}
          stockData={stockMap[activeModal.id]}
          onClose={() => setActiveModal(null)}
        />
      )}
    </div>
  );
};

// ── Helpers outside component (stable refs) ────────────────────────────────────
function paginBtnStyle(colors) {
  return {
    background: 'none',
    border: `1px solid ${colors.border}`,
    color: colors.textSecondary,
    padding: '4px 10px',
    fontSize: 12,
    cursor: 'pointer',
    lineHeight: 1.5,
  };
}

function buildPageNumbers(current, total) {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const pages = [];
  pages.push(1);
  if (current > 3) pages.push('…');
  for (let p = Math.max(2, current - 1); p <= Math.min(total - 1, current + 1); p++) {
    pages.push(p);
  }
  if (current < total - 2) pages.push('…');
  pages.push(total);
  return pages;
}