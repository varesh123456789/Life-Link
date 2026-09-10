import { useState, useEffect, useCallback, useMemo } from 'react';
import { useAuth } from '../../context/AuthContext';
import { Navbar } from '../../components/common/Navbar';
import { Card } from '../../components/common/Card';
import { Button } from '../../components/common/Button';
import { Badge } from '../../components/common/Badge';
import { Spinner } from '../../components/common/Spinner';
import { supabase } from '../../lib/supabaseClient';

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
      const { data: dbBanks, error: dbErr } = await supabase
        .from('blood_banks')
        .select('*');

      if (!dbErr && dbBanks && dbBanks.length > 0) {
        setBloodBanks(dbBanks);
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
      // 1. Users
      const { data: users } = await supabase.from('users').select('role');
      const userList = users || [];
      const donorCount = userList.filter((u) => u.role?.toLowerCase() === 'donor').length;
      const requesterCount = userList.filter((u) => u.role?.toLowerCase() === 'requester').length;

      // 2. Requests
      const { data: requests } = await supabase.from('requests').select('status');
      const reqList = requests || [];
      const openReqs = reqList.filter((r) => r.status === 'open').length;
      const matchedReqs = reqList.filter((r) => r.status === 'matched').length;
      const fulfilledReqs = reqList.filter((r) => r.status === 'fulfilled').length;

      // 3. Matches
      const { data: matches } = await supabase.from('matches').select('response_status');
      const matchList = matches || [];
      const pendingM = matchList.filter((m) => m.response_status === 'pending').length;
      const acceptedM = matchList.filter((m) => m.response_status === 'accepted').length;

      // 4. Donations
      const { data: donations } = await supabase.from('donations').select('completion_status');
      const donList = donations || [];
      const completedD = donList.filter((d) => d.completion_status === 'completed').length;

      setStats({
        totalUsers: userList.length,
        donors: donorCount,
        requesters: requesterCount,
        totalRequests: reqList.length,
        openRequests: openReqs,
        matchedRequests: matchedReqs,
        fulfilledRequests: fulfilledReqs,
        totalMatches: matchList.length,
        pendingMatches: pendingM,
        acceptedMatches: acceptedM,
        completedDonations: completedD,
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
        .select('id, name, organization_name, organizer_id, city, date, status, verified, target_units, start_time, end_time')
        .order('date', { ascending: false });
      if (error) throw error;
      setBloodCamps(data || []);
    } catch (err) {
      console.error('Error fetching blood camps:', err);
    } finally {
      setCampsLoading(false);
    }
  }, []);

  const fetchCampCounts = useCallback(async () => {
    const counts = {};
    for (const camp of bloodCamps) {
      const { count } = await supabase.from('camp_registrations').select('id', { count: 'exact', head: true }).eq('camp_id', camp.id);
      counts[camp.id] = count || 0;
    }
    return counts;
  }, [bloodCamps]);

  const [campRegCounts, setCampRegCounts] = useState({});
  const [updatingCampId, setUpdatingCampId] = useState(null);

  const loadCampRegistrationCounts = useCallback(async (camps) => {
    const counts = {};
    for (const camp of camps) {
      try {
        const { count } = await supabase.from('camp_registrations').select('id', { count: 'exact', head: true }).eq('camp_id', camp.id);
        counts[camp.id] = count || 0;
      } catch { counts[camp.id] = 0; }
    }
    setCampRegCounts(counts);
  }, []);

  useEffect(() => {
    if (bloodCamps.length > 0) loadCampRegistrationCounts(bloodCamps);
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
      await Promise.all([
        fetchBloodBanks(),
        fetchPlatformStats(),
      ]);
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

  if (loading) {
    return (
      <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
        <Navbar />
        <div className="flex flex-col items-center justify-center py-32 space-y-4">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[var(--color-primary)] dark:border-[#E21A3A]" />
          <p className="text-xs uppercase tracking-widest text-[var(--text-muted)] font-mono">Loading Super Admin Workspace…</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col justify-between transition-colors duration-200">
      <div>
        <Navbar />
        
        <main className="max-w-content-fluid mx-auto py-8 md:py-10">
          
          {/* Main Top Header */}
          <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-3 mb-1">
                <h1 className="text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] tracking-tight">
                  Super Admin Dashboard
                </h1>
                <Badge variant="danger" size="xs">
                  Platform Owner
                </Badge>
              </div>
              <p className="text-xs sm:text-sm text-[var(--text-muted)]">
                Platform operational metrics and national blood bank directory management
              </p>
            </div>
            
            {userProfile && (
              <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-3.5 py-2 rounded-2xl flex items-center gap-3 shadow-sm">
                <div className="w-8 h-8 rounded-xl bg-[var(--bg-surface-secondary)] border border-[var(--border-subtle)] flex items-center justify-center text-sm">
                  🛡️
                </div>
                <div>
                  <p className="text-xs font-bold text-[var(--text-primary)] leading-tight">{userProfile.name}</p>
                  <p className="text-[11px] text-[var(--text-muted)] font-mono leading-tight">{userProfile.email}</p>
                </div>
              </div>
            )}
          </div>

          {/* Primary Top Navigation Tabs (Three Workspaces) */}
          <div className="flex flex-wrap items-center gap-2 sm:gap-3 border-b border-[var(--border-subtle)] pb-4 mb-8">
            <button
              type="button"
              onClick={() => setMainTab('overview')}
              className={`px-4 sm:px-5 py-2.5 rounded-xl font-bold text-xs sm:text-sm transition-all flex items-center gap-2 cursor-pointer ${
                mainTab === 'overview'
                  ? 'bg-[var(--color-primary)] text-[var(--text-inverse)] shadow-xs'
                  : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-subtle)] hover:bg-[var(--bg-surface-secondary)]'
              }`}
            >
              <span>📊 Platform Overview</span>
            </button>

            <button
              type="button"
              onClick={() => setMainTab('blood_banks')}
              className={`px-4 sm:px-5 py-2.5 rounded-xl font-bold text-xs sm:text-sm transition-all flex items-center gap-2 cursor-pointer ${
                mainTab === 'blood_banks'
                  ? 'bg-[var(--color-primary)] text-[var(--text-inverse)] shadow-xs'
                  : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-subtle)] hover:bg-[var(--bg-surface-secondary)]'
              }`}
            >
              <span>National Blood Banks</span>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-[var(--bg-surface-secondary)] text-[var(--text-secondary)] font-mono border border-[var(--border-subtle)]">
                {bloodBankStats.total > 0 ? bloodBankStats.total.toLocaleString() : '—'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => { setMainTab('blood_camps'); fetchBloodCamps(); }}
              className={`px-4 sm:px-5 py-2.5 rounded-xl font-bold text-xs sm:text-sm transition-all flex items-center gap-2 cursor-pointer ${
                mainTab === 'blood_camps'
                  ? 'bg-[var(--color-primary)] text-[var(--text-inverse)] shadow-xs'
                  : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-subtle)] hover:bg-[var(--bg-surface-secondary)]'
              }`}
            >
              <span>Blood Camps</span>
            </button>
          </div>

          {/* ═══════════════════════════════════════════════════════════════════ */}
          {/* WORKSPACE 1: PLATFORM OVERVIEW                                      */}
          {/* ═══════════════════════════════════════════════════════════════════ */}
          {mainTab === 'overview' && (
            <div className="space-y-8 animate-in fade-in duration-200">
              
              {/* SECTION A: PLATFORM ACCOUNTS */}
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                    Platform Accounts
                  </h2>
                  <span className="text-[11px] text-[var(--text-muted)] font-mono">Real-Time Registry</span>
                </div>
                
                <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
                  <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl p-4 shadow-sm">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">Total Users</p>
                    <p className="text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] mt-1">{stats.totalUsers.toLocaleString()}</p>
                    <p className="text-[11px] text-[var(--text-muted)] mt-1">Platform user accounts</p>
                  </div>

                  <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl p-4 shadow-sm">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-primary)]">Registered Donors</p>
                    <p className="text-2xl sm:text-3xl font-extrabold text-[var(--color-primary)] mt-1">{stats.donors.toLocaleString()}</p>
                    <p className="text-[11px] text-[var(--text-muted)] mt-1">Voluntary blood donors</p>
                  </div>

                  <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl p-4 shadow-sm">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-info)]">Blood Requesters</p>
                    <p className="text-2xl sm:text-3xl font-extrabold text-[var(--color-info)] mt-1">{stats.requesters.toLocaleString()}</p>
                    <p className="text-[11px] text-[var(--text-muted)] mt-1">Active recipient accounts</p>
                  </div>
                </div>
              </div>

              {/* SECTION B: NATIONAL DIRECTORY */}
              <div>
                <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-3">
                  National Directory
                </h2>

                <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-3xl p-6 sm:p-7 flex flex-col justify-between hover:border-[var(--border-medium)] transition-all shadow-sm">
                  <div>
                    <div className="flex items-center justify-between mb-4">
                      <div className="flex items-center gap-2.5">
                        <h3 className="text-lg font-bold text-[var(--text-primary)]">
                          National Blood Banks
                        </h3>
                      </div>
                      <Badge variant="info" size="xs">
                        National Directory
                      </Badge>
                    </div>

                    <p className="text-xs text-[var(--text-secondary)] mb-6 leading-relaxed">
                      Public facility directory providing pan-India blood bank locations, categories, and component separation facilities.
                    </p>

                    <div className="grid grid-cols-2 gap-3 mb-6">
                      <div className="bg-[var(--bg-surface-secondary)] border border-[var(--border-subtle)] p-3.5 rounded-2xl">
                        <p className="text-[11px] text-[var(--text-muted)] font-bold uppercase tracking-wider">Total Facilities</p>
                        <p className="text-2xl font-extrabold text-[var(--text-primary)] mt-0.5">
                          {bloodBankStats.total > 0 ? bloodBankStats.total.toLocaleString() : '—'}
                        </p>
                      </div>
                      <div className="bg-[var(--bg-surface-secondary)] border border-[var(--border-subtle)] p-3.5 rounded-2xl">
                        <p className="text-[11px] text-[var(--text-muted)] font-bold uppercase tracking-wider">Component Capable</p>
                        <p className="text-2xl font-extrabold text-purple-600 dark:text-purple-400 mt-0.5">
                          {bloodBankStats.componentEnabled > 0 ? bloodBankStats.componentEnabled.toLocaleString() : '—'}
                        </p>
                      </div>
                    </div>
                  </div>

                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setMainTab('blood_banks')}
                    className="w-full py-2.5 text-xs font-bold shadow-sm"
                  >
                    Browse National Directory ({bloodBankStats.total.toLocaleString()}) →
                  </Button>
                </div>
              </div>

              {/* SECTION C: OPERATIONAL SUMMARY */}
              <div>
                <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-3">
                  Operational Summary
                </h2>

                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                  <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl p-4 shadow-sm">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-warning)]">Open Requests</p>
                    <p className="text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] mt-1">{stats.openRequests.toLocaleString()}</p>
                    <p className="text-[11px] text-[var(--text-muted)] mt-1">Awaiting donor matches</p>
                  </div>

                  <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl p-4 shadow-sm">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-info)]">Matched Requests</p>
                    <p className="text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] mt-1">{stats.matchedRequests.toLocaleString()}</p>
                    <p className="text-[11px] text-[var(--text-muted)] mt-1">Donors identified & notified</p>
                  </div>

                  <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl p-4 shadow-sm">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-success)]">Fulfilled Requests</p>
                    <p className="text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] mt-1">{stats.fulfilledRequests.toLocaleString()}</p>
                    <p className="text-[11px] text-[var(--text-muted)] mt-1">Completed transfusions</p>
                  </div>

                  <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl p-4 shadow-sm">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-purple-600 dark:text-purple-400">Completed Donations</p>
                    <p className="text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] mt-1">{stats.completedDonations.toLocaleString()}</p>
                    <p className="text-[11px] text-[var(--text-muted)] mt-1">Total recorded units</p>
                  </div>
                </div>
              </div>

            </div>
          )}

          {/* ═══════════════════════════════════════════════════════════════════ */}
          {/* WORKSPACE 2: NATIONAL BLOOD BANK DIRECTORY                          */}
          {/* ═══════════════════════════════════════════════════════════════════ */}
          {mainTab === 'blood_banks' && (
            <div className="space-y-6 animate-in fade-in duration-200">
              
              {/* Directory Toolbar Filters */}
              <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-3xl p-5 sm:p-6 shadow-sm space-y-4">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div>
                    <h3 className="text-base font-bold text-[var(--text-primary)]">
                      National Blood Bank Directory
                    </h3>
                    <p className="text-xs text-[var(--text-muted)] mt-0.5">
                      Showing {filteredBloodBanks.length.toLocaleString()} facilities across India
                    </p>
                  </div>

                  {/* Search Bar */}
                  <div className="w-full md:w-80">
                    <input
                      type="text"
                      value={bbSearch}
                      onChange={(e) => {
                        setBbSearch(e.target.value);
                        setBbPage(1);
                      }}
                      placeholder="Search facility name, city, district, pin…"
                      className="w-full px-4 py-2.5 bg-[var(--bg-surface-secondary)] border border-[var(--border-subtle)] rounded-xl text-xs sm:text-sm text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:ring-2 focus:ring-[var(--color-primary)]/20 focus:border-[var(--color-primary)] outline-none"
                    />
                  </div>
                </div>

                {/* Filter Controls: State + Component Capable */}
                <div className="flex flex-wrap items-center gap-3 pt-4 border-t border-[var(--border-subtle)]">
                  {/* State Filter */}
                  <div className="flex items-center gap-2">
                    <label className="text-xs font-bold text-[var(--text-muted)] uppercase tracking-wider">State:</label>
                    <select
                      value={bbStateFilter}
                      onChange={(e) => {
                        setBbStateFilter(e.target.value);
                        setBbPage(1);
                      }}
                      className="px-3 py-1.5 bg-[var(--bg-surface-secondary)] border border-[var(--border-subtle)] rounded-xl text-xs text-[var(--text-primary)] outline-none cursor-pointer"
                    >
                      <option value="">All States ({uniqueStates.length})</option>
                      {uniqueStates.map((st) => (
                        <option key={st} value={st} className="text-[var(--text-primary)] bg-[var(--bg-surface)]">
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Component Filter */}
                  <div className="flex items-center gap-2">
                    <label className="text-xs font-bold text-[var(--text-muted)] uppercase tracking-wider">Capability:</label>
                    <select
                      value={bbComponentFilter}
                      onChange={(e) => {
                        setBbComponentFilter(e.target.value);
                        setBbPage(1);
                      }}
                      className="px-3 py-1.5 bg-[var(--bg-surface-secondary)] border border-[var(--border-subtle)] rounded-xl text-xs text-[var(--text-primary)] outline-none cursor-pointer"
                    >
                      <option value="all">All Capabilities</option>
                      <option value="enabled">⚡ Component Capable Only</option>
                      <option value="whole">Whole Blood Only</option>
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
                      className="text-xs font-bold text-[var(--color-primary)] hover:underline ml-auto cursor-pointer"
                    >
                      Reset Filters ✕
                    </button>
                  )}
                </div>
              </div>

              {/* Blood Bank Table */}
              <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-3xl overflow-hidden shadow-sm">
                {bloodBanksLoading ? (
                  <div className="flex flex-col items-center justify-center py-20 space-y-3">
                    <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-[var(--color-primary)] dark:border-[#E21A3A]" />
                    <p className="text-xs text-[var(--text-muted)] font-mono">Loading National Directory…</p>
                  </div>
                ) : filteredBloodBanks.length === 0 ? (
                  <div className="text-center py-20">
                    <div className="text-4xl mb-2">🔍</div>
                    <h4 className="text-sm font-bold text-[var(--text-primary)]">No blood banks matched filters</h4>
                    <p className="text-xs text-[var(--text-muted)] mt-1">
                      Try adjusting your search query or state filter.
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[var(--bg-surface-secondary)] border-b border-[var(--border-subtle)] text-[var(--text-muted)] uppercase tracking-wider font-bold text-[11px]">
                        <tr>
                          <th className="px-5 py-3.5">Facility Name</th>
                          <th className="px-4 py-3.5">Location</th>
                          <th className="px-4 py-3.5">Category</th>
                          <th className="px-4 py-3.5">Component Status</th>
                          <th className="px-4 py-3.5">Contact</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border-subtle)]">
                        {currentBBPages.map((b, idx) => (
                          <tr key={b.id || idx} className="hover:bg-[var(--bg-surface-secondary)] transition-colors">
                            <td className="px-5 py-3.5 font-bold text-[var(--text-primary)] max-w-xs truncate">
                              {b.name}
                            </td>
                            <td className="px-4 py-3.5 text-[var(--text-secondary)]">
                              <span>{b.city}</span>
                              {b.state && <span className="text-[var(--text-muted)]">, {b.state}</span>}
                            </td>
                            <td className="px-4 py-3.5">
                              <span className="font-semibold text-[var(--text-secondary)]">{b.category}</span>
                            </td>
                            <td className="px-4 py-3.5">
                              {b.component_enabled ? (
                                <Badge variant="purple" size="xs">
                                  ⚡ Component Capable
                                </Badge>
                              ) : (
                                <span className="text-[var(--text-muted)]">Whole Blood</span>
                              )}
                            </td>
                            <td className="px-4 py-3.5 font-mono text-[var(--text-primary)]">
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
                  <div className="p-4 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-3 text-xs">
                    <p className="text-[var(--text-muted)] font-mono">
                      Page <strong className="text-[var(--text-primary)]">{bbPage}</strong> of <strong className="text-[var(--text-primary)]">{totalBBPages}</strong> ({filteredBloodBanks.length.toLocaleString()} total facilities)
                    </p>

                    <div className="flex items-center gap-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={bbPage <= 1}
                        onClick={() => setBbPage((p) => Math.max(1, p - 1))}
                        className="text-xs py-1 px-3"
                      >
                        ← Previous
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={bbPage >= totalBBPages}
                        onClick={() => setBbPage((p) => Math.min(totalBBPages, p + 1))}
                        className="text-xs py-1 px-3"
                      >
                        Next →
                      </Button>
                    </div>
                  </div>
                )}
              </div>

            </div>
          )}

          {/* ═══════════════════════════════════════════════════════════════════ */}
          {/* WORKSPACE 3: BLOOD CAMPS MANAGEMENT                                 */}
          {/* ═══════════════════════════════════════════════════════════════════ */}
          {mainTab === 'blood_camps' && (
            <div className="space-y-6 animate-in fade-in duration-200">
              <h3 className="text-base font-bold text-[var(--text-primary)]">Blood Camp Verification</h3>
              <p className="text-xs text-[var(--text-muted)]">Verify, unverify, or cancel donation camps.</p>

              {campsLoading ? (
                <div className="flex justify-center py-16"><Spinner size="md" label="Loading camps" /></div>
              ) : bloodCamps.length === 0 ? (
                <div className="text-center py-16 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-3xl">
                  <p className="text-sm font-bold text-[var(--text-primary)]">No blood camps yet.</p>
                  <p className="text-xs text-[var(--text-muted)] mt-1">Camps will appear here when organizers create them.</p>
                </div>
              ) : (
                <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-3xl overflow-hidden shadow-sm">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[var(--bg-surface-secondary)] border-b border-[var(--border-subtle)] text-[var(--text-muted)] uppercase tracking-wider font-bold text-[10px]">
                        <tr>
                          <th className="px-4 py-3">Camp</th>
                          <th className="px-4 py-3">Organization</th>
                          <th className="px-4 py-3">City</th>
                          <th className="px-4 py-3">Date</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="px-4 py-3">Verified</th>
                          <th className="px-4 py-3">Registrations</th>
                          <th className="px-4 py-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border-subtle)]">
                        {bloodCamps.map(camp => {
                          const dateStr = camp.date ? new Date(camp.date + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
                          const isDone = camp.status === 'completed' || camp.status === 'cancelled';
                          return (
                            <tr key={camp.id} className="hover:bg-[var(--bg-surface-secondary)] transition-colors">
                              <td className="px-4 py-3 font-bold text-[var(--text-primary)] max-w-xs truncate">{camp.name}</td>
                              <td className="px-4 py-3 text-[var(--text-secondary)]">{camp.organization_name}</td>
                              <td className="px-4 py-3 text-[var(--text-secondary)]">{camp.city}</td>
                              <td className="px-4 py-3 text-[var(--text-secondary)]">{dateStr}</td>
                              <td className="px-4 py-3">
                                <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${
                                  camp.status === 'completed' ? 'bg-blue-500/10 text-blue-400 border border-blue-500/20' :
                                  camp.status === 'cancelled' ? 'bg-gray-500/10 text-gray-400 border border-gray-500/20' :
                                  camp.status === 'upcoming' ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' :
                                  'bg-[var(--bg-surface-secondary)] text-[var(--text-muted)] border border-[var(--border-subtle)]'
                                }`}>{camp.status}</span>
                              </td>
                              <td className="px-4 py-3">
                                {camp.verified ? (
                                  <span className="text-[11px] font-bold text-emerald-400">✓ Verified</span>
                                ) : (
                                  <span className="text-[11px] font-bold text-yellow-500">Pending Verification</span>
                                )}
                              </td>
                              <td className="px-4 py-3 font-mono text-[var(--text-primary)]">{campRegCounts[camp.id] ?? '—'}</td>
                              <td className="px-4 py-3 text-right space-x-1">
                                {!camp.verified && camp.status !== 'cancelled' && camp.status !== 'completed' && (
                                  <Button size="sm" variant="success" className="text-[10px] py-1 px-2" disabled={updatingCampId === camp.id} loading={updatingCampId === camp.id} onClick={() => updateCampVerified(camp.id, true)}>Verify</Button>
                                )}
                                {camp.verified && camp.status !== 'cancelled' && (
                                  <Button size="sm" variant="secondary" className="text-[10px] py-1 px-2" disabled={updatingCampId === camp.id} onClick={() => updateCampVerified(camp.id, false)}>Unverify</Button>
                                )}
                                {camp.status === 'upcoming' && (
                                  <Button size="sm" variant="danger" className="text-[10px] py-1 px-2" disabled={updatingCampId === camp.id} onClick={() => cancelCamp(camp.id)}>Cancel</Button>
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
        © {new Date().getFullYear()} LifeLink. National Emergency Blood Donation Network.
      </footer>
    </div>
  );
};
