import { useState, useEffect, useCallback, useMemo } from 'react';
import { useAuth } from '../../context/AuthContext';
import { Navbar } from '../../components/common/Navbar';
import { Button } from '../../components/common/Button';
import { Badge } from '../../components/common/Badge';
import { Modal } from '../../components/common/Modal';
import { ProfileEditModal } from '../../components/common/ProfileEditModal';
import { ErrorBoundary } from '../../components/common/ErrorBoundary';
import { getReliabilityBadge } from '../../utils/reliability';
import { supabase } from '../../lib/supabaseClient';
import { BLOOD_GROUPS } from '../../utils/bloodGroups';

// Real database statuses supported
const STATUS_CONFIG = {
  open: {
    label: 'Awaiting Donor Response',
    shortLabel: 'Open',
    step: 1,
    variant: 'info',
    dotClass: 'bg-sky-500 animate-pulse',
    description: 'Broadcast active to compatible voluntary donors in this region.',
  },
  matched: {
    label: 'Donor Matched & Confirmed',
    shortLabel: 'Matched',
    step: 2,
    variant: 'warning',
    dotClass: 'bg-amber-500',
    description: 'One or more donors have accepted this request. Contact details available.',
  },
  fulfilled: {
    label: 'Donation Fulfilled',
    shortLabel: 'Fulfilled',
    step: 3,
    variant: 'success',
    dotClass: 'bg-emerald-500',
    description: 'Donation unit collected and confirmed at the designated hospital/facility.',
  },
  cancelled: {
    label: 'Request Closed / Cancelled',
    shortLabel: 'Closed',
    step: 0,
    variant: 'danger',
    dotClass: 'bg-zinc-400',
    description: 'This emergency requisition has been closed or cancelled.',
  },
};

const URGENCY_CONFIG = {
  critical: {
    label: 'Critical Priority',
    sub: 'Immediate Transfusion Required',
    badgeClass: 'bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/30',
    pulse: true,
  },
  high: {
    label: 'High Priority',
    sub: 'Urgent — Under 6 Hours',
    badgeClass: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/30',
    pulse: false,
  },
  normal: {
    label: 'Routine / Scheduled',
    sub: 'Standard Protocol',
    badgeClass: 'bg-[var(--bg-surface-secondary)] text-[var(--text-secondary)] border border-[var(--border-subtle)]',
    pulse: false,
  },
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
  if (cat === 'Government') return 'app-status-success';
  if (cat === 'Charity') return 'app-status-info';
  return 'bg-[var(--color-primary)]/10 text-[var(--color-primary)] border-[var(--color-primary)]/20';
};

const EMPTY_FORM = {
  blood_group: '',
  units: 1,
  urgency: '',
  dest_blood_bank_id: '',
  dest_blood_bank_name: '',
  dest_city: '',
  dest_state: '',
  dest_source: '',
  note: '',
};

// Helper to extract the destination prefix from a request note
// Notes are stored as "[BloodBank: <name> | <city>, <state>]\n<clinical note>"
const parseNoteDestination = (note) => {
  if (!note) return { destName: '', destCity: '', destState: '', clinicalNote: '' };
  const match = note.match(/^\[BloodBank:\s*([^|]+?)\s*\|\s*([^,\]]+?)(?:,\s*([^\]]+))?\]\s*\n?([\s\S]*)$/);
  if (!match) return { destName: '', destCity: '', destState: '', clinicalNote: note };
  return {
    destName: match[1].trim(),
    destCity: match[2].trim(),
    destState: (match[3] || '').trim(),
    clinicalNote: match[4].trim(),
  };
};

export const RequesterDashboardPage = () => {
  const { userProfile, user, refreshProfile } = useAuth();

  // Workflow states
  const [showForm, setShowForm] = useState(false);
  const [requestStage, setRequestStage] = useState(1); // 1 = Check Blood Banks, 2 = Donor Requisition
  const [selectedRequestId, setSelectedRequestId] = useState(null);

  // Stage 1 search filters
  const [selectedBloodGroup, setSelectedBloodGroup] = useState('');
  const [searchCity, setSearchCity] = useState('');

  // National Blood Banks dataset state
  const [bloodBanks, setBloodBanks] = useState([]);
  const [bbLoading, setBbLoading] = useState(false);
  const [bbLoaded, setBbLoaded] = useState(false);

  // Verified blood banks from public.blood_banks (for Stage 2 destination picker)
  const [verifiedBanks, setVerifiedBanks] = useState([]);
  const [verifiedBanksLoading, setVerifiedBanksLoading] = useState(false);
  const [verifiedBanksLoaded, setVerifiedBanksLoaded] = useState(false);

  // Stage 2 form state
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);

  // Data states
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);

  // Map of donor_id -> reliability_score
  const [reliabilityByDonor, setReliabilityByDonor] = useState({});

  // Blood bank picker state (Stage 2)
  const [bbQuery, setBbQuery] = useState('');
  const [bbPickerOpen, setBbPickerOpen] = useState(false);

  // Outcome action state
  const [outcomeLoading, setOutcomeLoading] = useState(null);
  const [confirmOutcome, setConfirmOutcome] = useState(null);

  // Initialize city from user profile
  useEffect(() => {
    if (userProfile?.city && !searchCity) {
      setSearchCity(userProfile.city);
    }
  }, [userProfile, searchCity]);

  // Fetch National Blood Banks Dataset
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

  useEffect(() => {
    if (showForm && !bbLoaded) {
      loadBloodBanksDataset();
    }
  }, [showForm, bbLoaded, loadBloodBanksDataset]);

  // Fetch verified blood banks
  const loadVerifiedBanks = useCallback(async () => {
    if (verifiedBanksLoaded || verifiedBanksLoading) return;
    setVerifiedBanksLoading(true);
    try {
      const { data: dbRows, error } = await supabase
        .from('blood_banks')
        .select('id, name, state, district, city, address, pincode, phone, component_enabled, verified')
        .eq('verified', true)
        .order('name', { ascending: true });

      if (!error && dbRows && dbRows.length > 0) {
        setVerifiedBanks(dbRows.map((b) => ({ ...b, _source: 'db' })));
        setVerifiedBanksLoaded(true);
        return;
      }

      try {
        const res = await fetch('/data/blood_banks.json');
        if (res.ok) {
          const json = await res.json();
          const rawList = json.bloodBanks || json || [];
          setVerifiedBanks(
            rawList.map((b) => ({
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
              _source: 'json',
            }))
          );
          setVerifiedBanksLoaded(true);
        }
      } catch (innerErr) {
        console.error('Fallback dataset load failed:', innerErr);
      }
    } catch (err) {
      console.error('Unexpected error loading verified banks:', err);
    } finally {
      setVerifiedBanksLoading(false);
    }
  }, [verifiedBanksLoaded, verifiedBanksLoading]);

  useEffect(() => {
    if (showForm && !verifiedBanksLoaded) {
      loadVerifiedBanks();
    }
  }, [showForm, verifiedBanksLoaded, loadVerifiedBanks]);

  // Fetch reliability scores for accepted donors
  const fetchReliabilityForMatches = useCallback(async (reqs) => {
    if (!reqs || reqs.length === 0) return;
    try {
      const donorIds = new Set();
      reqs.forEach((r) => {
        (r.matches || []).forEach((m) => {
          if (m.response_status === 'accepted' && m.donor_id) {
            donorIds.add(m.donor_id);
          }
        });
      });
      if (donorIds.size === 0) return;

      const { data, error } = await supabase
        .from('donor_profiles')
        .select('user_id, reliability_score')
        .in('user_id', Array.from(donorIds));

      if (error) {
        console.error('Error fetching donor reliability:', error);
        return;
      }

      const map = {};
      (data || []).forEach((row) => {
        if (row?.user_id != null) {
          map[row.user_id] = row.reliability_score;
        }
      });
      setReliabilityByDonor(map);
    } catch (err) {
      console.error('Unexpected error fetching reliability:', err);
    }
  }, []);

  // Fetch requests
  const fetchRequests = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('requests')
        .select(`
          id, blood_group, units_required, urgency_level, status, note, created_at,
          matches (
            id,
            match_score,
            response_status,
            donor_id,
            users:donor_id ( name, phone )
          )
        `)
        .eq('requester_id', user.id)
        .order('created_at', { ascending: false });

      if (error) throw error;
      const list = data || [];
      setRequests(list);
      // Auto-select top active request or first request if not already selected
      if (!selectedRequestId && list.length > 0) {
        const firstActive = list.find((r) => r.status === 'open' || r.status === 'matched') || list[0];
        setSelectedRequestId(firstActive.id);
      }
      await fetchReliabilityForMatches(list);
    } catch (error) {
      console.error('Error fetching requester requests:', error);
    } finally {
      setLoading(false);
    }
  }, [user, fetchReliabilityForMatches, selectedRequestId]);

  useEffect(() => {
    if (user) {
      fetchRequests();
    }
  }, [user, fetchRequests]);

  // Unique cities list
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

  // Destination Blood Bank Picker Results
  const bbPickerResults = useMemo(() => {
    if (verifiedBanks.length === 0) return [];
    const q = bbQuery.trim().toLowerCase();
    if (!q) {
      const userCity = (userProfile?.city || '').toLowerCase();
      if (userCity) {
        const inCity = verifiedBanks
          .filter((b) => (b.city || '').toLowerCase() === userCity)
          .slice(0, 12);
        if (inCity.length > 0) return inCity;
      }
      return verifiedBanks.slice(0, 12);
    }
    return verifiedBanks
      .filter((b) => {
        const name = (b.name || '').toLowerCase();
        const city = (b.city || '').toLowerCase();
        const state = (b.state || '').toLowerCase();
        const district = (b.district || '').toLowerCase();
        return name.includes(q) || city.includes(q) || state.includes(q) || district.includes(q);
      })
      .slice(0, 12);
  }, [bbQuery, verifiedBanks, userProfile?.city]);

  // Directory Results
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

  const handleEscalateToDonorRequest = () => {
    if (selectedBloodGroup) {
      setForm((prev) => ({ ...prev, blood_group: selectedBloodGroup }));
    }
    setRequestStage(2);
    window.scrollTo({ top: 180, behavior: 'smooth' });
  };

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
    if (!form.dest_blood_bank_id) {
      setFormError('Please pick a destination blood bank / hospital facility.');
      return;
    }
    if (form.dest_source === 'json') {
      setFormError(
        'This facility is from the static national directory and is not yet registered in the verified database. Please pick a verified facility from the list.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const destPrefix = `[BloodBank: ${form.dest_blood_bank_name} | ${form.dest_city}${form.dest_state ? ', ' + form.dest_state : ''}]`;
      const clinicalNote = form.note ? form.note.trim() : '';
      const composedNote = clinicalNote ? `${destPrefix}\n${clinicalNote}` : destPrefix;

      const { data: newId, error } = await supabase.rpc('create_blood_request', {
        p_blood_group: form.blood_group,
        p_units: parseInt(form.units, 10),
        p_urgency: form.urgency,
        p_hospital_id: form.dest_blood_bank_id,
        p_note: composedNote,
      });

      if (error) throw error;

      setForm(EMPTY_FORM);
      setBbQuery('');
      setBbPickerOpen(false);
      setShowForm(false);
      setRequestStage(1);
      if (newId) {
        setSelectedRequestId(newId);
      }
      await fetchRequests();
    } catch (err) {
      console.error('Error creating blood request:', err);
      setFormError(err.message || 'Failed to create blood request. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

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

  // Stats
  const activeRequests = useMemo(
    () => requests.filter((r) => r.status === 'open' || r.status === 'matched'),
    [requests]
  );
  const openRequests = useMemo(() => requests.filter((r) => r.status === 'open'), [requests]);
  const matchedRequests = useMemo(() => requests.filter((r) => r.status === 'matched'), [requests]);
  const fulfilledRequests = useMemo(() => requests.filter((r) => r.status === 'fulfilled'), [requests]);

  // Primary active Hero Request
  const heroRequest = useMemo(() => {
    if (requests.length === 0) return null;
    if (selectedRequestId) {
      const found = requests.find((r) => r.id === selectedRequestId);
      if (found) return found;
    }
    // Default to the highest urgency active, or first active, or first overall
    const criticalActive = activeRequests.find((r) => r.urgency_level === 'critical');
    if (criticalActive) return criticalActive;
    if (activeRequests.length > 0) return activeRequests[0];
    return requests[0];
  }, [requests, selectedRequestId, activeRequests]);

  const heroParsed = useMemo(() => {
    if (!heroRequest) return null;
    return parseNoteDestination(heroRequest.note);
  }, [heroRequest]);

  const heroAcceptedMatches = useMemo(() => {
    if (!heroRequest) return [];
    return (heroRequest.matches || []).filter((m) => m.response_status === 'accepted');
  }, [heroRequest]);

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col justify-between selection:bg-[var(--color-primary)] selection:text-white">
        <div>
          <Navbar />

          {/* ═══════════════════════════════════════════════════════════════════ */}
          {/* CLINICAL EMERGENCY HEADER STRIP                                      */}
          {/* ═══════════════════════════════════════════════════════════════════ */}
          <div className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
            <div className="max-w-content-fluid mx-auto px-4 sm:px-6 py-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                
                {/* Hospital / Requisition Identity */}
                <div className="flex items-center gap-3.5">
                  <div className="w-10 h-10 rounded-xl bg-red-600/10 dark:bg-red-500/15 border border-red-600/25 flex items-center justify-center text-red-600 dark:text-red-400 font-bold shrink-0">
                    <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z" />
                      <path d="M12 11v6m-3-3h6" />
                    </svg>
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-mono uppercase tracking-[0.16em] text-[var(--color-primary)] font-bold">
                        Emergency Blood Coordination
                      </span>
                      <span className="text-[var(--text-muted)] text-xs">/</span>
                      <span className="text-xs font-medium text-[var(--text-secondary)]">
                        Requester Portal
                      </span>
                    </div>
                    <h1 className="text-lg sm:text-xl font-bold tracking-tight text-[var(--text-primary)] flex items-center gap-2">
                      <span>{userProfile?.name || 'Authorized Requester'}</span>
                      {userProfile?.city && (
                        <span className="text-xs font-normal text-[var(--text-muted)] border-l border-[var(--border-subtle)] pl-2">
                          📍 {userProfile.city}
                        </span>
                      )}
                    </h1>
                  </div>
                </div>

                {/* Right Quick Controls */}
                <div className="flex items-center gap-2.5">
                  <Button
                    variant="secondary"
                    size="sm"
                    className="text-xs py-2 px-3 border-[var(--border-medium)] font-semibold"
                    onClick={() => setShowEditModal(true)}
                  >
                    Clinical Profile
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    className="text-xs py-2 px-4 font-bold shadow-sm flex items-center gap-2 bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white"
                    onClick={() => {
                      setShowForm(!showForm);
                      if (!showForm) {
                        setRequestStage(1);
                      }
                    }}
                  >
                    <span>{showForm ? '✕ Close Form' : '+ New Blood Request'}</span>
                  </Button>
                </div>

              </div>
            </div>
          </div>

          <main className="max-w-content-fluid mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-8">

            {/* ═══════════════════════════════════════════════════════════════════ */}
            {/* CLINICAL SUMMARY TILES (REAL BACKEND DATA ONLY)                      */}
            {/* ═══════════════════════════════════════════════════════════════════ */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              
              {/* Tile 1: Active In-Flight */}
              <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-xl p-4 sm:p-5 flex flex-col justify-between">
                <div className="flex items-center justify-between text-xs text-[var(--text-muted)] font-medium">
                  <span className="uppercase tracking-wider text-[10px] font-bold">Active Requisitions</span>
                  <span className={`w-2 h-2 rounded-full ${activeRequests.length > 0 ? 'bg-red-500 animate-ping' : 'bg-zinc-400'}`} />
                </div>
                <div className="mt-3 flex items-baseline gap-2">
                  <span className="font-mono text-3xl font-extrabold text-[var(--text-primary)]">
                    {activeRequests.length}
                  </span>
                  <span className="text-xs text-[var(--text-secondary)]">in circulation</span>
                </div>
                <div className="mt-2 pt-2 border-t border-[var(--border-subtle)] text-[11px] text-[var(--text-muted)]">
                  {openRequests.length} awaiting donor · {matchedRequests.length} matched
                </div>
              </div>

              {/* Tile 2: Matched Donors Waiting Transfusion */}
              <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-xl p-4 sm:p-5 flex flex-col justify-between">
                <div className="flex items-center justify-between text-xs text-[var(--text-muted)] font-medium">
                  <span className="uppercase tracking-wider text-[10px] font-bold text-amber-700 dark:text-amber-400">
                    Matched Donors
                  </span>
                  <span className="w-2 h-2 rounded-full bg-amber-500" />
                </div>
                <div className="mt-3 flex items-baseline gap-2">
                  <span className="font-mono text-3xl font-extrabold text-[var(--text-primary)]">
                    {matchedRequests.length}
                  </span>
                  <span className="text-xs text-[var(--text-secondary)]">accepted & standby</span>
                </div>
                <div className="mt-2 pt-2 border-t border-[var(--border-subtle)] text-[11px] text-[var(--text-muted)]">
                  Contact details available in hero card
                </div>
              </div>

              {/* Tile 3: Fulfilled Transfusions */}
              <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-xl p-4 sm:p-5 flex flex-col justify-between">
                <div className="flex items-center justify-between text-xs text-[var(--text-muted)] font-medium">
                  <span className="uppercase tracking-wider text-[10px] font-bold text-emerald-700 dark:text-emerald-400">
                    Fulfilled Transfusions
                  </span>
                  <span className="w-2 h-2 rounded-full bg-emerald-500" />
                </div>
                <div className="mt-3 flex items-baseline gap-2">
                  <span className="font-mono text-3xl font-extrabold text-[var(--text-primary)]">
                    {fulfilledRequests.length}
                  </span>
                  <span className="text-xs text-[var(--text-secondary)]">units verified</span>
                </div>
                <div className="mt-2 pt-2 border-t border-[var(--border-subtle)] text-[11px] text-[var(--text-muted)]">
                  Completed lifecycle transfusions
                </div>
              </div>

              {/* Tile 4: Total Requisition History */}
              <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-xl p-4 sm:p-5 flex flex-col justify-between">
                <div className="flex items-center justify-between text-xs text-[var(--text-muted)] font-medium">
                  <span className="uppercase tracking-wider text-[10px] font-bold">Total Patient Files</span>
                  <span className="text-xs text-[var(--text-muted)] font-mono">ALL TIME</span>
                </div>
                <div className="mt-3 flex items-baseline gap-2">
                  <span className="font-mono text-3xl font-extrabold text-[var(--text-primary)]">
                    {requests.length}
                  </span>
                  <span className="text-xs text-[var(--text-secondary)]">lifetime requests</span>
                </div>
                <div className="mt-2 pt-2 border-t border-[var(--border-subtle)] text-[11px] text-[var(--text-muted)]">
                  Audit log synced with Supabase
                </div>
              </div>

            </div>

            {/* ═══════════════════════════════════════════════════════════════════ */}
            {/* COLLAPSIBLE TWO-STAGE CREATE REQUEST FLOW                           */}
            {/* ═══════════════════════════════════════════════════════════════════ */}
            {showForm && (
              <div className="bg-[var(--bg-surface)] border-2 border-[var(--color-primary)] rounded-2xl p-5 sm:p-7 shadow-sm space-y-6">
                
                {/* Step Bar */}
                <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-4">
                  <div className="flex items-center gap-3">
                    <span className="px-2.5 py-1 rounded bg-[var(--color-primary)] text-white text-xs font-mono font-bold">
                      REQUISITION PROTOCOL
                    </span>
                    <span className="text-xs text-[var(--text-muted)] font-medium">
                      Stage {requestStage} of 2
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setRequestStage(1)}
                      className={`text-xs px-3 py-1.5 rounded-lg font-bold border transition-colors ${
                        requestStage === 1
                          ? 'bg-[var(--bg-surface-secondary)] text-[var(--color-primary)] border-[var(--color-primary)]/40'
                          : 'text-[var(--text-muted)] border-transparent hover:text-[var(--text-primary)]'
                      }`}
                    >
                      1. Check Blood Banks
                    </button>
                    <span className="text-[var(--text-muted)]">→</span>
                    <button
                      type="button"
                      onClick={() => {
                        if (selectedBloodGroup) {
                          setForm((prev) => ({ ...prev, blood_group: selectedBloodGroup }));
                        }
                        setRequestStage(2);
                      }}
                      className={`text-xs px-3 py-1.5 rounded-lg font-bold border transition-colors ${
                        requestStage === 2
                          ? 'bg-[var(--bg-surface-secondary)] text-[var(--color-primary)] border-[var(--color-primary)]/40'
                          : 'text-[var(--text-muted)] border-transparent hover:text-[var(--text-primary)]'
                      }`}
                    >
                      2. Emergency Donor Requisition
                    </button>
                  </div>
                </div>

                {/* Stage 1 Content */}
                {requestStage === 1 && (
                  <div className="space-y-6">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[var(--bg-surface-secondary)] p-4 rounded-xl border border-[var(--border-subtle)]">
                      <div>
                        <h2 className="text-base font-bold text-[var(--text-primary)]">
                          Step 1: Check Registered Blood Bank Centers
                        </h2>
                        <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                          Identify nearby facilities in your district before broadcasting an urgent voluntary donor alert.
                        </p>
                      </div>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={handleEscalateToDonorRequest}
                        className="text-xs font-bold border-[var(--color-primary)]/30 text-[var(--color-primary)] hover:bg-[var(--color-primary-light)]"
                      >
                        Skip Directly to Donor Requisition →
                      </Button>
                    </div>

                    {/* Inputs */}
                    <div className="grid sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5">
                          1. Target Blood Group <span className="text-[var(--color-primary)]">*</span>
                        </label>
                        <select
                          value={selectedBloodGroup}
                          onChange={(e) => setSelectedBloodGroup(e.target.value)}
                          className="w-full px-4 py-2.5 bg-[var(--bg-surface)] border border-[var(--border-medium)] rounded-xl text-sm font-semibold text-[var(--text-primary)] focus:ring-2 focus:ring-[var(--color-primary)]/20 outline-none"
                        >
                          <option value="">Select blood group</option>
                          {BLOOD_GROUPS.map((bg) => (
                            <option key={bg} value={bg}>{bg}</option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5">
                          2. Facility City / District <span className="text-[var(--color-primary)]">*</span>
                        </label>
                        <input
                          type="text"
                          list="dash-cities-list"
                          value={searchCity}
                          onChange={(e) => setSearchCity(e.target.value)}
                          placeholder="e.g. Pune, Mumbai, Delhi, Bengaluru…"
                          className="w-full px-4 py-2.5 bg-[var(--bg-surface)] border border-[var(--border-medium)] rounded-xl text-sm font-semibold text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:ring-2 focus:ring-[var(--color-primary)]/20 outline-none"
                        />
                        <datalist id="dash-cities-list">
                          {uniqueCitiesList.map((c) => (
                            <option key={c} value={c} />
                          ))}
                        </datalist>
                      </div>
                    </div>

                    <div className="p-3.5 rounded-xl bg-blue-500/10 border border-blue-500/20 text-xs text-blue-900 dark:text-blue-300 flex items-start gap-2.5">
                      <span className="font-bold">ℹ</span>
                      <span>
                        Directory listings provide verified facility phone lines. Call directly to verify immediate unit availability before escalating to voluntary donor matching.
                      </span>
                    </div>

                    {/* Results */}
                    {bbLoading ? (
                      <div className="py-8 text-center text-xs text-[var(--text-muted)] font-mono animate-pulse">
                        Scanning regional blood bank directory…
                      </div>
                    ) : !directoryResults.hasQuery ? (
                      <div className="py-8 text-center text-xs text-[var(--text-muted)] bg-[var(--bg-surface-secondary)] rounded-xl border border-[var(--border-subtle)]">
                        Enter patient city/district above to inspect regional facilities.
                      </div>
                    ) : directoryResults.exactMatches.length > 0 ? (
                      <div className="space-y-3">
                        <div className="text-xs font-bold text-[var(--text-primary)] uppercase tracking-wider">
                          Blood Banks in {directoryResults.exactCity} ({directoryResults.exactMatches.length})
                        </div>
                        <div className="grid gap-3 max-h-80 overflow-y-auto pr-1">
                          {directoryResults.exactMatches.map((b, idx) => {
                            const contactNumber = b.contactNo || b.mobile || b.phone || b.helpline;
                            const is24x7 = is24x7Facility(b);
                            return (
                              <div
                                key={b.id || idx}
                                className="p-4 rounded-xl bg-[var(--bg-surface-secondary)] border border-[var(--border-subtle)] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                              >
                                <div>
                                  <div className="flex items-center gap-2">
                                    <h4 className="text-sm font-bold text-[var(--text-primary)]">{b.name}</h4>
                                    {is24x7 && (
                                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30">
                                        24x7
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                                    {b.address || b.city}, {b.district ? `${b.district} Dist.` : ''}
                                  </p>
                                </div>
                                <div className="flex items-center gap-3">
                                  {contactNumber ? (
                                    <a
                                      href={`tel:${contactNumber}`}
                                      className="px-3 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-medium)] text-xs font-bold text-[var(--text-primary)] hover:border-[var(--color-primary)] transition-colors flex items-center gap-1.5"
                                    >
                                      <span>📞</span>
                                      <span className="font-mono">{contactNumber}</span>
                                    </a>
                                  ) : (
                                    <span className="text-xs text-[var(--text-muted)]">No phone</span>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ) : (
                      <div className="p-5 text-center text-xs text-[var(--text-muted)] bg-[var(--bg-surface-secondary)] rounded-xl border border-[var(--border-subtle)]">
                        No facilities listed for "{searchCity}". Proceed to find voluntary donors directly.
                      </div>
                    )}

                    <div className="pt-4 border-t border-[var(--border-subtle)] flex justify-end">
                      <Button
                        variant="primary"
                        size="md"
                        onClick={handleEscalateToDonorRequest}
                        className="py-2.5 px-6 text-xs font-bold bg-[var(--color-primary)] text-white shadow-sm"
                      >
                        Unable to source blood here — Find Donors Now →
                      </Button>
                    </div>
                  </div>
                )}

                {/* Stage 2 Content */}
                {requestStage === 2 && (
                  <form onSubmit={handleSubmitRequest} className="space-y-6">
                    <div className="flex items-center justify-between bg-red-500/10 border border-red-500/20 p-4 rounded-xl text-xs text-red-900 dark:text-red-300">
                      <div>
                        <strong className="block font-bold">Step 2: Emergency Voluntary Donor Requisition</strong>
                        Your request will be algorithmically broadcasted to compatible registered voluntary donors in this jurisdiction.
                      </div>
                      <button
                        type="button"
                        onClick={() => setRequestStage(1)}
                        className="text-xs font-bold underline hover:text-[var(--text-primary)]"
                      >
                        ← Back to Facilities
                      </button>
                    </div>

                    {formError && (
                      <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-xs font-medium text-red-600 dark:text-red-400">
                        ⚠ {formError}
                      </div>
                    )}

                    <div className="grid sm:grid-cols-3 gap-4">
                      {/* Blood Group */}
                      <div>
                        <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5">
                          Blood Group <span className="text-[var(--color-primary)]">*</span>
                        </label>
                        <select
                          value={form.blood_group}
                          onChange={(e) => setForm({ ...form, blood_group: e.target.value })}
                          className="w-full px-4 py-2.5 bg-[var(--bg-surface)] border border-[var(--border-medium)] rounded-xl text-sm font-semibold text-[var(--text-primary)] focus:ring-2 focus:ring-[var(--color-primary)]/20 outline-none"
                        >
                          <option value="">Select blood group</option>
                          {BLOOD_GROUPS.map((bg) => (
                            <option key={bg} value={bg}>{bg}</option>
                          ))}
                        </select>
                      </div>

                      {/* Units */}
                      <div>
                        <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5">
                          Units Required <span className="text-[var(--color-primary)]">*</span>
                        </label>
                        <input
                          type="number"
                          min="1"
                          max="20"
                          value={form.units}
                          onChange={(e) => setForm({ ...form, units: e.target.value })}
                          className="w-full px-4 py-2.5 bg-[var(--bg-surface)] border border-[var(--border-medium)] rounded-xl text-sm font-semibold text-[var(--text-primary)] focus:ring-2 focus:ring-[var(--color-primary)]/20 outline-none"
                        />
                      </div>

                      {/* Urgency */}
                      <div>
                        <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5">
                          Urgency Level <span className="text-[var(--color-primary)]">*</span>
                        </label>
                        <select
                          value={form.urgency}
                          onChange={(e) => setForm({ ...form, urgency: e.target.value })}
                          className="w-full px-4 py-2.5 bg-[var(--bg-surface)] border border-[var(--border-medium)] rounded-xl text-sm font-semibold text-[var(--text-primary)] focus:ring-2 focus:ring-[var(--color-primary)]/20 outline-none capitalize"
                        >
                          <option value="">Select urgency</option>
                          {URGENCY_OPTIONS.map((u) => (
                            <option key={u} value={u} className="capitalize">
                              {u.charAt(0).toUpperCase() + u.slice(1)}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Destination Facility Picker */}
                      <div className="sm:col-span-3 relative">
                        <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5">
                          Designated Transfusion Center / Blood Bank <span className="text-[var(--color-primary)]">*</span>
                        </label>

                        {form.dest_blood_bank_id ? (
                          <div className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 ${
                            form.dest_source === 'json'
                              ? 'bg-amber-500/10 border-amber-500/30'
                              : 'bg-[var(--bg-surface)] border-[var(--color-primary)]/40'
                          }`}>
                            <div>
                              <div className="text-sm font-bold text-[var(--text-primary)]">
                                {form.dest_blood_bank_name}
                              </div>
                              <div className="text-xs text-[var(--text-muted)]">
                                {form.dest_city}{form.dest_state ? `, ${form.dest_state}` : ''}
                              </div>
                              {form.dest_source === 'json' && (
                                <p className="text-[11px] text-amber-700 dark:text-amber-400 font-medium mt-1">
                                  ⚠ Facility is from static index. Please pick a verified center from the database.
                                </p>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setForm({ ...form, dest_blood_bank_id: '', dest_blood_bank_name: '', dest_city: '', dest_state: '', dest_source: '' });
                                setBbQuery('');
                                setBbPickerOpen(true);
                              }}
                              className="text-xs font-bold text-[var(--color-primary)] hover:underline"
                            >
                              Change Center
                            </button>
                          </div>
                        ) : (
                          <>
                            <input
                              type="text"
                              value={bbQuery}
                              onChange={(e) => {
                                setBbQuery(e.target.value);
                                setBbPickerOpen(true);
                              }}
                              onFocus={() => setBbPickerOpen(true)}
                              placeholder="Search verified transfusion facility name or city…"
                              className="w-full px-4 py-2.5 bg-[var(--bg-surface)] border border-[var(--border-medium)] rounded-xl text-sm font-semibold text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:ring-2 focus:ring-[var(--color-primary)]/20 outline-none"
                            />

                            {bbPickerOpen && (
                              <div className="absolute z-20 left-0 right-0 mt-1 max-h-60 overflow-y-auto bg-[var(--bg-surface)] border border-[var(--border-medium)] rounded-xl shadow-lg">
                                {verifiedBanksLoading ? (
                                  <p className="p-3 text-xs text-center text-[var(--text-muted)]">Loading verified centers…</p>
                                ) : bbPickerResults.length === 0 ? (
                                  <p className="p-3 text-xs text-center text-[var(--text-muted)]">No verified facilities matched.</p>
                                ) : (
                                  <ul className="divide-y divide-[var(--border-subtle)]">
                                    {bbPickerResults.map((b) => (
                                      <li key={b.id}>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setForm({
                                              ...form,
                                              dest_blood_bank_id: b.id,
                                              dest_blood_bank_name: b.name,
                                              dest_city: b.city || '',
                                              dest_state: b.state || '',
                                              dest_source: b._source,
                                            });
                                            setBbQuery(b.name);
                                            setBbPickerOpen(false);
                                          }}
                                          className="w-full text-left p-3 hover:bg-[var(--bg-surface-secondary)] transition-colors"
                                        >
                                          <p className="text-sm font-bold text-[var(--text-primary)]">{b.name}</p>
                                          <p className="text-xs text-[var(--text-muted)]">
                                            {[b.city, b.state].filter(Boolean).join(', ')}
                                          </p>
                                        </button>
                                      </li>
                                    ))}
                                  </ul>
                                )}
                              </div>
                            )}
                          </>
                        )}
                      </div>

                      {/* Clinical Note */}
                      <div className="sm:col-span-3">
                        <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5">
                          Clinical Indication & Bed/Ward Details (Optional)
                        </label>
                        <textarea
                          rows="2"
                          value={form.note}
                          onChange={(e) => setForm({ ...form, note: e.target.value })}
                          placeholder="e.g. Admitted in ICU Bed 4 for cardiac surgery. Replacement required before 6 PM."
                          className="w-full px-4 py-2.5 bg-[var(--bg-surface)] border border-[var(--border-medium)] rounded-xl text-sm font-medium text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:ring-2 focus:ring-[var(--color-primary)]/20 outline-none"
                        />
                      </div>
                    </div>

                    <div className="flex justify-end gap-3 pt-3 border-t border-[var(--border-subtle)]">
                      <Button
                        type="button"
                        variant="secondary"
                        size="md"
                        onClick={() => setShowForm(false)}
                      >
                        Cancel
                      </Button>
                      <Button
                        type="submit"
                        variant="primary"
                        size="md"
                        loading={submitting}
                        className="bg-[var(--color-primary)] text-white font-bold px-8 shadow-sm"
                      >
                        Broadcast Emergency Requisition
                      </Button>
                    </div>
                  </form>
                )}

              </div>
            )}

            {/* ═══════════════════════════════════════════════════════════════════ */}
            {/* HERO OBJECT: PRIMARY CLINICAL BLOOD REQUISITION                       */}
            {/* ═══════════════════════════════════════════════════════════════════ */}
            {loading ? (
              <div className="p-12 text-center text-xs text-[var(--text-muted)] font-mono animate-pulse">
                Synchronizing patient requests…
              </div>
            ) : requests.length === 0 ? (
              /* Healthcare Empty State */
              <div className="border border-dashed border-[var(--border-medium)] rounded-2xl p-8 sm:p-12 text-center bg-[var(--bg-surface)] max-w-2xl mx-auto space-y-4">
                <div className="w-16 h-16 rounded-2xl bg-red-600/10 text-red-600 dark:text-red-400 mx-auto flex items-center justify-center text-2xl font-bold">
                  🩸
                </div>
                <div>
                  <h3 className="text-lg font-bold text-[var(--text-primary)]">
                    No Active Blood Requisitions
                  </h3>
                  <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1 max-w-md mx-auto">
                    You currently have no patient blood requests in coordination. If a patient requires urgent transfusion, initiate a requisition below.
                  </p>
                </div>
                <div className="pt-2">
                  <Button
                    variant="primary"
                    size="md"
                    onClick={() => {
                      setShowForm(true);
                      setRequestStage(1);
                    }}
                    className="font-bold px-6 py-2.5 text-xs bg-[var(--color-primary)] text-white shadow-sm"
                  >
                    + Create Blood Request
                  </Button>
                </div>
              </div>
            ) : heroRequest ? (
              /* Hero Card */
              <div className="bg-[var(--bg-surface)] border-2 border-[var(--border-subtle)] hover:border-[var(--border-medium)] rounded-2xl p-6 sm:p-8 shadow-sm transition-all relative overflow-hidden">
                
                {/* Clinical Header Bar inside Hero */}
                <div className="flex flex-wrap items-center justify-between gap-3 pb-5 border-b border-[var(--border-subtle)]">
                  <div className="flex items-center gap-3">
                    <span className="text-[10px] font-mono uppercase tracking-[0.2em] font-bold px-2 py-0.5 rounded bg-[var(--bg-surface-secondary)] text-[var(--text-muted)]">
                      PRIMARY REQUISITION
                    </span>
                    <span className="font-mono text-xs text-[var(--text-muted)]">
                      REF #{heroRequest.id.slice(0, 8).toUpperCase()}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    {/* Urgency Pill */}
                    {heroRequest.urgency_level && (
                      <span className={`text-xs font-bold px-3 py-1 rounded-full uppercase tracking-wider ${
                        URGENCY_CONFIG[heroRequest.urgency_level]?.badgeClass || ''
                      }`}>
                        {URGENCY_CONFIG[heroRequest.urgency_level]?.label || heroRequest.urgency_level}
                      </span>
                    )}

                    {/* Status Pill */}
                    <Badge variant={STATUS_CONFIG[heroRequest.status]?.variant || 'default'} size="sm" dot>
                      {STATUS_CONFIG[heroRequest.status]?.shortLabel || heroRequest.status}
                    </Badge>
                  </div>
                </div>

                {/* Hero Body: Group, Units & Destination Details */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 py-6 items-start">
                  
                  {/* Left Column: Blood Group & Units Hero Callout (Spans 4) */}
                  <div className="lg:col-span-4 p-5 sm:p-6 rounded-2xl bg-[var(--bg-surface-secondary)] border border-[var(--border-subtle)] flex flex-col justify-between">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-mono uppercase tracking-[0.16em] text-[var(--text-muted)] font-bold">
                        Target Component
                      </span>
                      <span className="text-xs font-medium text-[var(--text-muted)] font-mono">
                        WHOLE / PACKED CELLS
                      </span>
                    </div>

                    <div className="my-5 flex items-baseline gap-3">
                      <span className="text-5xl sm:text-6xl font-black text-red-600 dark:text-red-500 tracking-tight font-mono">
                        {heroRequest.blood_group}
                      </span>
                      <div className="flex flex-col">
                        <span className="text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] font-mono leading-none">
                          {heroRequest.units_required}
                        </span>
                        <span className="text-xs font-bold text-[var(--text-muted)] uppercase tracking-wider mt-1">
                          Unit{heroRequest.units_required !== 1 ? 's' : ''} Needed
                        </span>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-[var(--border-subtle)] text-[11px] text-[var(--text-muted)] flex items-center justify-between">
                      <span>Logged Timestamp</span>
                      <span className="font-mono font-medium text-[var(--text-secondary)]">
                        {new Date(heroRequest.created_at).toLocaleDateString('en-IN', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </span>
                    </div>
                  </div>

                  {/* Right Column: Clinical Progression Pipeline & Destination Info (Spans 8) */}
                  <div className="lg:col-span-8 flex flex-col justify-between space-y-6">
                    
                    {/* Destination Facility Summary */}
                    <div className="space-y-2">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                        Hospital / Designated Center
                      </div>
                      <div className="text-lg sm:text-xl font-bold text-[var(--text-primary)]">
                        {heroParsed?.destName || 'Designated Regional Center'}
                      </div>
                      <div className="text-xs sm:text-sm text-[var(--text-secondary)] flex items-center gap-1.5">
                        <span>📍</span>
                        <span>
                          {[heroParsed?.destCity, heroParsed?.destState].filter(Boolean).join(', ') || 'Regional Facility'}
                        </span>
                      </div>

                      {heroParsed?.clinicalNote && (
                        <div className="mt-3 p-3 rounded-xl bg-[var(--bg-surface-secondary)] border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)] italic">
                          "{heroParsed.clinicalNote}"
                        </div>
                      )}
                    </div>

                    {/* Progress Pipeline */}
                    <div className="pt-4 border-t border-[var(--border-subtle)]">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)] mb-3">
                        Requisition Pipeline Status
                      </div>

                      {/* 3-Step Clinical Tracker */}
                      <div className="grid grid-cols-3 gap-2">
                        {/* Step 1: Created */}
                        <div className={`p-2.5 rounded-lg border text-xs ${
                          heroRequest.status === 'open'
                            ? 'bg-sky-500/10 border-sky-500/30 text-sky-900 dark:text-sky-300 font-bold'
                            : heroRequest.status === 'matched' || heroRequest.status === 'fulfilled'
                            ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-800 dark:text-emerald-300'
                            : 'bg-[var(--bg-surface-secondary)] border-[var(--border-subtle)] text-[var(--text-muted)]'
                        }`}>
                          <div className="font-mono text-[10px] uppercase">Step 1</div>
                          <div className="mt-0.5 truncate">Request Broadcast</div>
                        </div>

                        {/* Step 2: Matched */}
                        <div className={`p-2.5 rounded-lg border text-xs ${
                          heroRequest.status === 'matched'
                            ? 'bg-amber-500/10 border-amber-500/30 text-amber-900 dark:text-amber-300 font-bold'
                            : heroRequest.status === 'fulfilled'
                            ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-800 dark:text-emerald-300'
                            : 'bg-[var(--bg-surface-secondary)] border-[var(--border-subtle)] text-[var(--text-muted)]'
                        }`}>
                          <div className="font-mono text-[10px] uppercase">Step 2</div>
                          <div className="mt-0.5 truncate">Donor Matched</div>
                        </div>

                        {/* Step 3: Fulfilled */}
                        <div className={`p-2.5 rounded-lg border text-xs ${
                          heroRequest.status === 'fulfilled'
                            ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-900 dark:text-emerald-200 font-bold'
                            : 'bg-[var(--bg-surface-secondary)] border-[var(--border-subtle)] text-[var(--text-muted)]'
                        }`}>
                          <div className="font-mono text-[10px] uppercase">Step 3</div>
                          <div className="mt-0.5 truncate">Transfusion Complete</div>
                        </div>
                      </div>

                      <p className="text-xs text-[var(--text-secondary)] mt-2">
                        {STATUS_CONFIG[heroRequest.status]?.description}
                      </p>
                    </div>

                  </div>
                </div>

                {/* ── Accepted Donors Module (If matched) ────────────────────── */}
                {heroAcceptedMatches.length > 0 && (
                  <div className="mt-4 pt-5 border-t border-[var(--border-subtle)] space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-emerald-500" />
                        Accepted Voluntary Donors ({heroAcceptedMatches.length})
                      </span>
                      <span className="text-xs text-[var(--text-muted)]">
                        Coordinate directly with the donor
                      </span>
                    </div>

                    <div className="grid gap-3">
                      {heroAcceptedMatches.map((m) => {
                        const reliability = getReliabilityBadge(reliabilityByDonor[m.donor_id]);
                        return (
                          <div
                            key={m.id}
                            className="p-4 rounded-xl bg-[var(--bg-surface-secondary)] border border-emerald-500/25 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                          >
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-sm text-[var(--text-primary)]">
                                  {m.users?.name || 'Voluntary Donor'}
                                </span>
                                <Badge variant={reliability.variant} size="xs" dot>
                                  {reliability.text}
                                </Badge>
                              </div>
                              <div className="text-xs text-[var(--text-muted)] font-mono mt-1">
                                Phone:{' '}
                                <a
                                  href={`tel:${m.users?.phone}`}
                                  className="font-bold text-[var(--text-primary)] underline hover:text-[var(--color-primary)]"
                                >
                                  {m.users?.phone || 'Contact via Hospital'}
                                </a>
                              </div>
                            </div>

                            {heroRequest.status !== 'fulfilled' && (
                              <div className="flex items-center gap-2">
                                <Button
                                  variant="success"
                                  size="sm"
                                  className="text-xs py-1.5 px-3 font-bold"
                                  disabled={!!outcomeLoading}
                                  onClick={() =>
                                    setConfirmOutcome({
                                      requestId: heroRequest.id,
                                      donorId: m.donor_id,
                                      donorName: m.users?.name || 'the donor',
                                      outcome: 'completed',
                                    })
                                  }
                                >
                                  ✓ Mark Donated
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="text-xs py-1.5 px-3 text-red-600 dark:text-red-400 hover:bg-red-500/10"
                                  disabled={!!outcomeLoading}
                                  onClick={() =>
                                    setConfirmOutcome({
                                      requestId: heroRequest.id,
                                      donorId: m.donor_id,
                                      donorName: m.users?.name || 'the donor',
                                      outcome: 'no_show',
                                    })
                                  }
                                >
                                  No Show
                                </Button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

              </div>
            ) : null}

            {/* ═══════════════════════════════════════════════════════════════════ */}
            {/* MY BLOOD REQUESTS LEDGER / HISTORY TABLE                            */}
            {/* ═══════════════════════════════════════════════════════════════════ */}
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
                <div>
                  <h2 className="text-base sm:text-lg font-bold text-[var(--text-primary)] tracking-tight">
                    Requisition Ledger
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Historical record of all patient blood requests logged under your identity.
                  </p>
                </div>
                <span className="font-mono text-xs text-[var(--text-muted)]">
                  {requests.length} RECORD{requests.length !== 1 ? 'S' : ''}
                </span>
              </div>

              {requests.length > 0 && (
                <div className="divide-y divide-[var(--border-subtle)] border border-[var(--border-subtle)] rounded-xl overflow-hidden bg-[var(--bg-surface)]">
                  {requests.map((req) => {
                    const parsed = parseNoteDestination(req.note);
                    const isSelected = heroRequest?.id === req.id;
                    const acceptedCount = (req.matches || []).filter((m) => m.response_status === 'accepted').length;

                    return (
                      <div
                        key={req.id}
                        onClick={() => setSelectedRequestId(req.id)}
                        className={`p-4 sm:p-5 cursor-pointer transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                          isSelected
                            ? 'bg-red-500/[0.04] border-l-4 border-l-[var(--color-primary)]'
                            : 'hover:bg-[var(--bg-surface-secondary)]/70'
                        }`}
                      >
                        <div className="flex items-start sm:items-center gap-3.5">
                          {/* Blood Group Badge */}
                          <div className="w-12 h-12 rounded-xl bg-red-600/10 text-red-600 dark:text-red-400 border border-red-600/20 flex flex-col items-center justify-center font-mono font-bold shrink-0">
                            <span className="text-base leading-none">{req.blood_group}</span>
                            <span className="text-[10px] text-[var(--text-muted)] font-normal">{req.units_required}U</span>
                          </div>

                          <div>
                            <div className="flex items-center gap-2">
                              <h4 className="text-sm font-bold text-[var(--text-primary)]">
                                {parsed.destName || 'Designated Facility'}
                              </h4>
                              {isSelected && (
                                <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-[var(--color-primary)] text-white uppercase">
                                  Viewing
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                              {[parsed.destCity, parsed.destState].filter(Boolean).join(', ') || 'Regional Center'} ·{' '}
                              <span className="font-mono text-[var(--text-muted)]">
                                {new Date(req.created_at).toLocaleDateString('en-IN', {
                                  day: 'numeric',
                                  month: 'short',
                                  year: 'numeric',
                                })}
                              </span>
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-3 self-end sm:self-center">
                          {acceptedCount > 0 && (
                            <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/25 px-2.5 py-1 rounded-md">
                              ✓ {acceptedCount} Donor{acceptedCount !== 1 ? 's' : ''} Matched
                            </span>
                          )}

                          <Badge variant={STATUS_CONFIG[req.status]?.variant || 'default'} size="xs" dot>
                            {STATUS_CONFIG[req.status]?.shortLabel || req.status}
                          </Badge>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

          </main>
        </div>

        {/* ═══════════════════════════════════════════════════════════════════ */}
        {/* MODALS & CONFIRMATIONS                                              */}
        {/* ═══════════════════════════════════════════════════════════════════ */}
        <ProfileEditModal
          isOpen={showEditModal}
          onClose={() => setShowEditModal(false)}
          userProfile={userProfile}
          onProfileUpdated={async () => {
            await Promise.all([fetchRequests(), refreshProfile?.()]);
          }}
        />

        <Modal
          isOpen={!!confirmOutcome}
          onClose={() => {
            if (!outcomeLoading) setConfirmOutcome(null);
          }}
          title={
            confirmOutcome?.outcome === 'completed'
              ? 'Confirm Donation Collected?'
              : 'Confirm Donor No-Show?'
          }
          description={
            confirmOutcome?.outcome === 'completed'
              ? `This will log the transfusion as fulfilled with ${confirmOutcome?.donorName}. The donor's voluntary service score will be credited.`
              : `This will mark ${confirmOutcome?.donorName ?? 'the donor'} as absent. The request will automatically remain in circulation for other donors.`
          }
          size="sm"
          footer={
            <>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setConfirmOutcome(null)}
                disabled={!!outcomeLoading}
              >
                Cancel
              </Button>
              <Button
                variant={confirmOutcome?.outcome === 'completed' ? 'success' : 'danger'}
                size="sm"
                loading={!!outcomeLoading}
                onClick={async () => {
                  if (!confirmOutcome) return;
                  await handleOutcome(
                    confirmOutcome.requestId,
                    confirmOutcome.donorId,
                    confirmOutcome.outcome
                  );
                  setConfirmOutcome(null);
                }}
              >
                {confirmOutcome?.outcome === 'completed'
                  ? 'Confirm Transfusion Complete'
                  : 'Confirm No-Show'}
              </Button>
            </>
          }
        >
          <p className="text-xs text-[var(--text-secondary)]">
            Clinical status updates directly impact patient queueing and donor reliability ratings. Please ensure physical confirmation before proceeding.
          </p>
        </Modal>

        {/* Clinical Footer */}
        <footer className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] py-4 text-center text-xs text-[var(--text-muted)]">
          LifeLink National Emergency Blood Network · Clinical Requisition Authority
        </footer>
      </div>
    </ErrorBoundary>
  );
};
