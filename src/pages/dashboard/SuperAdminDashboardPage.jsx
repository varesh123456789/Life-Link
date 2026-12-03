import { useState, useEffect, useCallback, useMemo } from 'react';
import { useAuth } from '../../context/AuthContext';
import { Navbar } from '../../components/common/Navbar';
import { Button } from '../../components/common/Button';
import { Spinner } from '../../components/common/Spinner';
import { supabase } from '../../lib/supabaseClient';

const LineIcon = ({ d, className = 'w-4 h-4', children }) => (
  <svg
    className={className}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {d ? <path d={d} /> : children}
  </svg>
);

const ArrowLeft = ({ className }) => <LineIcon className={className} d="m12 19-7-7 7-7M19 12H5" />;
const ArrowRight = ({ className }) => <LineIcon className={className} d="M5 12h14m-7-7 7 7-7 7" />;
const ArrowUpRight = ({ className }) => <LineIcon className={className} d="M7 17 17 7M7 7h10v10" />;
const BarChart3 = ({ className }) => <LineIcon className={className} d="M18 20V10M12 20V4M6 20v-6" />;
const Building2 = ({ className }) => (
  <LineIcon className={className}>
    <path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z" />
    <path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2M10 6h4M10 10h4M10 14h4M10 18h4" />
  </LineIcon>
);
const Calendar = ({ className }) => (
  <LineIcon className={className}>
    <rect width="18" height="18" x="3" y="4" rx="2" />
    <path d="M16 2v4M8 2v4M3 10h18" />
  </LineIcon>
);
const Check = ({ className }) => <LineIcon className={className} d="M20 6 9 17l-5-5" />;
const Clock = ({ className }) => (
  <LineIcon className={className}>
    <circle cx="12" cy="12" r="10" />
    <path d="M12 6v6l4 2" />
  </LineIcon>
);
const RotateCcw = ({ className }) => (
  <LineIcon className={className}>
    <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
    <path d="M3 3v5h5" />
  </LineIcon>
);
const Search = ({ className }) => (
  <LineIcon className={className}>
    <circle cx="11" cy="11" r="8" />
    <path d="m21 21-4.3-4.3" />
  </LineIcon>
);
const Shield = ({ className }) => <LineIcon className={className} d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />;

export const SuperAdminDashboardPage = () => {
  const { userProfile } = useAuth();

  // Primary Navigation Workspaces: 'overview' | 'blood_banks'
  const [mainTab, setMainTab] = useState('overview');

  // Blood Camps
  const [bloodCamps, setBloodCamps] = useState([]);
  const [campsLoading, setCampsLoading] = useState(false);

  // Data states
  const [bloodBanks, setBloodBanks] = useState([]);
  const [bloodBanksLoading, setBloodBanksLoading] = useState(true);

  // Real platform metrics from database
  const [stats, setStats] = useState({
    totalUsers: 0,
    donors: 0,
    requesters: 0,
    totalRequests: 0,
    openRequests: 0,
    matchedRequests: 0,
    fulfilledRequests: 0,
    totalMatches: 0,
    pendingMatches: 0,
    acceptedMatches: 0,
    completedDonations: 0,
  });

  const [loading, setLoading] = useState(true);

  // Blood Bank search and filter states
  const [bbSearch, setBbSearch] = useState('');
  const [bbStateFilter, setBbStateFilter] = useState('');
  const [bbComponentFilter, setBbComponentFilter] = useState('all'); // 'all' | 'enabled' | 'whole'
  const [bbPage, setBbPage] = useState(1);
  const BB_ITEMS_PER_PAGE = 25;

  // ── Fetch National Blood Banks (public.blood_banks + fallback dataset) ───
  const fetchBloodBanks = useCallback(async () => {
    setBloodBanksLoading(true);
    try {
      const PAGE_SIZE = 1000;
      const { data: firstPage, count, error: firstErr } = await supabase
        .from('blood_banks')
        .select('id, name, state, district, city, address, pincode, phone, category, component_enabled, verified', { count: 'exact' })
        .not('name', 'eq', '-, -')
        .order('name')
        .range(0, PAGE_SIZE - 1);

      if (firstErr) throw firstErr;

      const allRows = [...(firstPage || [])];
      if (count && count > PAGE_SIZE) {
        const remainingOffsets = [];
        for (let offset = PAGE_SIZE; offset < count; offset += PAGE_SIZE) {
          remainingOffsets.push(offset);
        }
        const restPages = await Promise.all(
          remainingOffsets.map((offset) =>
            supabase
              .from('blood_banks')
              .select('id, name, state, district, city, address, pincode, phone, category, component_enabled, verified')
              .not('name', 'eq', '-, -')
              .order('name')
              .range(offset, offset + PAGE_SIZE - 1)
          )
        );
        restPages.forEach(({ data }) => {
          if (data?.length) allRows.push(...data);
        });
      }

      const combined = allRows.filter((b) => b.name && !/^[-,\s]*$/.test(b.name));

      if (combined.length > 0) {
        setBloodBanks(combined);
        return;
      }

      const res = await fetch('/data/blood_banks.json');
      if (res.ok) {
        const json = await res.json();
        const rawList = json.bloodBanks || json || [];
        const normalized = rawList.map((b) => ({
          id: b.id,
          name: b.name,
          state: b.state,
          district: b.district,
          city: b.city,
          address: b.address,
          pincode: b.pincode,
          phone: b.contactNo || b.mobile || b.phone || '',
          category: b.category || 'Standard',
          component_enabled: b.hasComponent ?? b.component_enabled ?? false,
          verified: true,
          serviceTime: b.serviceTime || '24X7',
          helpline: b.helpline || '',
          license_no: b.licenseNum || b.license_no || '',
        }));
        setBloodBanks(normalized);
      }
    } catch (err) {
      console.error('Error fetching blood banks dataset:', err);
    } finally {
      setBloodBanksLoading(false);
    }
  }, []);

  // ── Fetch Comprehensive Real Platform Stats ───────────────────────────────
  const fetchPlatformStats = useCallback(async () => {
    try {
      // Run exact head counts in parallel so stats never truncate at 1,000 rows
      const [
        totalUsersRes,
        donorUsersRes,
        requesterUsersRes,
        totalReqRes,
        openReqRes,
        matchedReqRes,
        fulfilledReqRes,
        totalMatchRes,
        pendingMatchRes,
        acceptedMatchRes,
        completedDonRes,
      ] = await Promise.all([
        supabase.from('users').select('id', { count: 'exact', head: true }),
        supabase.from('users').select('id', { count: 'exact', head: true }).ilike('role', 'donor'),
        supabase.from('users').select('id', { count: 'exact', head: true }).ilike('role', 'requester'),
        supabase.from('requests').select('id', { count: 'exact', head: true }),
        supabase.from('requests').select('id', { count: 'exact', head: true }).eq('status', 'open'),
        supabase.from('requests').select('id', { count: 'exact', head: true }).eq('status', 'matched'),
        supabase.from('requests').select('id', { count: 'exact', head: true }).eq('status', 'fulfilled'),
        supabase.from('matches').select('id', { count: 'exact', head: true }),
        supabase.from('matches').select('id', { count: 'exact', head: true }).eq('response_status', 'pending'),
        supabase.from('matches').select('id', { count: 'exact', head: true }).eq('response_status', 'accepted'),
        supabase.from('donations').select('id', { count: 'exact', head: true }).eq('completion_status', 'completed'),
      ]);

      setStats({
        totalUsers: totalUsersRes.count || 0,
        donors: donorUsersRes.count || 0,
        requesters: requesterUsersRes.count || 0,
        totalRequests: totalReqRes.count || 0,
        openRequests: openReqRes.count || 0,
        matchedRequests: matchedReqRes.count || 0,
        fulfilledRequests: fulfilledReqRes.count || 0,
        totalMatches: totalMatchRes.count || 0,
        pendingMatches: pendingMatchRes.count || 0,
        acceptedMatches: acceptedMatchRes.count || 0,
        completedDonations: completedDonRes.count || 0,
      });
    } catch (err) {
      console.error('Error fetching platform stats:', err);
    }
  }, []);

  // ── Fetch Blood Camps (super admin moderation) ──────────────────────────
  const fetchBloodCamps = useCallback(async () => {
    setCampsLoading(true);
    try {
      const { data, error } = await supabase
        .from('blood_camps')
        .select('id, name, organization_name, organizer_id, city, date, status, verified, target_units, start_time, end_time, description')
        .order('date', { ascending: false });
      if (error) throw error;
      setBloodCamps(data || []);
    } catch (err) {
      console.error('Error fetching blood camps:', err);
    } finally {
      setCampsLoading(false);
    }
  }, []);

  const [campRegCounts, setCampRegCounts] = useState({});
  const [updatingCampId, setUpdatingCampId] = useState(null);

  const loadCampRegistrationCounts = useCallback(async () => {
    try {
      const { data } = await supabase.from('camp_registrations').select('camp_id');
      const counts = {};
      (data || []).forEach((r) => {
        if (r.camp_id) counts[r.camp_id] = (counts[r.camp_id] || 0) + 1;
      });
      setCampRegCounts(counts);
    } catch {
      // silent
    }
  }, []);

  useEffect(() => {
    if (bloodCamps.length > 0) loadCampRegistrationCounts();
  }, [bloodCamps, loadCampRegistrationCounts]);

  const updateCampVerified = async (campId, verified) => {
    setUpdatingCampId(campId);
    try {
      const { error } = await supabase.from('blood_camps').update({ verified }).eq('id', campId);
      if (error) throw error;
      setBloodCamps(prev => prev.map(c => c.id === campId ? { ...c, verified } : c));
    } catch (err) { console.error('Error updating camp verification:', err); alert('Failed to update verification.'); }
    finally { setUpdatingCampId(null); }
  };

  const cancelCamp = async (campId) => {
    setUpdatingCampId(campId);
    try {
      const { error } = await supabase.from('blood_camps').update({ status: 'cancelled' }).eq('id', campId);
      if (error) throw error;
      setBloodCamps(prev => prev.map(c => c.id === campId ? { ...c, status: 'cancelled' } : c));
    } catch (err) { console.error('Error cancelling camp:', err); alert('Failed to cancel camp.'); }
    finally { setUpdatingCampId(null); }
  };

  const fetchAllData = useCallback(async () => {
    try {
      // Unblock overview as soon as platform stats arrive; load 6,552 banks in parallel in background
      fetchBloodBanks();
      await fetchPlatformStats();
    } catch (error) {
      console.error('Error fetching dashboard data:', error);
    } finally {
      setLoading(false);
    }
  }, [fetchBloodBanks, fetchPlatformStats]);

  useEffect(() => {
    fetchAllData();
  }, [fetchAllData]);

  // ── Blood Banks Derived Stats & Filters ───────────────────────────────────
  const bloodBankStats = useMemo(() => {
    const total = bloodBanks.length;
    const componentEnabled = bloodBanks.filter((b) => b.component_enabled === true).length;
    const statesSet = new Set(bloodBanks.map((b) => b.state).filter(Boolean));
    const verified = bloodBanks.filter((b) => b.verified === true).length;
    return {
      total,
      componentEnabled,
      statesCount: statesSet.size,
      verified,
    };
  }, [bloodBanks]);

  const uniqueStates = useMemo(() => {
    const states = Array.from(new Set(bloodBanks.map((b) => b.state).filter(Boolean)));
    return states.sort();
  }, [bloodBanks]);

  const filteredBloodBanks = useMemo(() => {
    return bloodBanks.filter((b) => {
      if (bbSearch.trim()) {
        const q = bbSearch.toLowerCase().trim();
        const matchName = b.name?.toLowerCase().includes(q);
        const matchCity = b.city?.toLowerCase().includes(q);
        const matchDistrict = b.district?.toLowerCase().includes(q);
        const matchState = b.state?.toLowerCase().includes(q);
        const matchPincode = String(b.pincode || '').includes(q);
        if (!matchName && !matchCity && !matchDistrict && !matchState && !matchPincode) {
          return false;
        }
      }

      if (bbStateFilter && b.state !== bbStateFilter) {
        return false;
      }

      if (bbComponentFilter === 'enabled' && !b.component_enabled) {
        return false;
      }
      if (bbComponentFilter === 'whole' && b.component_enabled) {
        return false;
      }

      return true;
    });
  }, [bloodBanks, bbSearch, bbStateFilter, bbComponentFilter]);

  const totalBBPages = Math.ceil(filteredBloodBanks.length / BB_ITEMS_PER_PAGE) || 1;
  const currentBBPages = useMemo(() => {
    const start = (bbPage - 1) * BB_ITEMS_PER_PAGE;
    return filteredBloodBanks.slice(start, start + BB_ITEMS_PER_PAGE);
  }, [filteredBloodBanks, bbPage]);

  // Derived proportions for the operational pipeline
  const pipelineRows = useMemo(() => {
    const maxVal = Math.max(
      stats.openRequests,
      stats.matchedRequests,
      stats.fulfilledRequests,
      stats.completedDonations,
      1
    );
    return [
      {
        label: 'Open requests',
        sublabel: 'Awaiting donor matches',
        value: stats.openRequests,
        pct: Math.round((stats.openRequests / maxVal) * 100),
        dotClass: 'bg-amber-500',
        barClass: 'bg-amber-500/80',
      },
      {
        label: 'Matched requests',
        sublabel: 'Donors identified and notified',
        value: stats.matchedRequests,
        pct: Math.round((stats.matchedRequests / maxVal) * 100),
        dotClass: 'bg-sky-500',
        barClass: 'bg-sky-500/80',
      },
      {
        label: 'Fulfilled requests',
        sublabel: 'Completed transfusions',
        value: stats.fulfilledRequests,
        pct: Math.round((stats.fulfilledRequests / maxVal) * 100),
        dotClass: 'bg-emerald-500',
        barClass: 'bg-emerald-500/80',
      },
      {
        label: 'Completed donations',
        sublabel: 'Total recorded units',
        value: stats.completedDonations,
        pct: Math.round((stats.completedDonations / maxVal) * 100),
        dotClass: 'bg-[var(--color-primary)]',
        barClass: 'bg-[var(--color-primary)]',
      },
    ];
  }, [stats]);

  const componentSharePct = bloodBankStats.total > 0
    ? Math.round((bloodBankStats.componentEnabled / bloodBankStats.total) * 100)
    : 0;

  if (loading) {
    return (
      <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
        <Navbar />
        <div className="flex flex-col items-center justify-center py-32 gap-4">
          <Spinner size="md" />
          <p className="text-sm text-[var(--text-muted)]">Loading admin console</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col justify-between transition-colors duration-150">
      <div>
        <Navbar />

        <main className="max-w-content-fluid mx-auto py-8 md:py-10 space-y-8">
          {/* Header */}
          <header className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2.5">
                <h1 className="text-2xl sm:text-3xl font-semibold text-[var(--text-primary)] tracking-tight">
                  Admin console
                </h1>
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] px-2 py-0.5 rounded-md bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
                  <span className="w-1.5 h-1.5 rounded-full bg-[var(--color-primary)]" />
                  Platform owner
                </span>
              </div>
              <p className="text-sm text-[var(--text-secondary)]">
                Network operations, national blood bank directory, and camp verification
              </p>
            </div>

            {userProfile && (
              <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-3.5 py-2 rounded-xl flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-[var(--bg-surface-secondary)] flex items-center justify-center text-[var(--text-secondary)] shrink-0">
                  <Shield className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-medium text-[var(--text-primary)] truncate">{userProfile.name}</p>
                  <p className="text-xs text-[var(--text-muted)] truncate">{userProfile.email}</p>
                </div>
              </div>
            )}
          </header>

          {/* Workspace Navigation Tabs */}
          <nav
            aria-label="Admin workspaces"
            className="flex flex-wrap items-center gap-1 border-b border-[var(--border-subtle)]"
          >
            <button
              type="button"
              onClick={() => setMainTab('overview')}
              className={`relative px-4 py-3 text-sm font-medium transition-colors duration-150 inline-flex items-center gap-2 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] rounded-t-lg ${
                mainTab === 'overview'
                  ? 'text-[var(--text-primary)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <BarChart3 className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
              <span>Platform overview</span>
              {mainTab === 'overview' && (
                <span className="absolute inset-x-0 -bottom-px h-0.5 bg-[var(--color-primary)]" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setMainTab('blood_banks')}
              className={`relative px-4 py-3 text-sm font-medium transition-colors duration-150 inline-flex items-center gap-2 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] rounded-t-lg ${
                mainTab === 'blood_banks'
                  ? 'text-[var(--text-primary)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Building2 className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
              <span>National blood banks</span>
              <span className="text-xs font-mono tabular-nums text-[var(--text-muted)]">
                {bloodBankStats.total > 0 ? bloodBankStats.total.toLocaleString() : '—'}
              </span>
              {mainTab === 'blood_banks' && (
                <span className="absolute inset-x-0 -bottom-px h-0.5 bg-[var(--color-primary)]" />
              )}
            </button>

            <button
              type="button"
              onClick={() => { setMainTab('blood_camps'); fetchBloodCamps(); }}
              className={`relative px-4 py-3 text-sm font-medium transition-colors duration-150 inline-flex items-center gap-2 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] rounded-t-lg ${
                mainTab === 'blood_camps'
                  ? 'text-[var(--text-primary)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Calendar className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
              <span>Blood camps</span>
              {mainTab === 'blood_camps' && (
                <span className="absolute inset-x-0 -bottom-px h-0.5 bg-[var(--color-primary)]" />
              )}
            </button>
          </nav>

          {/* WORKSPACE 1: PLATFORM OVERVIEW */}
          {mainTab === 'overview' && (
            <div className="space-y-6">
              {/* Accounts Summary Strip */}
              <section aria-labelledby="accounts-heading">
                <div className="flex items-center justify-between mb-3">
                  <h2 id="accounts-heading" className="text-sm font-medium text-[var(--text-secondary)]">
                    Platform accounts
                  </h2>
                  <span className="text-xs text-[var(--text-muted)]">Live registry</span>
                </div>

                <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-xl grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[var(--border-subtle)]">
                  <div className="p-5">
                    <p className="text-xs font-medium text-[var(--text-muted)]">Total users</p>
                    <p className="text-2xl sm:text-3xl font-semibold tabular-nums text-[var(--text-primary)] mt-1">
                      {stats.totalUsers.toLocaleString()}
                    </p>
                    <p className="text-xs text-[var(--text-muted)] mt-1">Registered accounts across all roles</p>
                  </div>

                  <div className="p-5">
                    <div className="flex items-center gap-2">
                      <span className="w-1.5 h-1.5 rounded-full bg-[var(--color-primary)]" />
                      <p className="text-xs font-medium text-[var(--text-muted)]">Registered donors</p>
                    </div>
                    <p className="text-2xl sm:text-3xl font-semibold tabular-nums text-[var(--text-primary)] mt-1">
                      {stats.donors.toLocaleString()}
                    </p>
                    <p className="text-xs text-[var(--text-muted)] mt-1">Voluntary blood donors</p>
                  </div>

                  <div className="p-5">
                    <p className="text-xs font-medium text-[var(--text-muted)]">Blood requesters</p>
                    <p className="text-2xl sm:text-3xl font-semibold tabular-nums text-[var(--text-primary)] mt-1">
                      {stats.requesters.toLocaleString()}
                    </p>
                    <p className="text-xs text-[var(--text-muted)] mt-1">Active patient and hospital requesters</p>
                  </div>
                </div>
              </section>

              {/* Main Operational Split: Pipeline Ledger + Directory Summary */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Operational Pipeline (2 cols) */}
                <section
                  aria-labelledby="pipeline-heading"
                  className="lg:col-span-2 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-xl p-5 sm:p-6 flex flex-col justify-between"
                >
                  <div className="flex items-baseline justify-between gap-4 pb-4 border-b border-[var(--border-subtle)]">
                    <div>
                      <h2 id="pipeline-heading" className="text-base font-medium text-[var(--text-primary)]">
                        Request and donation pipeline
                      </h2>
                      <p className="text-xs text-[var(--text-muted)] mt-0.5">
                        End-to-end fulfillment from open request to recorded transfusion
                      </p>
                    </div>
                    <span className="text-xs font-mono tabular-nums text-[var(--text-muted)] shrink-0">
                      {stats.totalRequests.toLocaleString()} total requests
                    </span>
                  </div>

                  <div className="divide-y divide-[var(--border-subtle)] mt-2">
                    {pipelineRows.map((row) => (
                      <div key={row.label} className="py-3.5 first:pt-2 last:pb-0 space-y-2">
                        <div className="flex items-center justify-between gap-4">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className={`w-2 h-2 rounded-full shrink-0 ${row.dotClass}`} />
                            <span className="text-sm font-medium text-[var(--text-primary)] truncate">
                              {row.label}
                            </span>
                            <span className="hidden sm:inline text-xs text-[var(--text-muted)] truncate">
                              {row.sublabel}
                            </span>
                          </div>
                          <span className="text-base font-semibold font-mono tabular-nums text-[var(--text-primary)] shrink-0">
                            {row.value.toLocaleString()}
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-[var(--bg-surface-secondary)] overflow-hidden">
                          <div
                            className={`h-full rounded-full ${row.barClass}`}
                            style={{ width: `${Math.max(row.value > 0 ? 4 : 0, row.pct)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </section>

                {/* National Directory Card (1 col) */}
                <section
                  aria-labelledby="directory-heading"
                  className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-xl p-5 sm:p-6 flex flex-col justify-between gap-6"
                >
                  <div className="space-y-4">
                    <div>
                      <h2 id="directory-heading" className="text-base font-medium text-[var(--text-primary)]">
                        National blood banks
                      </h2>
                      <p className="text-xs text-[var(--text-muted)] mt-0.5 leading-relaxed">
                        Accredited centers across {bloodBankStats.statesCount || 36} states and union territories
                      </p>
                    </div>

                    <div className="divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
                      <div className="py-3 flex items-baseline justify-between gap-4">
                        <span className="text-xs font-medium text-[var(--text-muted)]">Total facilities</span>
                        <span className="text-xl font-semibold font-mono tabular-nums text-[var(--text-primary)]">
                          {bloodBankStats.total > 0 ? bloodBankStats.total.toLocaleString() : '—'}
                        </span>
                      </div>
                      <div className="py-3 flex items-baseline justify-between gap-4">
                        <span className="text-xs font-medium text-[var(--text-muted)]">Component capable</span>
                        <div className="text-right">
                          <span className="text-xl font-semibold font-mono tabular-nums text-[var(--text-primary)]">
                            {bloodBankStats.componentEnabled > 0 ? bloodBankStats.componentEnabled.toLocaleString() : '—'}
                          </span>
                          {bloodBankStats.total > 0 && (
                            <span className="ml-2 text-xs font-mono tabular-nums text-[var(--text-muted)]">
                              ({componentSharePct}%)
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setMainTab('blood_banks')}
                    className="w-full py-2.5 text-xs font-medium inline-flex items-center justify-center gap-2"
                  >
                    <span>Browse directory</span>
                    <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.5} aria-hidden="true" />
                  </Button>
                </section>
              </div>
            </div>
          )}

          {/* WORKSPACE 2: NATIONAL BLOOD BANK DIRECTORY */}
          {mainTab === 'blood_banks' && (
            <div className="space-y-5">
              {/* Directory Toolbar */}
              <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-xl p-4 sm:p-5 space-y-4">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div>
                    <h2 className="text-base font-medium text-[var(--text-primary)]">
                      National blood bank directory
                    </h2>
                    <p className="text-xs text-[var(--text-muted)] mt-0.5 tabular-nums">
                      Showing {filteredBloodBanks.length.toLocaleString()} facilities across India
                    </p>
                  </div>

                  <div className="relative w-full md:w-80">
                    <Search
                      className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      strokeWidth={1.5}
                      aria-hidden="true"
                    />
                    <input
                      type="text"
                      value={bbSearch}
                      onChange={(e) => {
                        setBbSearch(e.target.value);
                        setBbPage(1);
                      }}
                      placeholder="Search facility, city, or PIN"
                      className="w-full pl-10 pr-4 py-2 bg-[var(--bg-surface-secondary)] border border-[var(--border-subtle)] rounded-lg text-sm text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:ring-2 focus:ring-[var(--color-primary)]/20 focus:border-[var(--color-primary)] outline-none transition-colors duration-150"
                    />
                  </div>
                </div>

                {/* Filter Controls */}
                <div className="flex flex-wrap items-center gap-3 pt-4 border-t border-[var(--border-subtle)]">
                  <div className="flex items-center gap-2">
                    <label htmlFor="bb-state-filter" className="text-xs font-medium text-[var(--text-muted)]">
                      State
                    </label>
                    <select
                      id="bb-state-filter"
                      value={bbStateFilter}
                      onChange={(e) => {
                        setBbStateFilter(e.target.value);
                        setBbPage(1);
                      }}
                      className="px-3 py-1.5 bg-[var(--bg-surface-secondary)] border border-[var(--border-subtle)] rounded-lg text-xs text-[var(--text-primary)] outline-none cursor-pointer focus:border-[var(--color-primary)]"
                    >
                      <option value="">All states ({uniqueStates.length})</option>
                      {uniqueStates.map((st) => (
                        <option key={st} value={st} className="text-[var(--text-primary)] bg-[var(--bg-surface)]">
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center gap-2">
                    <label htmlFor="bb-capability-filter" className="text-xs font-medium text-[var(--text-muted)]">
                      Capability
                    </label>
                    <select
                      id="bb-capability-filter"
                      value={bbComponentFilter}
                      onChange={(e) => {
                        setBbComponentFilter(e.target.value);
                        setBbPage(1);
                      }}
                      className="px-3 py-1.5 bg-[var(--bg-surface-secondary)] border border-[var(--border-subtle)] rounded-lg text-xs text-[var(--text-primary)] outline-none cursor-pointer focus:border-[var(--color-primary)]"
                    >
                      <option value="all">All capabilities</option>
                      <option value="enabled">Component capable only</option>
                      <option value="whole">Whole blood only</option>
                    </select>
                  </div>

                  {(bbSearch || bbStateFilter || bbComponentFilter !== 'all') && (
                    <button
                      type="button"
                      onClick={() => {
                        setBbSearch('');
                        setBbStateFilter('');
                        setBbComponentFilter('all');
                        setBbPage(1);
                      }}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] ml-auto cursor-pointer transition-colors duration-150"
                    >
                      <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.5} aria-hidden="true" />
                      <span>Reset filters</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Blood Bank Table */}
              <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-xl overflow-hidden">
                {bloodBanksLoading ? (
                  <div className="flex flex-col items-center justify-center py-20 gap-3">
                    <Spinner size="md" />
                    <p className="text-xs text-[var(--text-muted)]">Loading national directory</p>
                  </div>
                ) : filteredBloodBanks.length === 0 ? (
                  <div className="text-center py-20 px-4">
                    <div className="w-10 h-10 rounded-lg bg-[var(--bg-surface-secondary)] border border-[var(--border-subtle)] mx-auto mb-3 flex items-center justify-center text-[var(--text-muted)]">
                      <Search className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
                    </div>
                    <h3 className="text-sm font-medium text-[var(--text-primary)]">No blood banks matched filters</h3>
                    <p className="text-xs text-[var(--text-muted)] mt-1">
                      Adjust your search query or state filter
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[var(--bg-surface-secondary)] border-b border-[var(--border-subtle)] text-[var(--text-muted)] font-medium text-xs">
                        <tr>
                          <th className="px-5 py-3">Facility name</th>
                          <th className="px-4 py-3">Location</th>
                          <th className="px-4 py-3">Category</th>
                          <th className="px-4 py-3">Component status</th>
                          <th className="px-4 py-3">Contact</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border-subtle)]">
                        {currentBBPages.map((b, idx) => (
                          <tr key={b.id || idx} className="hover:bg-[var(--bg-surface-secondary)]/60 transition-colors duration-150">
                            <td className="px-5 py-3.5 font-medium text-[var(--text-primary)] max-w-xs truncate">
                              {b.name}
                            </td>
                            <td className="px-4 py-3.5 text-[var(--text-secondary)]">
                              <span>{b.city}</span>
                              {b.state && <span className="text-[var(--text-muted)]">, {b.state}</span>}
                            </td>
                            <td className="px-4 py-3.5 text-[var(--text-secondary)]">
                              {b.category}
                            </td>
                            <td className="px-4 py-3.5">
                              {b.component_enabled ? (
                                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-primary)]">
                                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                  Component capable
                                </span>
                              ) : (
                                <span className="text-xs text-[var(--text-muted)]">Whole blood</span>
                              )}
                            </td>
                            <td className="px-4 py-3.5 font-mono tabular-nums text-[var(--text-primary)]">
                              {b.phone ? (
                                <a href={`tel:${b.phone}`} className="hover:underline hover:text-[var(--color-primary)]">
                                  {b.phone}
                                </a>
                              ) : (
                                <span className="text-[var(--text-muted)]">—</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* Pagination Controls */}
                {filteredBloodBanks.length > BB_ITEMS_PER_PAGE && (
                  <div className="px-5 py-3.5 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-3 text-xs">
                    <p className="text-[var(--text-muted)] tabular-nums">
                      Page <span className="font-medium text-[var(--text-primary)]">{bbPage}</span> of{' '}
                      <span className="font-medium text-[var(--text-primary)]">{totalBBPages}</span> ({filteredBloodBanks.length.toLocaleString()} facilities)
                    </p>

                    <div className="flex items-center gap-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={bbPage <= 1}
                        onClick={() => setBbPage((p) => Math.max(1, p - 1))}
                        className="text-xs py-1.5 px-3 inline-flex items-center gap-1.5"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" strokeWidth={1.5} aria-hidden="true" />
                        <span>Previous</span>
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={bbPage >= totalBBPages}
                        onClick={() => setBbPage((p) => Math.min(totalBBPages, p + 1))}
                        className="text-xs py-1.5 px-3 inline-flex items-center gap-1.5"
                      >
                        <span>Next</span>
                        <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.5} aria-hidden="true" />
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* WORKSPACE 3: BLOOD CAMPS MANAGEMENT */}
          {mainTab === 'blood_camps' && (
            <div className="space-y-5">
              <div>
                <h2 className="text-base font-medium text-[var(--text-primary)]">Blood camp verification</h2>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">Verify, unverify, or cancel donation camps</p>
              </div>

              {campsLoading ? (
                <div className="flex justify-center py-16">
                  <Spinner size="md" label="Loading camps" />
                </div>
              ) : bloodCamps.length === 0 ? (
                <div className="text-center py-16 px-4 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-xl">
                  <p className="text-sm font-medium text-[var(--text-primary)]">No blood camps yet</p>
                  <p className="text-xs text-[var(--text-muted)] mt-1">
                    Camps will appear here when organizers create them
                  </p>
                </div>
              ) : (
                <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-xl overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[var(--bg-surface-secondary)] border-b border-[var(--border-subtle)] text-[var(--text-muted)] font-medium text-xs">
                        <tr>
                          <th className="px-4 py-3">Camp</th>
                          <th className="px-4 py-3">Organization</th>
                          <th className="px-4 py-3">City</th>
                          <th className="px-4 py-3">Date</th>
                          <th className="px-4 py-3">Location</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="px-4 py-3">Verification</th>
                          <th className="px-4 py-3 text-right">Registrations</th>
                          <th className="px-4 py-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border-subtle)]">
                        {bloodCamps.map((camp) => {
                          const dateStr = camp.date
                            ? new Date(camp.date + 'T00:00:00').toLocaleDateString('en-IN', {
                                day: 'numeric',
                                month: 'short',
                                year: 'numeric',
                              })
                            : '—';
                          const statusLabel = camp.status
                            ? camp.status.charAt(0).toUpperCase() + camp.status.slice(1)
                            : '—';
                          const gmapsMatch = camp.description?.match(/\[Google Maps\]\((https?:\/\/[^\s)]+)\)/i);

                          return (
                            <tr key={camp.id} className="hover:bg-[var(--bg-surface-secondary)]/60 transition-colors duration-150">
                              <td className="px-4 py-3.5 font-medium text-[var(--text-primary)] max-w-xs truncate">
                                {camp.name}
                              </td>
                              <td className="px-4 py-3.5 text-[var(--text-secondary)]">{camp.organization_name}</td>
                              <td className="px-4 py-3.5 text-[var(--text-secondary)]">{camp.city}</td>
                              <td className="px-4 py-3.5 tabular-nums text-[var(--text-secondary)]">{dateStr}</td>
                              <td className="px-4 py-3.5">
                                {gmapsMatch ? (
                                  <a
                                    href={gmapsMatch[1]}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 text-xs font-medium text-[var(--text-primary)] hover:text-[var(--color-primary)] hover:underline"
                                  >
                                    <span>Maps</span>
                                    <ArrowUpRight className="w-3.5 h-3.5" strokeWidth={1.5} aria-hidden="true" />
                                  </a>
                                ) : (
                                  <span className="text-xs text-[var(--text-muted)]">No link</span>
                                )}
                              </td>
                              <td className="px-4 py-3.5">
                                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
                                  <span
                                    className={`w-1.5 h-1.5 rounded-full ${
                                      camp.status === 'upcoming'
                                        ? 'bg-emerald-500'
                                        : camp.status === 'completed'
                                          ? 'bg-sky-500'
                                          : 'bg-[var(--text-muted)]'
                                    }`}
                                  />
                                  {statusLabel}
                                </span>
                              </td>
                              <td className="px-4 py-3.5">
                                {camp.verified ? (
                                  <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                                    <Check className="w-3.5 h-3.5" strokeWidth={1.5} aria-hidden="true" />
                                    Verified
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-600 dark:text-amber-400">
                                    <Clock className="w-3.5 h-3.5" strokeWidth={1.5} aria-hidden="true" />
                                    Pending
                                  </span>
                                )}
                              </td>
                              <td className="px-4 py-3.5 text-right font-mono tabular-nums text-[var(--text-primary)]">
                                {campRegCounts[camp.id] ?? '—'}
                              </td>
                              <td className="px-4 py-3.5 text-right space-x-1.5 whitespace-nowrap">
                                {!camp.verified && camp.status !== 'cancelled' && camp.status !== 'completed' && (
                                  <Button
                                    size="sm"
                                    variant="success"
                                    className="text-xs py-1 px-2.5"
                                    disabled={updatingCampId === camp.id}
                                    loading={updatingCampId === camp.id}
                                    onClick={() => updateCampVerified(camp.id, true)}
                                  >
                                    Verify
                                  </Button>
                                )}
                                {camp.verified && camp.status !== 'cancelled' && (
                                  <Button
                                    size="sm"
                                    variant="secondary"
                                    className="text-xs py-1 px-2.5"
                                    disabled={updatingCampId === camp.id}
                                    onClick={() => updateCampVerified(camp.id, false)}
                                  >
                                    Unverify
                                  </Button>
                                )}
                                {camp.status === 'upcoming' && (
                                  <Button
                                    size="sm"
                                    variant="danger"
                                    className="text-xs py-1 px-2.5"
                                    disabled={updatingCampId === camp.id}
                                    onClick={() => cancelCamp(camp.id)}
                                  >
                                    Cancel
                                  </Button>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}
        </main>
      </div>

      <footer className="py-4 text-center text-xs text-[var(--text-muted)] border-t border-[var(--border-subtle)]">
        © {new Date().getFullYear()} LifeLink · National Emergency Blood Donation Network
      </footer>
    </div>
  );
};
