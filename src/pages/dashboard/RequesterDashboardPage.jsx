import { useState, useEffect, useCallback, useMemo } from 'react';
import { useAuth } from '../../context/AuthContext';
import { Navbar } from '../../components/common/Navbar';
import { Card } from '../../components/common/Card';
import { Button } from '../../components/common/Button';
import { Badge } from '../../components/common/Badge';
import { ProfileEditModal } from '../../components/common/ProfileEditModal';
import { getReliabilityBadge } from '../../utils/reliability';
import { supabase } from '../../lib/supabaseClient';
import { BLOOD_GROUPS } from '../../utils/bloodGroups';

const STATUS_BADGE = {
  open:      { text: 'Open',      variant: 'info' },
  matched:   { text: 'Matched',   variant: 'warning' },
  fulfilled: { text: 'Fulfilled', variant: 'success' },
  cancelled: { text: 'Cancelled', variant: 'danger' },
};

const URGENCY_OPTIONS = ['normal', 'high', 'critical'];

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

// Category style helper
const getCategoryBadgeClass = (cat) => {
  if (cat === 'Government')
    return 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20';
  if (cat === 'Charity')
    return 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20';
  return 'bg-[#C8102E]/10 text-[#C8102E] dark:text-[#E21A3A] border-[#C8102E]/20';
};

// ── Empty form state ──────────────────────────────────────────────────────────
const EMPTY_FORM = {
  blood_group: '',
  units: 1,
  urgency: '',
  hospital_id: '',
  note: '',
};

export const RequesterDashboardPage = () => {
  const { userProfile, user, refreshProfile } = useAuth();

  // Request creation workflow states (Phase 2.5B)
  const [showForm, setShowForm] = useState(false);
  const [requestStage, setRequestStage] = useState(1); // 1 = Check Blood Banks, 2 = LifeLink Donor Request
  const [directoryExpanded, setDirectoryExpanded] = useState(true);

  // Stage 1 search filters
  const [selectedBloodGroup, setSelectedBloodGroup] = useState('');
  const [searchCity, setSearchCity] = useState('');

  // National Blood Banks dataset state
  const [bloodBanks, setBloodBanks] = useState([]);
  const [bbLoading, setBbLoading] = useState(false);
  const [bbLoaded, setBbLoaded] = useState(false);

  // Stage 2 form state
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);

  // Data states
  const [hospitals, setHospitals] = useState([]);
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);

  // outcome action in progress: { requestId, donorId, outcome }
  const [outcomeLoading, setOutcomeLoading] = useState(null);

  // Initialize city from user profile when available
  useEffect(() => {
    if (userProfile?.city && !searchCity) {
      setSearchCity(userProfile.city);
    }
  }, [userProfile, searchCity]);

  // ── Fetch National Blood Banks Dataset ────────────────────────────────────
  const loadBloodBanksDataset = useCallback(async () => {
    if (bbLoaded || bbLoading) return;
    setBbLoading(true);
    try {
      const res = await fetch('/data/blood_banks.json');
      if (res.ok) {
        const json = await res.json();
        const rawList = json.bloodBanks || json || [];
        setBloodBanks(rawList);
        setBbLoaded(true);
      }
    } catch (err) {
      console.error('Error loading blood banks dataset:', err);
    } finally {
      setBbLoading(false);
    }
  }, [bbLoaded, bbLoading]);

  // Load blood banks dataset when requester initiates a request
  useEffect(() => {
    if (showForm && !bbLoaded) {
      loadBloodBanksDataset();
    }
  }, [showForm, bbLoaded, loadBloodBanksDataset]);

  // ── Fetch verified hospitals once ──────────────────────────────────────────
  useEffect(() => {
    supabase
      .from('hospitals')
      .select('id, name, city')
      .eq('verified', true)
      .order('name')
      .then(({ data, error }) => {
        if (!error) setHospitals(data || []);
      });
  }, []);

  // ── Fetch requests (+ accepted match + donor info) ─────────────────────────
  const fetchRequests = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('requests')
        .select(`
          id, blood_group, units_required, urgency_level, status, note, created_at,
          hospitals ( name, city ),
          matches (
            id,
            match_score,
            response_status,
            donor_id,
            users:donor_id ( name, phone )
          )
        `)
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Error fetching requester requests:', error);
        throw error;
      }
      setRequests(data || []);
    } catch (error) {
      console.error('Error fetching requester requests:', error);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (user) {
      fetchRequests();
    }
  }, [user, fetchRequests]);

  // ── Unique Cities for Autocomplete in Stage 1 ──────────────────────────────
  const uniqueCitiesList = useMemo(() => {
    if (!bloodBanks || bloodBanks.length === 0) return [];
    const set = new Set();
    bloodBanks.forEach((b) => {
      if (b.city && typeof b.city === 'string' && b.city.trim()) {
        set.add(b.city.trim());
      }
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [bloodBanks]);

  // ── Directory Results Computation (Exact City -> District -> State) ──────
  const directoryResults = useMemo(() => {
    if (!searchCity || !searchCity.trim() || bloodBanks.length === 0) {
      return {
        hasQuery: false,
        exactCount: 0,
        exactCity: '',
        exactMatches: [],
        fallbackDistrict: '',
        districtMatches: [],
        fallbackState: '',
        stateMatches: [],
      };
    }

    const qCity = searchCity.toLowerCase().trim();

    // 1. Exact city matches
    const exact = bloodBanks.filter((b) => b.city && b.city.toLowerCase().trim() === qCity);

    if (exact.length > 0) {
      return {
        hasQuery: true,
        exactCount: exact.length,
        exactCity: exact[0].city || searchCity,
        exactMatches: exact,
        fallbackDistrict: '',
        districtMatches: [],
        fallbackState: '',
        stateMatches: [],
      };
    }

    // 2. Fallback: match by district
    const districtMatch = bloodBanks.filter(
      (b) => b.district && b.district.toLowerCase().trim() === qCity
    );

    if (districtMatch.length > 0) {
      return {
        hasQuery: true,
        exactCount: 0,
        exactCity: searchCity,
        exactMatches: [],
        fallbackDistrict: districtMatch[0].district || searchCity,
        districtMatches: districtMatch,
        fallbackState: '',
        stateMatches: [],
      };
    }

    // 3. Fallback: match by state
    const stateMatch = bloodBanks.filter(
      (b) => b.state && b.state.toLowerCase().trim() === qCity
    );

    if (stateMatch.length > 0) {
      return {
        hasQuery: true,
        exactCount: 0,
        exactCity: searchCity,
        exactMatches: [],
        fallbackDistrict: '',
        districtMatches: [],
        fallbackState: stateMatch[0].state || searchCity,
        stateMatches: stateMatch,
      };
    }

    return {
      hasQuery: true,
      exactCount: 0,
      exactCity: searchCity,
      exactMatches: [],
      fallbackDistrict: '',
      districtMatches: [],
      fallbackState: '',
      stateMatches: [],
    };
  }, [bloodBanks, searchCity]);

  // ── Transition to Stage 2 (Donor Escalation) ──────────────────────────────
  const handleEscalateToDonorRequest = () => {
    if (selectedBloodGroup) {
      setForm((prev) => ({ ...prev, blood_group: selectedBloodGroup }));
    }
    setRequestStage(2);
    setDirectoryExpanded(false);
    window.scrollTo({ top: 380, behavior: 'smooth' });
  };

  // ── Submit Stage 2 Blood Request Form ─────────────────────────────────────
  const handleSubmitRequest = async (e) => {
    e.preventDefault();
    setFormError('');

    if (!form.blood_group) {
      setFormError('Please select a required blood group.');
      return;
    }
    if (!form.units || parseInt(form.units, 10) < 1) {
      setFormError('Units must be at least 1.');
      return;
    }
    if (!form.urgency) {
      setFormError('Please select an urgency level.');
      return;
    }
    if (!form.hospital_id) {
      setFormError('Please select a destination hospital.');
      return;
    }

    setSubmitting(true);
    try {
      const { data: requestId, error } = await supabase.rpc('create_blood_request', {
        p_blood_group: form.blood_group,
        p_units: parseInt(form.units, 10),
        p_urgency: form.urgency,
        p_hospital_id: form.hospital_id,
        p_note: form.note ? form.note.trim() : null,
      });

      if (error) throw error;

      setForm(EMPTY_FORM);
      setShowForm(false);
      setRequestStage(1);
      await fetchRequests();
    } catch (err) {
      console.error('Error creating blood request:', err);
      setFormError(err.message || 'Failed to create blood request. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  // ── Record Donation Outcome ────────────────────────────────────────────────
  const handleOutcome = async (requestId, donorId, outcome) => {
    setOutcomeLoading({ requestId, donorId, outcome });
    try {
      const { error } = await supabase.rpc('mark_donation_outcome', {
        p_request_id: requestId,
        p_donor_id: donorId,
        p_outcome: outcome,
      });

      if (error) throw error;
      await fetchRequests();
    } catch (err) {
      console.error('Error recording donation outcome:', err);
      alert('Failed to record outcome: ' + err.message);
    } finally {
      setOutcomeLoading(null);
    }
  };

  // ── Stats from user's requests ───────────────────────────────────────────
  const activeRequests = requests.filter((r) => r.status === 'open' || r.status === 'matched');
  const completedRequests = requests.filter((r) => r.status === 'fulfilled');

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col justify-between transition-colors duration-200">
      <div>
        <Navbar />

        <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
          
          {/* Header */}
          <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="flex items-center space-x-2">
                <span className="w-2.5 h-2.5 rounded-full bg-blue-500" />
                <span className="text-xs uppercase tracking-wider font-bold text-[var(--text-muted)]">
                  Requester Portal
                </span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] tracking-tight mt-1">
                Requester Dashboard
              </h1>
              <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-1">
                Check regional blood banks and request urgent donor assistance
              </p>
            </div>

            <div className="flex items-center gap-3">
              <Button
                variant="secondary"
                size="sm"
                className="text-xs py-2 px-3.5 shadow-sm"
                onClick={() => setShowEditModal(true)}
              >
                ✎ Profile
              </Button>
              <Button
                variant="primary"
                size="sm"
                className="text-xs py-2 px-4 shadow-md font-bold"
                onClick={() => {
                  setShowForm(!showForm);
                  if (!showForm) {
                    setRequestStage(1);
                    setDirectoryExpanded(true);
                  }
                }}
              >
                {showForm ? '✕ Close Request Flow' : '+ Create Blood Request'}
              </Button>
            </div>
          </div>

          {/* Quick Metrics */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
            <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl p-5 shadow-[var(--card-shadow)]">
              <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">Total Requests</p>
              <p className="text-3xl font-extrabold text-[var(--text-primary)] mt-1">{requests.length}</p>
              <p className="text-[11px] text-[var(--text-muted)] mt-1">Lifetime patient requests</p>
            </div>

            <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl p-5 shadow-[var(--card-shadow)]">
              <p className="text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">Active Requests</p>
              <p className="text-3xl font-extrabold text-[var(--text-primary)] mt-1">{activeRequests.length}</p>
              <p className="text-[11px] text-[var(--text-muted)] mt-1">Open or matched with donors</p>
            </div>

            <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl p-5 shadow-[var(--card-shadow)]">
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">Fulfilled Requests</p>
              <p className="text-3xl font-extrabold text-[var(--text-primary)] mt-1">{completedRequests.length}</p>
              <p className="text-[11px] text-[var(--text-muted)] mt-1">Completed transfusions</p>
            </div>
          </div>

          {/* ═══════════════════════════════════════════════════════════════════ */}
          {/* PHASE 2.5B: TWO-STAGE REQUEST CREATION WORKFLOW                     */}
          {/* ═══════════════════════════════════════════════════════════════════ */}
          {showForm && (
            <div className="mb-10 animate-in fade-in zoom-in-95 duration-200 space-y-6">
              
              {/* Progress Step Indicator */}
              <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl p-4 shadow-[var(--card-shadow)]">
                <div className="flex items-center justify-between max-w-xl mx-auto">
                  {/* Step 1 Indicator */}
                  <button
                    type="button"
                    onClick={() => setRequestStage(1)}
                    className={`flex items-center gap-2 text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                      requestStage === 1
                        ? 'text-[#C8102E] dark:text-[#E21A3A]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <span className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-mono font-bold ${
                      requestStage === 1
                        ? 'bg-[#C8102E] text-white shadow-md'
                        : 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30'
                    }`}>
                      {requestStage === 2 ? '✓' : '1'}
                    </span>
                    <span>① Check Blood Banks</span>
                  </button>

                  <div className={`flex-1 h-0.5 mx-3 sm:mx-6 transition-colors ${
                    requestStage === 2 ? 'bg-[#C8102E] dark:bg-[#E21A3A]' : 'bg-[var(--border-subtle)]'
                  }`} />

                  {/* Step 2 Indicator */}
                  <button
                    type="button"
                    onClick={() => {
                      if (selectedBloodGroup) {
                        setForm((prev) => ({ ...prev, blood_group: selectedBloodGroup }));
                      }
                      setRequestStage(2);
                    }}
                    className={`flex items-center gap-2 text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                      requestStage === 2
                        ? 'text-[#C8102E] dark:text-[#E21A3A]'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
                    }`}
                  >
                    <span className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-mono font-bold ${
                      requestStage === 2
                        ? 'bg-[#C8102E] text-white shadow-md'
                        : 'bg-[var(--bg-surface-secondary)] text-[var(--text-muted)] border border-[var(--border-subtle)]'
                    }`}>
                      2
                    </span>
                    <span>② Request Donor Assistance</span>
                  </button>
                </div>
              </div>

              {/* ── STAGE 1: Check Nearby Blood Banks First ─────────────────── */}
              {requestStage === 1 && (
                <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-3xl p-6 sm:p-8 shadow-[var(--modal-shadow)] space-y-6 text-[var(--text-primary)]">
                  
                  {/* Stage 1 Header with Secondary Skip Action */}
                  <div>
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-1.5">
                      <div className="flex items-center gap-2.5">
                        <span className="text-2xl">🩸</span>
                        <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[var(--text-primary)]">
                          Check Nearby Blood Banks First
                        </h2>
                      </div>
                      <button
                        type="button"
                        onClick={handleEscalateToDonorRequest}
                        className="text-xs text-[var(--text-muted)] hover:text-[#C8102E] dark:hover:text-[#E21A3A] transition-colors flex items-center gap-1 self-start sm:self-auto cursor-pointer font-medium"
                      >
                        Need donor assistance immediately? Skip to donor request →
                      </button>
                    </div>
                    <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
                      Before sending a donor request, check nearby blood banks that may be able to help.
                    </p>
                  </div>

                  {/* Inputs: Blood Group & City */}
                  <div className="grid sm:grid-cols-2 gap-4 bg-[var(--bg-surface-secondary)] p-4 sm:p-5 rounded-2xl border border-[var(--border-subtle)]">
                    {/* Blood Group */}
                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5">
                        1. Required Blood Group <span className="text-[#C8102E] dark:text-[#E21A3A]">*</span>
                      </label>
                      <select
                        value={selectedBloodGroup}
                        onChange={(e) => setSelectedBloodGroup(e.target.value)}
                        className="w-full px-4 py-2.5 bg-[var(--bg-surface)] border border-[var(--border-medium)] rounded-xl text-[var(--text-primary)] focus:ring-2 focus:ring-[#C8102E]/20 focus:border-[#C8102E] outline-none text-sm transition-all cursor-pointer font-medium"
                      >
                        <option value="" className="text-[var(--text-muted)]">Select blood group</option>
                        {BLOOD_GROUPS.map((bg) => (
                          <option key={bg} value={bg} className="text-[var(--text-primary)] bg-[var(--bg-surface)]">
                            {bg}
                          </option>
                        ))}
                      </select>
                      <p className="text-[11px] text-[var(--text-muted)] mt-1.5 leading-tight">
                        Your selected blood group will be carried forward if you request donor assistance. Blood bank listings do not indicate live stock for this blood group.
                      </p>
                    </div>

                    {/* City / Location */}
                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5">
                        2. Patient / Hospital City <span className="text-[#C8102E] dark:text-[#E21A3A]">*</span>
                      </label>
                      <div className="relative">
                        <input
                          type="text"
                          list="directory-cities-list"
                          value={searchCity}
                          onChange={(e) => setSearchCity(e.target.value)}
                          placeholder="e.g. Pune, Mumbai, Delhi, Bengaluru…"
                          className="w-full px-4 py-2.5 bg-[var(--bg-surface)] border border-[var(--border-medium)] rounded-xl text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:ring-2 focus:ring-[#C8102E]/20 focus:border-[#C8102E] outline-none text-sm transition-all font-medium"
                        />
                        <datalist id="directory-cities-list">
                          {uniqueCitiesList.map((c) => (
                            <option key={c} value={c} />
                          ))}
                        </datalist>
                      </div>
                      <p className="text-[11px] text-[var(--text-muted)] mt-1.5 leading-tight">
                        Matches facility directory listings.
                      </p>
                    </div>
                  </div>

                  {/* Required Informational Disclaimer */}
                  <div className="bg-blue-500/10 border-l-4 border-l-blue-500 rounded-xl p-4 text-xs text-[var(--text-secondary)] shadow-sm flex items-start gap-3">
                    <span className="text-lg">ℹ️</span>
                    <div>
                      <strong className="text-[var(--text-primary)] block font-bold mb-0.5">Directory information only</strong>
                      This directory does not show live blood stock or availability. Please contact the facility directly to confirm whether they can provide the required blood before relying on it.
                    </div>
                  </div>

                  {/* Blood Bank Directory Results Section */}
                  {bbLoading ? (
                    <div className="flex flex-col items-center justify-center py-12 space-y-3">
                      <div className="animate-spin rounded-full h-9 w-9 border-b-2 border-[#C8102E] dark:border-[#E21A3A]" />
                      <p className="text-xs text-[var(--text-muted)] font-mono">Searching National Blood Bank Directory…</p>
                    </div>
                  ) : !directoryResults.hasQuery ? (
                    <div className="text-center py-10 bg-[var(--bg-surface-secondary)] rounded-2xl border border-[var(--border-subtle)]">
                      <div className="text-3xl mb-2">🔍</div>
                      <p className="text-sm font-bold text-[var(--text-primary)]">Enter your city to view nearby blood banks</p>
                      <p className="text-xs text-[var(--text-muted)] mt-1">
                        Type your city name above to inspect facilities and contact details.
                      </p>
                    </div>
                  ) : directoryResults.exactMatches.length > 0 ? (
                    <div className="space-y-4">
                      <div className="flex items-center justify-between pb-2 border-b border-[var(--border-subtle)]">
                        <h3 className="text-sm font-bold uppercase tracking-wider text-[var(--text-primary)]">
                          Blood Banks in {directoryResults.exactCity} ({directoryResults.exactMatches.length})
                        </h3>
                      </div>

                      <div className="grid gap-3.5">
                        {directoryResults.exactMatches.map((b, idx) => {
                          const hasComp = b.hasComponent ?? b.component_enabled ?? false;
                          const is24x7 = is24x7Facility(b);
                          const contactNumber = b.contactNo || b.mobile || b.phone || b.helpline;

                          return (
                            <div
                              key={b.id || idx}
                              className="bg-[var(--bg-surface-secondary)] border border-[var(--border-subtle)] hover:border-[var(--border-medium)] rounded-2xl p-4 sm:p-5 transition-all shadow-sm flex flex-col justify-between"
                            >
                              <div>
                                <div className="flex flex-wrap items-start justify-between gap-2 mb-2">
                                  <div>
                                    <h4 className="text-sm sm:text-base font-bold text-[var(--text-primary)]">
                                      {b.name}
                                    </h4>
                                    <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                                      {b.address ? `${b.address}, ` : ''}{b.city}{b.district ? ` (${b.district} Dist.)` : ''}{b.state ? `, ${b.state}` : ''}
                                    </p>
                                  </div>

                                  <div className="flex flex-wrap items-center gap-1.5">
                                    {b.category && (
                                      <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md border ${getCategoryBadgeClass(b.category)}`}>
                                        {b.category}
                                      </span>
                                    )}
                                    {hasComp && (
                                      <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20">
                                        ⚡ Component Capable
                                      </span>
                                    )}
                                    {is24x7 && (
                                      <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                                        24x7 Available
                                      </span>
                                    )}
                                  </div>
                                </div>

                                {b.serviceTime && (
                                  <p className="text-[11px] text-[var(--text-muted)] mt-1">
                                    ⏱ Service Timing: <span className="font-semibold text-[var(--text-secondary)]">{b.serviceTime}</span>
                                  </p>
                                )}
                              </div>

                              <div className="mt-4 pt-3.5 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2">
                                <div className="text-xs text-[var(--text-secondary)]">
                                  {contactNumber ? (
                                    <span>Contact: <strong className="text-[var(--text-primary)] font-mono">{contactNumber}</strong></span>
                                  ) : (
                                    <span className="text-[var(--text-muted)]">No phone listed</span>
                                  )}
                                </div>

                                {contactNumber && (
                                  <a
                                    href={`tel:${contactNumber}`}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-tertiary)] border border-[var(--border-medium)] text-xs font-bold text-[var(--text-primary)] transition-all"
                                  >
                                    <span>📞</span>
                                    <span>Call Facility</span>
                                  </a>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ) : directoryResults.districtMatches.length > 0 ? (
                    <div className="space-y-4">
                      <div className="pb-2 border-b border-[var(--border-subtle)]">
                        <p className="text-xs text-[var(--text-muted)] mb-1">
                          No blood banks directly listed in <strong className="text-[var(--text-primary)]">{directoryResults.exactCity}</strong>.
                        </p>
                        <h3 className="text-sm font-bold uppercase tracking-wider text-[var(--text-primary)]">
                          Other Facilities in {directoryResults.fallbackDistrict} District ({directoryResults.districtMatches.length})
                        </h3>
                      </div>

                      <div className="grid gap-3.5">
                        {directoryResults.districtMatches.slice(0, 10).map((b, idx) => {
                          const hasComp = b.hasComponent ?? b.component_enabled ?? false;
                          const contactNumber = b.contactNo || b.mobile || b.phone || b.helpline;

                          return (
                            <div
                              key={b.id || idx}
                              className="bg-[var(--bg-surface-secondary)] border border-[var(--border-subtle)] rounded-2xl p-4 sm:p-5 flex flex-col justify-between"
                            >
                              <div>
                                <h4 className="text-sm font-bold text-[var(--text-primary)]">{b.name}</h4>
                                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                                  {b.city}, {b.district} District
                                </p>
                              </div>

                              <div className="mt-4 pt-3.5 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2">
                                <span className="text-xs text-[var(--text-secondary)] font-mono">{contactNumber || '—'}</span>
                                {contactNumber && (
                                  <a
                                    href={`tel:${contactNumber}`}
                                    className="px-3 py-1.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-medium)] text-xs font-bold text-[var(--text-primary)]"
                                  >
                                    📞 Call
                                  </a>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <div className="text-center py-10 bg-[var(--bg-surface-secondary)] rounded-2xl border border-[var(--border-subtle)]">
                      <div className="text-3xl mb-2">📍</div>
                      <p className="text-sm font-bold text-[var(--text-primary)]">
                        No facilities found in "{directoryResults.exactCity}"
                      </p>
                      <p className="text-xs text-[var(--text-muted)] mt-1 max-w-md mx-auto">
                        We could not find registered blood banks under this city or district name. You can directly proceed to create a LifeLink donor request.
                      </p>
                    </div>
                  )}

                  {/* ── Escalation Action Area (Refined Copy) ──────────────── */}
                  <div className="pt-6 border-t border-[var(--border-subtle)] bg-[var(--bg-surface-secondary)] p-5 sm:p-6 rounded-2xl text-center space-y-3">
                    <h3 className="text-base font-extrabold text-[var(--text-primary)]">
                      Still need blood?
                    </h3>
                    <p className="text-xs text-[var(--text-secondary)] max-w-lg mx-auto">
                      Contact the facilities listed above to check availability. If you were unable to arrange blood through them, you can request assistance from nearby LifeLink donors.
                    </p>
                    <div>
                      <Button
                        type="button"
                        variant="primary"
                        size="md"
                        onClick={handleEscalateToDonorRequest}
                        className="py-3 px-6 text-sm font-bold shadow-lg"
                      >
                        I couldn't arrange blood through these facilities — Find a Donor
                      </Button>
                    </div>
                  </div>

                </div>
              )}

              {/* ── STAGE 2: Request Donor Assistance Form ───────────────────── */}
              {requestStage === 2 && (
                <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-3xl p-6 sm:p-8 shadow-[var(--modal-shadow)] space-y-6 text-[var(--text-primary)]">
                  
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--border-subtle)]">
                    <div>
                      <div className="flex items-center gap-2.5">
                        <span className="text-2xl">🆘</span>
                        <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[var(--text-primary)]">
                          Request Donor Assistance
                        </h2>
                      </div>
                      <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-0.5">
                        Broadcast emergency request to compatible LifeLink voluntary donors
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => setRequestStage(1)}
                      className="text-xs font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] px-3 py-1.5 rounded-lg border border-[var(--border-medium)] hover:bg-[var(--bg-surface-secondary)] transition-all cursor-pointer"
                    >
                      ← Back to Blood Bank Directory
                    </button>
                  </div>

                  {formError && (
                    <div className="bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400 px-4 py-3 rounded-xl text-xs sm:text-sm font-medium flex items-start gap-2">
                      <span>⚠</span>
                      <span>{formError}</span>
                    </div>
                  )}

                  <form onSubmit={handleSubmitRequest} className="space-y-5">
                    <div className="grid sm:grid-cols-2 gap-4">
                      
                      {/* Blood Group */}
                      <div>
                        <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5">
                          Blood Group <span className="text-[#C8102E] dark:text-[#E21A3A]">*</span>
                        </label>
                        <select
                          value={form.blood_group}
                          onChange={(e) => setForm({ ...form, blood_group: e.target.value })}
                          className="w-full px-4 py-2.5 bg-[var(--bg-surface)] border border-[var(--border-medium)] rounded-xl text-[var(--text-primary)] focus:ring-2 focus:ring-[#C8102E]/20 focus:border-[#C8102E] outline-none text-sm font-medium cursor-pointer"
                        >
                          <option value="" className="text-[var(--text-muted)]">Select blood group</option>
                          {BLOOD_GROUPS.map((bg) => (
                            <option key={bg} value={bg} className="text-[var(--text-primary)] bg-[var(--bg-surface)]">
                              {bg}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Units Required */}
                      <div>
                        <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5">
                          Units Required <span className="text-[#C8102E] dark:text-[#E21A3A]">*</span>
                        </label>
                        <input
                          type="number"
                          min="1"
                          max="20"
                          value={form.units}
                          onChange={(e) => setForm({ ...form, units: e.target.value })}
                          className="w-full px-4 py-2.5 bg-[var(--bg-surface)] border border-[var(--border-medium)] rounded-xl text-[var(--text-primary)] focus:ring-2 focus:ring-[#C8102E]/20 focus:border-[#C8102E] outline-none text-sm font-medium"
                        />
                      </div>

                      {/* Urgency Level */}
                      <div>
                        <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5">
                          Urgency Level <span className="text-[#C8102E] dark:text-[#E21A3A]">*</span>
                        </label>
                        <select
                          value={form.urgency}
                          onChange={(e) => setForm({ ...form, urgency: e.target.value })}
                          className="w-full px-4 py-2.5 bg-[var(--bg-surface)] border border-[var(--border-medium)] rounded-xl text-[var(--text-primary)] focus:ring-2 focus:ring-[#C8102E]/20 focus:border-[#C8102E] outline-none text-sm font-medium cursor-pointer capitalize"
                        >
                          <option value="" className="text-[var(--text-muted)]">Select urgency</option>
                          {URGENCY_OPTIONS.map((u) => (
                            <option key={u} value={u} className="text-[var(--text-primary)] bg-[var(--bg-surface)] capitalize">
                              {u.charAt(0).toUpperCase() + u.slice(1)}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Destination Hospital */}
                      <div>
                        <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5">
                          Destination Hospital <span className="text-[#C8102E] dark:text-[#E21A3A]">*</span>
                        </label>
                        <select
                          value={form.hospital_id}
                          onChange={(e) => setForm({ ...form, hospital_id: e.target.value })}
                          className="w-full px-4 py-2.5 bg-[var(--bg-surface)] border border-[var(--border-medium)] rounded-xl text-[var(--text-primary)] focus:ring-2 focus:ring-[#C8102E]/20 focus:border-[#C8102E] outline-none text-sm font-medium cursor-pointer"
                        >
                          <option value="" className="text-[var(--text-muted)]">Select verified hospital</option>
                          {hospitals.map((h) => (
                            <option key={h.id} value={h.id} className="text-[var(--text-primary)] bg-[var(--bg-surface)]">
                              {h.name} {h.city ? `(${h.city})` : ''}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Clinical Note */}
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5">
                          Clinical Note / Patient Details (Optional)
                        </label>
                        <textarea
                          rows="2"
                          value={form.note}
                          onChange={(e) => setForm({ ...form, note: e.target.value })}
                          placeholder="e.g. Patient admitted in ICU Bed 4 for cardiac surgery. Replacement required before 6 PM."
                          className="w-full px-4 py-2.5 bg-[var(--bg-surface)] border border-[var(--border-medium)] rounded-xl text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:ring-2 focus:ring-[#C8102E]/20 focus:border-[#C8102E] outline-none text-sm font-medium"
                        />
                      </div>
                    </div>

                    <div className="pt-4 flex flex-wrap gap-3">
                      <Button
                        type="button"
                        variant="secondary"
                        size="md"
                        className="flex-1 text-sm py-2.5"
                        onClick={() => setRequestStage(1)}
                      >
                        ← Back to Directory
                      </Button>
                      <Button
                        type="submit"
                        variant="primary"
                        size="md"
                        disabled={submitting}
                        className="flex-2 text-sm py-2.5 shadow-md font-bold"
                      >
                        {submitting ? 'Submitting Request…' : 'Submit & Find Donors'}
                      </Button>
                    </div>
                  </form>

                </div>
              )}

            </div>
          )}

          {/* ═══════════════════════════════════════════════════════════════════ */}
          {/* MY BLOOD REQUESTS LIST & MATCH RESPONSES                           */}
          {/* ═══════════════════════════════════════════════════════════════════ */}
          <div className="mt-8">
            <Card title="My Blood Requests" subtitle="Track your patient requests and accepted donor matches">
              {loading ? (
                <div className="flex justify-center py-12">
                  <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-[#C8102E] dark:border-[#E21A3A]" />
                </div>
              ) : requests.length === 0 ? (
                <div className="text-center py-12 bg-[var(--bg-surface-secondary)] rounded-2xl border border-[var(--border-subtle)]">
                  <div className="text-4xl mb-2">📋</div>
                  <p className="text-sm font-bold text-[var(--text-primary)]">No requests created yet</p>
                  <p className="text-xs text-[var(--text-muted)] mt-1 max-w-sm mx-auto">
                    Click "+ Create Blood Request" above to check regional blood banks and request urgent donor assistance.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {requests.map((req) => {
                    const statusMeta = STATUS_BADGE[req.status] || STATUS_BADGE.open;
                    const acceptedMatches = (req.matches || []).filter((m) => m.response_status === 'accepted');

                    return (
                      <div
                        key={req.id}
                        className="bg-[var(--bg-surface-secondary)] border border-[var(--border-subtle)] rounded-2xl p-5 hover:border-[var(--border-medium)] transition-all shadow-sm space-y-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex flex-wrap items-center gap-2.5">
                            <Badge bloodGroup={req.blood_group} size="md">
                              {req.blood_group}
                            </Badge>
                            <span className="font-bold text-sm text-[var(--text-primary)]">
                              {req.units_required} unit{req.units_required !== 1 ? 's' : ''}
                            </span>
                            <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full capitalize ${
                              req.urgency_level === 'critical'
                                ? 'bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/20'
                                : req.urgency_level === 'high'
                                ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20'
                                : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border border-[var(--border-subtle)]'
                            }`}>
                              {req.urgency_level}
                            </span>
                          </div>

                          <Badge variant={statusMeta.variant} size="sm">
                            {statusMeta.text}
                          </Badge>
                        </div>

                        <div className="text-xs text-[var(--text-secondary)] flex flex-wrap gap-4">
                          <span>Hospital: <strong className="text-[var(--text-primary)]">{req.hospitals?.name || 'Facility'}</strong> ({req.hospitals?.city || '—'})</span>
                          <span className="font-mono">Created: {new Date(req.created_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</span>
                        </div>

                        {req.note && (
                          <p className="text-xs text-[var(--text-secondary)] italic bg-[var(--bg-surface)] p-3 rounded-xl border border-[var(--border-subtle)]">
                            "{req.note}"
                          </p>
                        )}

                        {/* Accepted Donors Section */}
                        {acceptedMatches.length > 0 && (
                          <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2.5">
                            <p className="text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                              ✓ Accepted Donors ({acceptedMatches.length})
                            </p>
                            
                            <div className="grid gap-2">
                              {acceptedMatches.map((m) => (
                                <div
                                  key={m.id}
                                  className="bg-[var(--bg-surface)] border border-emerald-500/20 p-3.5 rounded-xl flex flex-wrap items-center justify-between gap-3"
                                >
                                  <div>
                                    <p className="text-sm font-bold text-[var(--text-primary)]">
                                      {m.users?.name || 'Voluntary Donor'}
                                    </p>
                                    <p className="text-xs text-[var(--text-muted)] font-mono mt-0.5">
                                      Phone: <span className="font-bold text-[var(--text-primary)]">{m.users?.phone || 'Contact via Hospital'}</span>
                                    </p>
                                  </div>

                                  {req.status !== 'fulfilled' && (
                                    <div className="flex items-center gap-2">
                                      <Button
                                        variant="success"
                                        size="sm"
                                        className="text-xs py-1.5 px-3 font-bold"
                                        disabled={!!outcomeLoading}
                                        onClick={() => handleOutcome(req.id, m.donor_id, 'fulfilled')}
                                      >
                                        ✓ Mark Donated
                                      </Button>
                                      <Button
                                        variant="ghost"
                                        size="sm"
                                        className="text-xs py-1.5 px-3 text-red-500 hover:text-red-600"
                                        disabled={!!outcomeLoading}
                                        onClick={() => handleOutcome(req.id, m.donor_id, 'no_show')}
                                      >
                                        No Show
                                      </Button>
                                    </div>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>
          </div>

        </main>
      </div>

      {/* Profile Edit Modal */}
      <ProfileEditModal
        isOpen={showEditModal}
        onClose={() => setShowEditModal(false)}
        userProfile={userProfile}
        onProfileUpdated={async () => {
          await Promise.all([
            fetchRequests(),
            refreshProfile?.(),
          ]);
        }}
      />

      <footer className="py-4 text-center text-xs text-[var(--text-muted)] border-t border-[var(--border-subtle)]">
        © {new Date().getFullYear()} LifeLink. National Emergency Blood Donation Network.
      </footer>
    </div>
  );
};
