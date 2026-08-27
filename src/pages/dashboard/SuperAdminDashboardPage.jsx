import { useState, useEffect, useCallback, useMemo } from 'react';
import { useAuth } from '../../context/AuthContext';
import { Navbar } from '../../components/common/Navbar';
import { Card } from '../../components/common/Card';
import { Button } from '../../components/common/Button';
import { Badge } from '../../components/common/Badge';
import { supabase } from '../../lib/supabaseClient';

export const SuperAdminDashboardPage = () => {
  const { userProfile } = useAuth();

  // Primary Navigation Workspaces: 'overview' | 'hospitals' | 'blood_banks'
  const [mainTab, setMainTab] = useState('overview');

  // LifeLink Hospitals Sub-tab: 'pending' | 'approved'
  const [hospitalSubTab, setHospitalSubTab] = useState('pending');
  const [hospitalSearch, setHospitalSearch] = useState('');

  // Data states
  const [pendingHospitals, setPendingHospitals] = useState([]);
  const [approvedHospitals, setApprovedHospitals] = useState([]);
  const [bloodBanks, setBloodBanks] = useState([]);
  const [bloodBanksLoading, setBloodBanksLoading] = useState(true);

  // Real platform metrics from database
  const [stats, setStats] = useState({
    totalUsers: 0,
    donors: 0,
    requesters: 0,
    hospitalAdmins: 0,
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
  const [actionLoading, setActionLoading] = useState(null); // hospital id in progress

  // Blood Bank search and filter states
  const [bbSearch, setBbSearch] = useState('');
  const [bbStateFilter, setBbStateFilter] = useState('');
  const [bbComponentFilter, setBbComponentFilter] = useState('all'); // 'all' | 'enabled' | 'whole'
  const [bbPage, setBbPage] = useState(1);
  const BB_ITEMS_PER_PAGE = 25;

  // ── Fetch Pending Hospitals (public.hospitals) ────────────────────────────
  const fetchPendingHospitals = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from('hospitals')
        .select(`
          *,
          users!hospitals_admin_user_id_fkey (id, name, email, phone)
        `)
        .eq('verified', false)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setPendingHospitals(data || []);
    } catch (err) {
      console.error('Error fetching pending hospitals:', err);
    }
  }, []);

  // ── Fetch Approved Hospitals (public.hospitals) ───────────────────────────
  const fetchApprovedHospitals = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from('hospitals')
        .select(`
          *,
          users!hospitals_admin_user_id_fkey (id, name, email, phone)
        `)
        .eq('verified', true)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setApprovedHospitals(data || []);
    } catch (err) {
      console.error('Error fetching approved hospitals:', err);
    }
  }, []);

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
      const hospitalAdminCount = userList.filter((u) => u.role?.toLowerCase() === 'hospital_admin').length;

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
        hospitalAdmins: hospitalAdminCount,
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

  const fetchAllData = useCallback(async () => {
    try {
      await Promise.all([
        fetchPendingHospitals(),
        fetchApprovedHospitals(),
        fetchBloodBanks(),
        fetchPlatformStats(),
      ]);
    } catch (error) {
      console.error('Error fetching dashboard data:', error);
    } finally {
      setLoading(false);
    }
  }, [fetchPendingHospitals, fetchApprovedHospitals, fetchBloodBanks, fetchPlatformStats]);

  useEffect(() => {
    fetchAllData();
  }, [fetchAllData]);

  // ── Hospital Approve Action ───────────────────────────────────────────────
  const handleApproveHospital = async (hospitalId) => {
    if (!window.confirm('Are you sure you want to approve this medical facility? This will grant the Hospital Administrator active access to manage clinical requests.')) {
      return;
    }

    setActionLoading(hospitalId);
    try {
      const { error } = await supabase
        .from('hospitals')
        .update({
          verified: true,
        })
        .eq('id', hospitalId);

      if (error) throw error;

      await Promise.all([
        fetchPendingHospitals(),
        fetchApprovedHospitals(),
        fetchPlatformStats(),
      ]);
    } catch (error) {
      console.error('Error approving hospital:', error);
      alert('Failed to approve hospital: ' + error.message);
    } finally {
      setActionLoading(null);
    }
  };

  // ── Hospital Reject Action ────────────────────────────────────────────────
  const handleRejectHospital = async (hospitalId, adminUserId) => {
    if (!window.confirm('Are you sure you want to reject this hospital application? This will remove the unverified application from the active queue.')) {
      return;
    }

    setActionLoading(hospitalId);
    try {
      const { error: hospitalError } = await supabase
        .from('hospitals')
        .delete()
        .eq('id', hospitalId);

      if (hospitalError) throw hospitalError;

      if (adminUserId) {
        const { error: userError } = await supabase
          .from('users')
          .delete()
          .eq('id', adminUserId);

        if (userError) {
          console.warn('Note on user cleanup:', userError.message);
        }
      }

      await Promise.all([
        fetchPendingHospitals(),
        fetchApprovedHospitals(),
        fetchPlatformStats(),
      ]);
    } catch (error) {
      console.error('Error rejecting hospital application:', error);
      alert('Failed to reject hospital: ' + error.message);
    } finally {
      setActionLoading(null);
    }
  };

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

  // Filtered hospitals
  const filteredPendingHospitals = useMemo(() => {
    if (!hospitalSearch.trim()) return pendingHospitals;
    const q = hospitalSearch.toLowerCase().trim();
    return pendingHospitals.filter((h) => {
      return (
        h.name?.toLowerCase().includes(q) ||
        h.city?.toLowerCase().includes(q) ||
        h.license_number?.toLowerCase().includes(q) ||
        h.users?.name?.toLowerCase().includes(q) ||
        h.users?.email?.toLowerCase().includes(q)
      );
    });
  }, [pendingHospitals, hospitalSearch]);

  const filteredApprovedHospitals = useMemo(() => {
    if (!hospitalSearch.trim()) return approvedHospitals;
    const q = hospitalSearch.toLowerCase().trim();
    return approvedHospitals.filter((h) => {
      return (
        h.name?.toLowerCase().includes(q) ||
        h.city?.toLowerCase().includes(q) ||
        h.license_number?.toLowerCase().includes(q) ||
        h.users?.name?.toLowerCase().includes(q) ||
        h.users?.email?.toLowerCase().includes(q)
      );
    });
  }, [approvedHospitals, hospitalSearch]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
        <Navbar />
        <div className="flex flex-col items-center justify-center py-32 space-y-4">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#C8102E] dark:border-[#E21A3A]" />
          <p className="text-xs uppercase tracking-widest text-[var(--text-muted)] font-mono">Loading Super Admin Workspace…</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col justify-between transition-colors duration-200">
      <div>
        <Navbar />
        
        <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 md:py-10">
          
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
                Platform operational metrics, hospital authorizations, and national directory management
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
                  ? 'bg-gradient-to-r from-[#C8102E] to-[#E21A3A] text-white shadow-md shadow-[#C8102E]/25'
                  : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-subtle)] hover:bg-[var(--bg-surface-secondary)]'
              }`}
            >
              <span>📊 Platform Overview</span>
            </button>

            <button
              type="button"
              onClick={() => setMainTab('hospitals')}
              className={`px-4 sm:px-5 py-2.5 rounded-xl font-bold text-xs sm:text-sm transition-all flex items-center gap-2 cursor-pointer ${
                mainTab === 'hospitals'
                  ? 'bg-gradient-to-r from-[#C8102E] to-[#E21A3A] text-white shadow-md shadow-[#C8102E]/25'
                  : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-subtle)] hover:bg-[var(--bg-surface-secondary)]'
              }`}
            >
              <span>🏥 LifeLink Hospitals</span>
              {pendingHospitals.length > 0 && (
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#C8102E] text-white font-mono font-bold">
                  {pendingHospitals.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setMainTab('blood_banks')}
              className={`px-4 sm:px-5 py-2.5 rounded-xl font-bold text-xs sm:text-sm transition-all flex items-center gap-2 cursor-pointer ${
                mainTab === 'blood_banks'
                  ? 'bg-gradient-to-r from-[#C8102E] to-[#E21A3A] text-white shadow-md shadow-[#C8102E]/25'
                  : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-subtle)] hover:bg-[var(--bg-surface-secondary)]'
              }`}
            >
              <span>🩸 National Blood Banks</span>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-[var(--bg-surface-secondary)] text-[var(--text-secondary)] font-mono border border-[var(--border-subtle)]">
                {bloodBankStats.total > 0 ? bloodBankStats.total.toLocaleString() : '—'}
              </span>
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
                
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                  <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl p-4 shadow-sm">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">Total Users</p>
                    <p className="text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] mt-1">{stats.totalUsers.toLocaleString()}</p>
                    <p className="text-[11px] text-[var(--text-muted)] mt-1">Platform user accounts</p>
                  </div>

                  <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl p-4 shadow-sm">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#C8102E] dark:text-[#E21A3A]">Registered Donors</p>
                    <p className="text-2xl sm:text-3xl font-extrabold text-[#C8102E] dark:text-[#E21A3A] mt-1">{stats.donors.toLocaleString()}</p>
                    <p className="text-[11px] text-[var(--text-muted)] mt-1">Voluntary blood donors</p>
                  </div>

                  <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl p-4 shadow-sm">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">Blood Requesters</p>
                    <p className="text-2xl sm:text-3xl font-extrabold text-blue-600 dark:text-blue-400 mt-1">{stats.requesters.toLocaleString()}</p>
                    <p className="text-[11px] text-[var(--text-muted)] mt-1">Active recipient accounts</p>
                  </div>

                  <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl p-4 shadow-sm">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">Hospital Admins</p>
                    <p className="text-2xl sm:text-3xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1">{stats.hospitalAdmins.toLocaleString()}</p>
                    <p className="text-[11px] text-[var(--text-muted)] mt-1">Authorized hospital staff</p>
                  </div>
                </div>
              </div>

              {/* SECTION B: HEALTHCARE NETWORK (Two Larger Primary Action Cards) */}
              <div>
                <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-3">
                  Healthcare Network
                </h2>
                
                <div className="grid md:grid-cols-2 gap-6">
                  {/* Left Card: LifeLink Hospitals */}
                  <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-3xl p-6 sm:p-7 flex flex-col justify-between hover:border-[var(--border-medium)] transition-all shadow-sm">
                    <div>
                      <div className="flex items-center justify-between mb-4">
                        <div className="flex items-center gap-2.5">
                          <span className="text-2xl">🏥</span>
                          <h3 className="text-lg font-bold text-[var(--text-primary)]">
                            LifeLink Hospitals
                          </h3>
                        </div>
                        {pendingHospitals.length > 0 ? (
                          <Badge variant="warning" size="xs">
                            {pendingHospitals.length} Action Required
                          </Badge>
                        ) : (
                          <Badge variant="success" size="xs">
                            All Verified
                          </Badge>
                        )}
                      </div>

                      <p className="text-xs text-[var(--text-secondary)] mb-6 leading-relaxed">
                        Registered clinical facilities that verify incoming blood requests and coordinate bedside donations.
                      </p>

                      <div className="grid grid-cols-2 gap-3 mb-6">
                        <div className="bg-[var(--bg-surface-secondary)] border border-[var(--border-subtle)] p-3.5 rounded-2xl">
                          <p className="text-[11px] text-[var(--text-muted)] font-bold uppercase tracking-wider">Pending Review</p>
                          <p className="text-2xl font-extrabold text-amber-600 dark:text-amber-400 mt-0.5">
                            {pendingHospitals.length}
                          </p>
                        </div>
                        <div className="bg-[var(--bg-surface-secondary)] border border-[var(--border-subtle)] p-3.5 rounded-2xl">
                          <p className="text-[11px] text-[var(--text-muted)] font-bold uppercase tracking-wider">Verified Partners</p>
                          <p className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-0.5">
                            {approvedHospitals.length}
                          </p>
                        </div>
                      </div>
                    </div>

                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => {
                        setHospitalSubTab('pending');
                        setMainTab('hospitals');
                      }}
                      className="w-full py-2.5 text-xs font-bold shadow-md"
                    >
                      Manage Hospital Network →
                    </Button>
                  </div>

                  {/* Right Card: National Blood Bank Directory */}
                  <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-3xl p-6 sm:p-7 flex flex-col justify-between hover:border-[var(--border-medium)] transition-all shadow-sm">
                    <div>
                      <div className="flex items-center justify-between mb-4">
                        <div className="flex items-center gap-2.5">
                          <span className="text-2xl">🩸</span>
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
              </div>

              {/* SECTION C: OPERATIONAL SUMMARY */}
              <div>
                <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-3">
                  Operational Summary
                </h2>

                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                  <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl p-4 shadow-sm">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">Open Requests</p>
                    <p className="text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] mt-1">{stats.openRequests.toLocaleString()}</p>
                    <p className="text-[11px] text-[var(--text-muted)] mt-1">Awaiting donor matches</p>
                  </div>

                  <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl p-4 shadow-sm">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">Matched Requests</p>
                    <p className="text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] mt-1">{stats.matchedRequests.toLocaleString()}</p>
                    <p className="text-[11px] text-[var(--text-muted)] mt-1">Donors identified & notified</p>
                  </div>

                  <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl p-4 shadow-sm">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">Fulfilled Requests</p>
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
          {/* WORKSPACE 2: LIFELINK HOSPITALS                                     */}
          {/* ═══════════════════════════════════════════════════════════════════ */}
          {mainTab === 'hospitals' && (
            <div className="space-y-6 animate-in fade-in duration-200">
              
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[var(--bg-surface)] p-4 rounded-2xl border border-[var(--border-subtle)]">
                {/* Sub tabs: Pending vs Approved */}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setHospitalSubTab('pending')}
                    className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer flex items-center gap-2 ${
                      hospitalSubTab === 'pending'
                        ? 'bg-[#C8102E] text-white shadow-md'
                        : 'bg-[var(--bg-surface-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <span>Pending Verification</span>
                    <span className="text-xs px-2 py-0.5 rounded-full bg-black/20 text-white font-mono">
                      {pendingHospitals.length}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setHospitalSubTab('approved')}
                    className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer flex items-center gap-2 ${
                      hospitalSubTab === 'approved'
                        ? 'bg-emerald-600 text-white shadow-md'
                        : 'bg-[var(--bg-surface-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <span>Verified Partners</span>
                    <span className="text-xs px-2 py-0.5 rounded-full bg-black/20 text-white font-mono">
                      {approvedHospitals.length}
                    </span>
                  </button>
                </div>

                {/* Search in hospitals */}
                <div className="w-full sm:w-72">
                  <input
                    type="text"
                    value={hospitalSearch}
                    onChange={(e) => setHospitalSearch(e.target.value)}
                    placeholder="Search by name, city, license…"
                    className="w-full px-3.5 py-2 bg-[var(--bg-surface-secondary)] border border-[var(--border-subtle)] rounded-xl text-xs sm:text-sm text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:ring-2 focus:ring-[#C8102E]/20 focus:border-[#C8102E] outline-none"
                  />
                </div>
              </div>

              {/* Sub tab 1: Pending Hospitals Queue */}
              {hospitalSubTab === 'pending' && (
                <div>
                  {filteredPendingHospitals.length === 0 ? (
                    <div className="text-center py-16 bg-[var(--bg-surface)] rounded-3xl border border-[var(--border-subtle)] shadow-sm">
                      <div className="text-4xl mb-3">✓</div>
                      <h3 className="text-base font-bold text-[var(--text-primary)]">All Clear</h3>
                      <p className="text-xs text-[var(--text-muted)] mt-1">
                        No hospital applications currently pending verification.
                      </p>
                    </div>
                  ) : (
                    <div className="grid gap-4">
                      {filteredPendingHospitals.map((h) => {
                        const isActing = actionLoading === h.id;

                        return (
                          <div
                            key={h.id}
                            className="bg-[var(--bg-surface)] border border-amber-500/20 hover:border-amber-500/40 rounded-3xl p-5 sm:p-6 shadow-sm transition-all"
                          >
                            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                              <div className="space-y-2">
                                <div className="flex flex-wrap items-center gap-2.5">
                                  <h4 className="text-base sm:text-lg font-bold text-[var(--text-primary)]">{h.name}</h4>
                                  <Badge variant="warning" size="xs">
                                    ⏳ Pending Verification
                                  </Badge>
                                </div>

                                <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-x-6 gap-y-1 text-xs text-[var(--text-secondary)]">
                                  <p>City: <strong className="text-[var(--text-primary)]">{h.city}</strong></p>
                                  <p>License: <strong className="text-[var(--text-primary)] font-mono">{h.license_number}</strong></p>
                                  <p>Reception: <strong className="text-[var(--text-primary)]">{h.phone || '—'}</strong></p>
                                  <p className="sm:col-span-2">Address: <span className="text-[var(--text-secondary)]">{h.address}</span></p>
                                  <p>Admin: <strong className="text-[var(--text-primary)]">{h.users?.name || '—'}</strong> ({h.users?.email || '—'})</p>
                                </div>
                              </div>

                              <div className="flex items-center gap-2.5 pt-3 lg:pt-0 border-t lg:border-t-0 border-[var(--border-subtle)]">
                                <Button
                                  variant="success"
                                  size="sm"
                                  className="text-xs py-2 px-4 font-bold"
                                  disabled={isActing}
                                  onClick={() => handleApproveHospital(h.id)}
                                >
                                  {isActing ? 'Saving…' : '✓ Approve'}
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="text-xs py-2 px-3 text-red-600 dark:text-red-400 hover:bg-red-500/10"
                                  disabled={isActing}
                                  onClick={() => handleRejectHospital(h.id, h.admin_user_id)}
                                >
                                  {isActing ? 'Saving…' : '✕ Reject'}
                                </Button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Sub tab 2: Verified Partner Hospitals */}
              {hospitalSubTab === 'approved' && (
                <div>
                  {filteredApprovedHospitals.length === 0 ? (
                    <div className="text-center py-16 bg-[var(--bg-surface)] rounded-3xl border border-[var(--border-subtle)] shadow-sm">
                      <div className="text-4xl mb-3">🏥</div>
                      <h3 className="text-base font-bold text-[var(--text-primary)]">No verified hospitals</h3>
                      <p className="text-xs text-[var(--text-muted)] mt-1">
                        Approved hospital facilities will appear in this verified partner registry.
                      </p>
                    </div>
                  ) : (
                    <div className="grid gap-3.5">
                      {filteredApprovedHospitals.map((h) => (
                        <div
                          key={h.id}
                          className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--border-medium)] rounded-2xl p-4 sm:p-5 shadow-sm transition-all"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div>
                              <div className="flex items-center gap-2.5">
                                <h4 className="text-sm sm:text-base font-bold text-[var(--text-primary)]">{h.name}</h4>
                                <Badge variant="success" size="xs">
                                  ✓ Verified Partner
                                </Badge>
                              </div>
                              <p className="text-xs text-[var(--text-secondary)] mt-1">
                                {h.address ? `${h.address}, ` : ''}{h.city} • License: <span className="font-mono font-bold text-[var(--text-primary)]">{h.license_number}</span>
                              </p>
                            </div>

                            <div className="text-xs text-[var(--text-muted)] sm:text-right font-mono">
                              <p>Admin: {h.users?.name || 'Authorized Staff'}</p>
                              <p className="text-[11px]">{h.users?.email || ''}</p>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

            </div>
          )}

          {/* ═══════════════════════════════════════════════════════════════════ */}
          {/* WORKSPACE 3: NATIONAL BLOOD BANK DIRECTORY                          */}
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
                      className="w-full px-4 py-2.5 bg-[var(--bg-surface-secondary)] border border-[var(--border-subtle)] rounded-xl text-xs sm:text-sm text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:ring-2 focus:ring-[#C8102E]/20 focus:border-[#C8102E] outline-none"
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
                      className="text-xs font-bold text-[#C8102E] dark:text-[#E21A3A] hover:underline ml-auto cursor-pointer"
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
                    <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-[#C8102E] dark:border-[#E21A3A]" />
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
                                <a href={`tel:${b.phone}`} className="hover:underline hover:text-[#C8102E]">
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

        </main>
      </div>

      <footer className="py-4 text-center text-xs text-[var(--text-muted)] border-t border-[var(--border-subtle)]">
        © {new Date().getFullYear()} LifeLink. National Emergency Blood Donation Network.
      </footer>
    </div>
  );
};
