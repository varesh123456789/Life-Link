import { useState, useEffect, useMemo, useCallback } from 'react';
import { supabase } from '../lib/supabaseClient';
import { Navbar } from '../components/common/Navbar';
import { HomeFooter } from '../components/homepage/HomeFooter';
import { useTheme } from '../context/ThemeContext';

// ─── Constants ────────────────────────────────────────────────────────────────
const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const COMPONENTS = [
  { key: 'WB',   label: 'Whole Blood',             short: 'Whole Blood' },
  { key: 'PRBC', label: 'Packed Red Blood Cells',  short: 'Packed RBC'  },
  { key: 'FFP',  label: 'Fresh Frozen Plasma',      short: 'FFP'         },
  { key: 'PLT',  label: 'Platelet Concentrate',     short: 'Platelets'   },
  { key: 'SDP',  label: 'Single Donor Platelets',   short: 'SDP'         },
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
function StockModal({ bank, stockData, onClose, colors }) {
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
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(0,0,0,0.75)' }}
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[90vh] overflow-y-auto flex flex-col"
        style={{
          backgroundColor: colors.surface,
          border: `1px solid ${colors.border}`,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal header */}
        <div
          className="px-6 py-4 flex items-start justify-between gap-4"
          style={{ borderBottom: `1px solid ${colors.border}` }}
        >
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span
                className="text-[10px] font-mono font-bold tracking-widest px-1.5 py-0.5"
                style={{ border: `1px solid ${colors.border}`, color: colors.textMuted }}
              >
                [{categoryLabel}]
              </span>
              {bank.phone && (
                <span className="text-xs" style={{ color: colors.textMuted }}>
                  Phone: {bank.phone}
                </span>
              )}
            </div>
            <h2 className="text-lg font-bold" style={{ color: colors.textPrimary }}>
              {cleanName}
            </h2>
            {address && (
              <p className="text-xs mt-0.5" style={{ color: colors.textMuted }}>
                {address}
              </p>
            )}
            {(cityDisplay || bank.state) && (
              <p className="text-xs mt-0.5" style={{ color: colors.textSecondary }}>
                {[cityDisplay, bank.state].filter(Boolean).join(', ')}
              </p>
            )}
          </div>
          <button
            onClick={onClose}
            className="text-xs px-3 py-1.5 font-bold"
            style={{
              color: colors.textMuted,
              border: `1px solid ${colors.border}`,
              backgroundColor: colors.surfaceSecondary,
            }}
          >
            CLOSE ✕
          </button>
        </div>

        {/* Matrix */}
        <div className="px-6 py-4">
          <div className="flex items-center justify-between mb-3">
            <p
              className="text-[11px] font-bold uppercase tracking-widest"
              style={{ color: colors.textMuted }}
            >
              Blood Component Availability Matrix
            </p>
            {stockData?.lastUpdated && (
              <p className="text-xs" style={{ color: colors.textMuted }}>
                Last Updated:{' '}
                <span style={{ color: colors.textSecondary, fontWeight: 600 }}>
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
                <tr style={{ borderBottom: `1px solid ${colors.border}` }}>
                  <th
                    className="text-left py-2 pr-4 font-bold uppercase tracking-wider text-[10px]"
                    style={{ color: colors.textMuted }}
                  >
                    Component
                  </th>
                  {BLOOD_GROUPS.map((g) => (
                    <th
                      key={g}
                      className="text-center py-2 px-2 font-bold uppercase tracking-wider text-[10px]"
                      style={{ color: colors.brand }}
                    >
                      {g}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {COMPONENTS.map((comp) => {
                  const compData = stockData?.byComponent?.[comp.label] || stockData?.byComponent?.[comp.short] || {};
                  const hasAny = Object.values(compData).some((v) => Number(v) > 0);
                  return (
                    <tr
                      key={comp.key}
                      style={{ borderBottom: `1px solid ${colors.borderSubtle}` }}
                    >
                      <td
                        className="py-2.5 pr-4 font-semibold"
                        style={{ color: colors.textSecondary }}
                      >
                        {comp.label}
                      </td>
                      {BLOOD_GROUPS.map((g) => {
                        const units = Number(compData[g] || 0);
                        return (
                          <td key={g} className="text-center py-2.5 px-2">
                            {units > 0 ? (
                              <span
                                className="font-bold text-xs px-1.5 py-0.5"
                                style={{ color: '#4ADE80', backgroundColor: 'rgba(74,222,128,0.08)' }}
                              >
                                {units}
                              </span>
                            ) : (
                              <span style={{ color: colors.textMuted }}>—</span>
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
            <div
              className="mt-4 p-3 text-center text-xs"
              style={{ color: colors.textMuted, border: `1px solid ${colors.borderSubtle}` }}
            >
              NO CURRENT STOCK DATA · No current availability reported.
            </div>
          )}
        </div>

        {/* Footer */}
        <div
          className="px-6 py-3 flex items-center justify-between text-xs"
          style={{ borderTop: `1px solid ${colors.border}`, color: colors.textMuted }}
        >
          <span>National Helpline: <strong style={{ color: colors.textSecondary }}>104 / 1910</strong></span>
          {bank.phone && (
            <a
              href={`tel:${bank.phone}`}
              className="font-bold px-4 py-2 text-white text-xs"
              style={{ backgroundColor: colors.brand }}
            >
              CALL FACILITY →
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
        const slices = [[0,999],[1000,1999],[2000,2999],[3000,3999],[4000,4999]];
        const reqs = slices.map(([from, to]) =>
          supabase
            .from('blood_banks')
            .select('id,source_id,name,city,district,state,address,pincode,phone,category,facility_type,component_enabled,verified')
            .not('name', 'eq', '-, -')
            .order('name')
            .range(from, to)
        );
        const results = await Promise.all(reqs);
        const combined = results
          .flatMap(r => r.data || [])
          .filter(b => b.name && !/^[-,\s]*$/.test(b.name));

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

        // Batch source IDs to avoid 1000-row truncation limit in Supabase and prevent timeouts
        const CHUNK_SIZE = 5;
        const chunks = [];
        for (let i = 0; i < mappedSourceIds.length; i += CHUNK_SIZE) {
          chunks.push(mappedSourceIds.slice(i, i + CHUNK_SIZE));
        }
        
        const stgReqs = chunks.map(chunk => 
          supabase
            .from('blood_stock_import_staging')
            .select('bank_id, component, blood_group, blood_group_canonical, stock_count, last_updated')
            .in('bank_id', chunk)
        );
        const stgResults = await Promise.all(stgReqs);
        const stagingData = stgResults.flatMap(r => r.data || []);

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
        const bankStock = { total: 0, byComponent: {}, lastUpdated: null, hasStock: true };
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
    <div style={{ minHeight: '100vh', backgroundColor: colors.bg, color: colors.textPrimary }}>
      <Navbar />

      <main style={{ width: '100%', padding: '0 0 80px' }}>

        {/* ── Filter bar — full viewport width ─────────────────────────────────── */}
        <div
          style={{
            backgroundColor: colors.surface,
            borderTop: `3px solid ${colors.brand}`,
            borderBottom: `1px solid ${colors.border}`,
            padding: '14px 24px',
          }}
        >
          {/* Row 1: Search + State */}
          <div className="flex flex-col sm:flex-row gap-2 mb-2">
            <div className="relative flex-1">
              <input
                type="text"
                placeholder="Search blood bank, hospital, city or pincode..."
                value={searchQuery}
                onChange={e => { setSearchQuery(e.target.value); setCurrentPage(1); }}
                style={inputStyle}
              />
              {searchQuery && (
                <button
                  onClick={() => { setSearchQuery(''); setCurrentPage(1); }}
                  style={{
                    position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)',
                    color: colors.textMuted, background: 'none', border: 'none', cursor: 'pointer',
                    fontSize: '13px',
                  }}
                >✕</button>
              )}
            </div>

            <select
              value={selectedState}
              onChange={e => handleStateChange(e.target.value)}
              style={{ ...inputStyle, width: 'auto', minWidth: '220px', flex: '0 0 28%', cursor: 'pointer' }}
              className="w-full sm:w-auto"
            >
              <option value="">All States & UTs</option>
              {availableStates.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>

          {/* Row 2: City + Category + Reset */}
          <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center">
            <select
              value={selectedCity}
              disabled={!selectedState}
              onChange={e => { setSelectedCity(e.target.value); setCurrentPage(1); }}
              style={{
                ...inputStyle,
                flex: '1 1 auto',
                cursor: selectedState ? 'pointer' : 'not-allowed',
                opacity: selectedState ? 1 : 0.45,
              }}
              className="w-full sm:w-auto"
            >
              <option value="">
                {selectedState ? `All cities in ${selectedState}` : 'Select a State first'}
              </option>
              {availableCities.map(c => <option key={c} value={c}>{c}</option>)}
            </select>

            <select
              value={selectedCategory}
              onChange={e => { setSelectedCategory(e.target.value); setCurrentPage(1); }}
              style={{ ...inputStyle, width: 'auto', minWidth: '200px', flex: '0 0 28%', cursor: 'pointer' }}
              className="w-full sm:w-auto"
            >
              <option value="All">All Types</option>
              <option value="Government">Government</option>
              <option value="Charitable">Charitable / Voluntary</option>
              <option value="Private">Private</option>
              <option value="Red Cross">Red Cross</option>
            </select>

            <button
              onClick={reset}
              style={{
                padding: '8px 20px',
                fontSize: '13px',
                color: colors.brand,
                background: 'none',
                border: `1px solid ${colors.border}`,
                borderRadius: '4px',
                cursor: 'pointer',
                fontWeight: '600',
                whiteSpace: 'nowrap',
                flexShrink: 0,
              }}
            >
              Reset
            </button>
          </div>
        </div>

        {/* ── Result count bar ─────────────────────────────────────────────────── */}
        {!loading && !loadError && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '8px 24px 9px',
              fontSize: '12px',
              color: colors.textMuted,
              borderBottom: `1px solid ${colors.border}`,
            }}
          >
            <span>
              <strong style={{ color: colors.textPrimary, fontWeight: 700, fontSize: '13px' }}>
                {filtered.length.toLocaleString()}
              </strong>
              {' '}blood banks {resultDesc}
            </span>
            <span>Page {currentPage} of {totalPages}</span>
          </div>
        )}

        {/* ── Column header row (Desktop only) ────────────────────────────────── */}
        {!loading && !loadError && (
          <div
            className="hidden md:grid"
            style={{
              gridTemplateColumns: '2.6fr 1.1fr 1.6fr 0.9fr 0.6fr',
              padding: '7px 24px',
              borderBottom: `1px solid ${colors.border}`,
              backgroundColor: colors.headerBg,
            }}
          >
            {['BANK / ADDRESS', 'LOCATION', 'AVAILABILITY', 'UPDATED', 'ACTION'].map((col, i) => (
              <div
                key={col}
                style={{
                  fontSize: '10px',
                  fontWeight: 700,
                  letterSpacing: '0.1em',
                  color: colors.textMuted,
                  textTransform: 'uppercase',
                  paddingLeft: i === 0 ? '0' : '16px',
                  textAlign: i === 4 ? 'right' : 'left',
                }}
              >
                {col}
              </div>
            ))}
          </div>
        )}

        {/* ── Loading ──────────────────────────────────────────────────────────── */}
        {loading && (
          <div style={{ padding: '64px', textAlign: 'center', color: colors.textMuted }}>
            <div
              style={{
                display: 'inline-block', width: 28, height: 28, borderRadius: '50%',
                border: `3px solid ${colors.border}`, borderTopColor: colors.brand,
                animation: 'spin 0.8s linear infinite', marginBottom: 12,
              }}
            />
            <p style={{ fontSize: 13, fontWeight: 600, color: colors.textSecondary }}>
              Loading blood bank directory...
            </p>
          </div>
        )}

        {/* ── Error ────────────────────────────────────────────────────────────── */}
        {loadError && !loading && (
          <div style={{ padding: '48px', textAlign: 'center' }}>
            <p style={{ color: colors.brand, marginBottom: 12 }}>{loadError}</p>
            <button
              onClick={() => window.location.reload()}
              style={{ color: colors.textPrimary, border: `1px solid ${colors.border}`, padding: '8px 18px', background: 'none', cursor: 'pointer', fontSize: 13 }}
            >
              Reload
            </button>
          </div>
        )}

        {/* ── Bank rows ────────────────────────────────────────────────────────── */}
        {!loading && !loadError && (
          <>
            {paginated.length === 0 ? (
              <div style={{ padding: '64px', textAlign: 'center', color: colors.textMuted, fontSize: 13 }}>
                No blood banks match your filters.{' '}
                <button onClick={reset} style={{ color: colors.brand, background: 'none', border: 'none', cursor: 'pointer', fontWeight: 700, fontSize: 13 }}>
                  Reset filters
                </button>
              </div>
            ) : (
              paginated.map((bank, idx) => {
                const cleanName   = getCleanBankName(bank);
                const cityDisplay = getCityDisplay(bank);
                const address     = getAddress(bank);
                const catLabel    = getCategoryLabel(bank.category || bank.facility_type);
                const stock       = stockMap[bank.id];
                const hasStock    = stock && stock.total > 0;
                const isLastRow   = idx === paginated.length - 1;

                return (
                  <div key={bank.id}>
                    {/* ── Mobile Card View (< 768px) ── */}
                    <div
                      className="block md:hidden border-b p-4 space-y-3"
                      style={{ borderBottomColor: colors.borderSubtle }}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-1 flex-wrap">
                            <span
                              style={{
                                fontSize: 10,
                                fontWeight: 700,
                                fontFamily: 'monospace',
                                letterSpacing: '0.06em',
                                color: colors.textMuted,
                                border: `1px solid ${colors.border}`,
                                padding: '1px 5px',
                              }}
                            >
                              [{catLabel}]
                            </span>
                            {bank.phone && bank.phone !== '-' && (
                              <a
                                href={`tel:${bank.phone}`}
                                style={{ fontSize: 12, color: colors.brand, fontWeight: 600 }}
                              >
                                Phone: {bank.phone}
                              </a>
                            )}
                          </div>
                          <h3 style={{ fontWeight: 700, fontSize: 15, color: colors.textPrimary, lineHeight: 1.3 }}>
                            {cleanName}
                          </h3>
                          {(cityDisplay || bank.state) && (
                            <p style={{ fontSize: 12, color: colors.textSecondary, marginTop: 2 }}>
                              {[cityDisplay, bank.state].filter(Boolean).join(', ')}
                            </p>
                          )}
                          {address && (
                            <p style={{ fontSize: 11, color: colors.textMuted, marginTop: 2, lineHeight: 1.4 }}>
                              {address}
                            </p>
                          )}
                        </div>
                      </div>

                      <div
                        className="flex items-center justify-between pt-2 border-t gap-2"
                        style={{ borderTopColor: colors.borderSubtle }}
                      >
                        <div className="flex-1">
                          {stockLoading && !stock ? (
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                              <div
                                style={{
                                  width: 10, height: 10, borderRadius: '50%',
                                  border: `2px solid ${colors.border}`, borderTopColor: colors.brand,
                                  animation: 'spin 0.8s linear infinite'
                                }}
                              />
                              <span style={{ fontSize: 11, fontWeight: 700, color: colors.textMuted }}>
                                CHECKING UNITS...
                              </span>
                            </div>
                          ) : hasStock ? (
                            <div>
                              <span style={{ fontSize: 12, fontWeight: 700, color: '#4ADE80' }}>
                                ● {stock.total} units available
                              </span>
                              {stock?.lastUpdated && (
                                <p style={{ fontSize: 10, color: colors.textMuted }}>
                                  Updated {new Date(stock.lastUpdated).toLocaleDateString('en-IN', { day:'2-digit', month:'short', year:'numeric' })}
                                </p>
                              )}
                            </div>
                          ) : (
                            <span style={{ fontSize: 11, color: colors.textMuted }}>
                              No current stock data
                            </span>
                          )}
                        </div>

                        <button
                          onClick={() => setActiveModal(bank)}
                          style={{
                            backgroundColor: colors.surfaceSecondary,
                            border: `1px solid ${colors.border}`,
                            borderRadius: '6px',
                            color: colors.brand,
                            padding: '6px 12px',
                            fontSize: 12,
                            fontWeight: 700,
                            cursor: 'pointer',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          VIEW UNITS →
                        </button>
                      </div>
                    </div>

                    {/* ── Desktop Row View (>= 768px) ── */}
                    <div
                      className="hidden md:grid"
                      style={{
                        gridTemplateColumns: '2.6fr 1.1fr 1.6fr 0.9fr 0.6fr',
                        borderBottom: isLastRow ? 'none' : `1px solid ${colors.borderSubtle}`,
                        padding: '18px 24px',
                        transition: 'background 0.12s',
                        cursor: 'default',
                      }}
                      onMouseEnter={e => e.currentTarget.style.backgroundColor = colors.rowHover}
                      onMouseLeave={e => e.currentTarget.style.backgroundColor = 'transparent'}
                    >
                      {/* ── Col 1: Bank / Address ──────────────────────────── */}
                      <div style={{ paddingRight: 20 }}>
                        <p
                          style={{
                            fontWeight: 700,
                            fontSize: 15,
                            color: colors.textPrimary,
                            marginBottom: 3,
                            lineHeight: 1.3,
                          }}
                        >
                          {cleanName}
                        </p>
                        {address && (
                          <p
                            style={{
                              fontSize: 12,
                              color: colors.textSecondary,
                              lineHeight: 1.5,
                              marginBottom: 6,
                            }}
                          >
                            {address}
                          </p>
                        )}
                        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                          <span
                            style={{
                              fontSize: 10,
                              fontWeight: 700,
                              fontFamily: 'monospace',
                              letterSpacing: '0.06em',
                              color: colors.textMuted,
                              border: `1px solid ${colors.border}`,
                              padding: '1px 5px',
                            }}
                          >
                            [{catLabel}]
                          </span>
                          {bank.phone && bank.phone !== '-' && (
                            <span style={{ fontSize: 12, color: colors.textSecondary }}>
                              Phone: {bank.phone}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* ── Col 2: Location ────────────────────────────────── */}
                      <div style={{ paddingLeft: 16 }}>
                        {cityDisplay && (
                          <p style={{ fontWeight: 600, fontSize: 14, color: colors.textPrimary, marginBottom: 2 }}>
                            {cityDisplay}
                          </p>
                        )}
                        {bank.state && (
                          <p style={{ fontSize: 12, color: colors.textSecondary }}>
                            {bank.state}
                          </p>
                        )}
                      </div>

                      {/* ── Col 3: Availability ────────────────────────────── */}
                      <div style={{ paddingLeft: 16 }}>
                        {stockLoading && !stock ? (
                          <>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                              <div
                                style={{
                                  width: 12, height: 12, borderRadius: '50%',
                                  border: `2px solid ${colors.border}`, borderTopColor: colors.brand,
                                  animation: 'spin 0.8s linear infinite'
                                }}
                              />
                              <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.08em', color: colors.textMuted }}>
                                CHECKING UNITS...
                              </p>
                            </div>
                            <p style={{ fontSize: 12, color: colors.textMuted }}>
                              Retrieving live data
                            </p>
                          </>
                        ) : hasStock ? (
                          <>
                            <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.08em', color: '#4ADE80', marginBottom: 3 }}>
                              STOCK AVAILABLE
                            </p>
                            <p style={{ fontSize: 12, color: colors.textSecondary }}>
                              {stock.total} units available
                            </p>
                          </>
                        ) : (
                          <>
                            <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.08em', color: colors.textMuted, marginBottom: 3 }}>
                              NO CURRENT STOCK DATA
                            </p>
                            <p style={{ fontSize: 12, color: colors.textMuted }}>
                              No current availability reported.
                            </p>
                          </>
                        )}
                      </div>

                      {/* ── Col 4: Updated ─────────────────────────────────── */}
                      <div style={{ paddingLeft: 16 }}>
                        <p style={{ fontSize: 12, color: colors.textSecondary, marginBottom: 2 }}>Updated</p>
                        {stockLoading && !stock ? (
                          <p style={{ fontSize: 12, color: colors.textMuted }}>...</p>
                        ) : stock?.lastUpdated ? (
                          <p style={{ fontSize: 12, color: colors.textMuted }}>
                            {new Date(stock.lastUpdated).toLocaleDateString('en-IN', { day:'2-digit', month:'short', year:'numeric' })}
                          </p>
                        ) : (
                          <p style={{ fontSize: 12, color: colors.textMuted }}>Not reported</p>
                        )}
                      </div>

                      {/* ── Col 5: Action ──────────────────────────────────── */}
                      <div style={{ paddingLeft: 16, textAlign: 'right' }}>
                        <button
                          onClick={() => setActiveModal(bank)}
                          style={{
                            background: 'none',
                            border: 'none',
                            cursor: 'pointer',
                            fontSize: 12,
                            fontWeight: 700,
                            letterSpacing: '0.06em',
                            color: colors.brand,
                            padding: 0,
                            lineHeight: 1.4,
                          }}
                        >
                          VIEW UNITS<br />→
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}

            {/* ── Pagination ───────────────────────────────────────────────────── */}
            {totalPages > 1 && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '14px 24px',
                  marginTop: '4px',
                  borderTop: `1px solid ${colors.border}`,
                  fontSize: 12,
                  color: colors.textSecondary,
                }}
              >
                <span>
                  Showing {startRecord}–{endRecord} of {filtered.length.toLocaleString()} facilities
                </span>

                <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  <button
                    disabled={currentPage <= 1}
                    onClick={() => setCurrentPage(1)}
                    style={{ ...paginBtnStyle(colors), opacity: currentPage <= 1 ? 0.3 : 1 }}
                  >«</button>
                  <button
                    disabled={currentPage <= 1}
                    onClick={() => setCurrentPage(p => p - 1)}
                    style={{ ...paginBtnStyle(colors), opacity: currentPage <= 1 ? 0.3 : 1 }}
                  >‹ Prev</button>

                  {buildPageNumbers(currentPage, totalPages).map((p, i) =>
                    p === '…' ? (
                      <span key={`ellipsis-${i}`} style={{ padding: '0 6px', color: colors.textMuted }}>…</span>
                    ) : (
                      <button
                        key={p}
                        onClick={() => setCurrentPage(p)}
                        style={{
                          ...paginBtnStyle(colors),
                          fontWeight: p === currentPage ? 700 : 400,
                          backgroundColor: p === currentPage ? colors.brand : 'transparent',
                          color: p === currentPage ? '#FFF' : colors.textSecondary,
                          border: p === currentPage ? `1px solid ${colors.brand}` : `1px solid ${colors.border}`,
                          minWidth: 30,
                        }}
                      >
                        {p}
                      </button>
                    )
                  )}

                  <button
                    disabled={currentPage >= totalPages}
                    onClick={() => setCurrentPage(p => p + 1)}
                    style={{ ...paginBtnStyle(colors), opacity: currentPage >= totalPages ? 0.3 : 1 }}
                  >Next ›</button>
                  <button
                    disabled={currentPage >= totalPages}
                    onClick={() => setCurrentPage(totalPages)}
                    style={{ ...paginBtnStyle(colors), opacity: currentPage >= totalPages ? 0.3 : 1 }}
                  >»</button>
                </div>
              </div>
            )}
          </>
        )}
      </main>

      {/* ── Page Footer with Developer Attribution ────────────────────────── */}
      <HomeFooter />

      {/* ── Stock Modal ─────────────────────────────────────────────────────────── */}
      {activeModal && (
        <StockModal
          bank={activeModal}
          stockData={stockMap[activeModal.id]}
          onClose={() => setActiveModal(null)}
          colors={colors}
        />
      )}

      {/* Spin animation */}
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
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