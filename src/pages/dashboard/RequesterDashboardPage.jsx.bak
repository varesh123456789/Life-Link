import { useState, useEffect, useCallback, useMemo } from 'react';
import { useAuth } from '../../context/AuthContext';
import { Navbar } from '../../components/common/Navbar';
import { Card } from '../../components/common/Card';
import { Button } from '../../components/common/Button';
import { Badge } from '../../components/common/Badge';
import { Spinner } from '../../components/common/Spinner';
import { Modal } from '../../components/common/Modal';
import { ProfileEditModal } from '../../components/common/ProfileEditModal';
import { ErrorBoundary } from '../../components/common/ErrorBoundary';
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
    return 'app-status-success';
  if (cat === 'Charity')
    return 'app-status-info';
  return 'bg-[var(--color-primary)]/10 text-[var(--color-primary)] border-[var(--color-primary)]/20';
};

// ── Empty form state ──────────────────────────────────────────────────────────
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

  // Request creation workflow states (Phase 2.5B)
  const [showForm, setShowForm] = useState(false);
  const [requestStage, setRequestStage] = useState(1); // 1 = Check Blood Banks, 2 = LifeLink Donor Request
  const [directoryExpanded, setDirectoryExpanded] = useState(true);

  // Stage 1 search filters
  const [selectedBloodGroup, setSelectedBloodGroup] = useState('');
  const [searchCity, setSearchCity] = useState('');

  // National Blood Banks dataset state (for Stage A directory read-only)
  const [bloodBanks, setBloodBanks] = useState([]);
  const [bbLoading, setBbLoading] = useState(false);
  const [bbLoaded, setBbLoaded] = useState(false);

  // Verified blood banks from public.blood_banks (for Stage 2 destination picker)
  // These have real DB IDs that the create_blood_request RPC will accept.
  // Each row is tagged with _source: 'db' | 'json' so we can warn when a
  // selection is from the static dataset and won't pass the RPC's hospital check.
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

  // Map of donor_id -> reliability_score, fetched separately for matched donors
  // (keeps the requests query simple and matches the Donor dashboard's pattern)
  const [reliabilityByDonor, setReliabilityByDonor] = useState({});

  // Blood bank picker state (Stage 2)
  const [bbQuery, setBbQuery] = useState('');
  const [bbPickerOpen, setBbPickerOpen] = useState(false);

  // outcome action in progress: { requestId, donorId, outcome }
  const [outcomeLoading, setOutcomeLoading] = useState(null);

  // Confirm modal for outcome actions
  // shape: { requestId, donorId, donorName, outcome: 'completed' | 'no_show' } | null
  const [confirmOutcome, setConfirmOutcome] = useState(null);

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

  // ── Fetch verified blood banks from public.blood_banks (for destination picker) ──
  // The create_blood_request RPC requires p_hospital_id to reference a row in
  // public.blood_banks with verified = true. We try the DB first; if it's
  // empty, we fall back to the static JSON dataset (tagged with _source: 'json')
  // so the picker still works visually, but those selections will be rejected
  // by the backend and the user gets a clear pre-submit warning.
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

      // Fallback: static JSON. Mark every row so the picker can warn.
      if (error) {
        console.warn('blood_banks DB query error, falling back to static dataset:', error);
      } else {
        console.warn('No verified rows in public.blood_banks — falling back to static dataset.');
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
        console.error('Fallback dataset load also failed:', innerErr);
      }
    } catch (err) {
      console.error('Unexpected error loading verified banks:', err);
    } finally {
      setVerifiedBanksLoading(false);
    }
  }, [verifiedBanksLoaded, verifiedBanksLoading]);

  // Load verified banks when the requester opens the form
  useEffect(() => {
    if (showForm && !verifiedBanksLoaded) {
      loadVerifiedBanks();
    }
  }, [showForm, verifiedBanksLoaded, loadVerifiedBanks]);

  // ── Fetch reliability scores for accepted-donor IDs ───────────────────────
  // Done as a separate query (same pattern as DonorDashboardPage) to keep
  // the requests join simple and avoid embedded-resource RLS surprises.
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
        // Non-fatal — the badge will fall back to the default "New" tier.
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

  // ── Fetch requests (+ accepted match + donor info) ─────────────────────────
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

      if (error) {
        console.error('Error fetching requester requests:', error);
        throw error;
      }
      const list = data || [];
      setRequests(list);
      // Fetch reliability scores for any accepted donors in this batch
      await fetchReliabilityForMatches(list);
    } catch (error) {
      console.error('Error fetching requester requests:', error);
    } finally {
      setLoading(false);
    }
  }, [user, fetchReliabilityForMatches]);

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

  // ── Destination Blood Bank Picker Results (Stage 2) ────────────────────────
  // - Empty query: show top 12 banks, scoped to the user's city if known.
  // - Non-empty query: substring-filter on name / city / state / district.
  const bbPickerResults = useMemo(() => {
    if (verifiedBanks.length === 0) return [];
    const q = bbQuery.trim().toLowerCase();
    if (!q) {
      // Default list: try the requester's home city first, then fall back to alphabetical.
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
    if (!form.dest_blood_bank_id) {
      setFormError('Please pick a destination blood bank from the directory.');
      return;
    }
    if (form.dest_source === 'json') {
      setFormError(
        'This facility is from the static national directory and is not yet registered in the verified database. Please pick a different facility, or contact LifeLink to onboard this bank.'
      );
      return;
    }

    setSubmitting(true);
    try {
      // Build structured note with destination prefix so the donor side
      // can render "which facility" without needing a hospitals table join.
      const destPrefix = `[BloodBank: ${form.dest_blood_bank_name} | ${form.dest_city}${form.dest_state ? ', ' + form.dest_state : ''}]`;
      const clinicalNote = form.note ? form.note.trim() : '';
      const composedNote = clinicalNote ? `${destPrefix}\n${clinicalNote}` : destPrefix;

      const { data: requestId, error } = await supabase.rpc('create_blood_request', {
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
  const openRequests = requests.filter((r) => r.status === 'open');
  const matchedRequests = requests.filter((r) => r.status === 'matched');
  const fulfilledRequests = requests.filter((r) => r.status === 'fulfilled');
  const cancelledRequests = requests.filter((r) => r.status === 'cancelled');

  return (
    <ErrorBoundary>
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col justify-between transition-colors duration-200">
      <div>
        <Navbar />

        <main className="max-w-content-fluid mx-auto py-8 sm:py-10">
          
          {/* Header */}
          <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="flex items-center space-x-2">
                <span className="w-2.5 h-2.5 rounded-full bg-[var(--color-info)]" />
                <span className="text-xs uppercase tracking-wider font-bold text-[var(--text-muted)]">
                  Requester Portal
                </span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] tracking-tight mt-1">
                Requester Dashboard
              </h1>
              <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1">
                Welcome back,{' '}
                <span className="font-semibold text-[var(--text-primary)]">
                  {userProfile?.name || 'there'}
                </span>
                . Check regional blood banks and request urgent donor assistance.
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
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
            <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl p-5 shadow-[var(--card-shadow)]">
              <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">Total Requests</p>
              <p className="text-3xl font-extrabold text-[var(--text-primary)] mt-1">{requests.length}</p>
              <p className="text-[11px] text-[var(--text-muted)] mt-1">Lifetime patient requests</p>
            </div>

            <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl p-5 shadow-[var(--card-shadow)]">
              <p className="text-xs font-bold uppercase tracking-wider text-[var(--color-info)]">Open</p>
              <p className="text-3xl font-extrabold text-[var(--text-primary)] mt-1">{openRequests.length}</p>
              <p className="text-[11px] text-[var(--text-muted)] mt-1">Awaiting a donor response</p>
            </div>

            <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl p-5 shadow-[var(--card-shadow)]">
              <p className="text-xs font-bold uppercase tracking-wider text-[var(--color-warning)]">Matched</p>
              <p className="text-3xl font-extrabold text-[var(--text-primary)] mt-1">{matchedRequests.length}</p>
              <p className="text-[11px] text-[var(--text-muted)] mt-1">Donor has accepted</p>
            </div>

            <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl p-5 shadow-[var(--card-shadow)]">
              <p className="text-xs font-bold uppercase tracking-wider text-[var(--color-success)]">Fulfilled</p>
              <p className="text-3xl font-extrabold text-[var(--text-primary)] mt-1">{fulfilledRequests.length}</p>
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
                        ? 'text-[var(--color-primary)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <span className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-mono font-bold ${
                      requestStage === 1
                        ? 'bg-[var(--color-primary)] text-white shadow-md'
                        : 'app-status-success border app-status-success-border'
                    }`}>
                      {requestStage === 2 ? '✓' : '1'}
                    </span>
                    <span>① Check Blood Banks</span>
                  </button>

                  <div className={`flex-1 h-0.5 mx-3 sm:mx-6 transition-colors ${
                    requestStage === 2 ? 'bg-[var(--color-primary)]' : 'bg-[var(--border-subtle)]'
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
                        ? 'text-[var(--color-primary)]'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
                    }`}
                  >
                    <span className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-mono font-bold ${
                      requestStage === 2
                        ? 'bg-[var(--color-primary)] text-white shadow-md'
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
                        <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[var(--text-primary)]">
                          Check Nearby Blood Banks First
                        </h2>
                      </div>
                      <button
                        type="button"
                        onClick={handleEscalateToDonorRequest}
                        className="text-xs text-[var(--text-muted)] hover:text-[var(--color-primary)] dark:hover:text-[var(--color-primary)] transition-colors flex items-center gap-1 self-start sm:self-auto cursor-pointer font-medium"
                      >
                        Need donor assistance immediately? Skip to donor request →
                      </button>
                    </div>
                    <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
                      Before sending a donor request, check nearby blood banks that may be able to help.
                    </p>
                  </div>

                  {/* Inputs: Blood Group & City */}
                  <div className="grid sm:grid-cols-2 gap-4 bg-[var(--bg-surface-secondary)] p-4 sm:p-5 rounded-lg border border-[var(--border-subtle)]">
                    {/* Blood Group */}
                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5">
                        1. Required Blood Group <span className="text-[var(--color-primary)]">*</span>
                      </label>
                      <select
                        value={selectedBloodGroup}
                        onChange={(e) => setSelectedBloodGroup(e.target.value)}
                        className="w-full px-4 py-2.5 bg-[var(--bg-surface)] border border-[var(--border-medium)] rounded-xl text-[var(--text-primary)] focus:ring-2 focus:ring-[var(--color-primary)]/20 focus:border-[var(--color-primary)] outline-none text-sm transition-all cursor-pointer font-medium"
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
                        2. Patient / Hospital City <span className="text-[var(--color-primary)]">*</span>
                      </label>
                      <div className="relative">
                        <input
                          type="text"
                          list="directory-cities-list"
                          value={searchCity}
                          onChange={(e) => setSearchCity(e.target.value)}
                          placeholder="e.g. Pune, Mumbai, Delhi, Bengaluru…"
                          className="w-full px-4 py-2.5 bg-[var(--bg-surface)] border border-[var(--border-medium)] rounded-xl text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:ring-2 focus:ring-[var(--color-primary)]/20 focus:border-[var(--color-primary)] outline-none text-sm transition-all font-medium"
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
                  <div className="bg-[var(--color-info)]/10 border-l-4 border-l-blue-500 rounded-xl p-4 text-xs text-[var(--text-secondary)] shadow-sm flex items-start gap-3">
                    <span className="text-lg">ℹ️</span>
                    <div>
                      <strong className="text-[var(--text-primary)] block font-bold mb-0.5">Directory information only</strong>
                      This directory does not show live blood stock or availability. Please contact the facility directly to confirm whether they can provide the required blood before relying on it.
                    </div>
                  </div>

                  {/* Blood Bank Directory Results Section */}
                  {bbLoading ? (
                    <div className="flex flex-col items-center justify-center py-12 space-y-3">
                      <div className="animate-spin rounded-full h-9 w-9 border-b-2 border-[var(--color-primary)] dark:border-[#E21A3A]" />
                      <p className="text-xs text-[var(--text-muted)] font-mono">Searching National Blood Bank Directory…</p>
                    </div>
                  ) : !directoryResults.hasQuery ? (
                    <div className="text-center py-10 bg-[var(--bg-surface-secondary)] rounded-lg border border-[var(--border-subtle)]">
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
                                      <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md app-status-purple">
                                        ⚡ Component Capable
                                      </span>
                                    )}
                                    {is24x7 && (
                                      <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md app-status-success">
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
                    <div className="text-center py-10 bg-[var(--bg-surface-secondary)] rounded-lg border border-[var(--border-subtle)]">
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
                    <div className="bg-[var(--color-danger)]/10 border border-red-500/20 text-[var(--color-danger)] px-4 py-3 rounded-xl text-xs sm:text-sm font-medium flex items-start gap-2">
                      <span>⚠</span>
                      <span>{formError}</span>
                    </div>
                  )}

                  <form onSubmit={handleSubmitRequest} className="space-y-5">
                    <div className="grid sm:grid-cols-2 gap-4">
                      
                      {/* Blood Group */}
                      <div>
                        <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5">
                          Blood Group <span className="text-[var(--color-primary)]">*</span>
                        </label>
                        <select
                          value={form.blood_group}
                          onChange={(e) => setForm({ ...form, blood_group: e.target.value })}
                          className="w-full px-4 py-2.5 bg-[var(--bg-surface)] border border-[var(--border-medium)] rounded-xl text-[var(--text-primary)] focus:ring-2 focus:ring-[var(--color-primary)]/20 focus:border-[var(--color-primary)] outline-none text-sm font-medium cursor-pointer"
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
                          Units Required <span className="text-[var(--color-primary)]">*</span>
                        </label>
                        <input
                          type="number"
                          min="1"
                          max="20"
                          value={form.units}
                          onChange={(e) => setForm({ ...form, units: e.target.value })}
                          className="w-full px-4 py-2.5 bg-[var(--bg-surface)] border border-[var(--border-medium)] rounded-xl text-[var(--text-primary)] focus:ring-2 focus:ring-[var(--color-primary)]/20 focus:border-[var(--color-primary)] outline-none text-sm font-medium"
                        />
                      </div>

                      {/* Urgency Level */}
                      <div>
                        <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5">
                          Urgency Level <span className="text-[var(--color-primary)]">*</span>
                        </label>
                        <select
                          value={form.urgency}
                          onChange={(e) => setForm({ ...form, urgency: e.target.value })}
                          className="w-full px-4 py-2.5 bg-[var(--bg-surface)] border border-[var(--border-medium)] rounded-xl text-[var(--text-primary)] focus:ring-2 focus:ring-[var(--color-primary)]/20 focus:border-[var(--color-primary)] outline-none text-sm font-medium cursor-pointer capitalize"
                        >
                          <option value="" className="text-[var(--text-muted)]">Select urgency</option>
                          {URGENCY_OPTIONS.map((u) => (
                            <option key={u} value={u} className="text-[var(--text-primary)] bg-[var(--bg-surface)] capitalize">
                              {u.charAt(0).toUpperCase() + u.slice(1)}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Destination Blood Bank (search-as-you-type from dataset) */}
                      <div className="sm:col-span-2 relative">
                        <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5">
                          Destination Blood Bank <span className="text-[var(--color-primary)]">*</span>
                        </label>

                        {form.dest_blood_bank_id ? (
                          // Selected state — show summary + clear
                          <div className={`flex items-center justify-between gap-3 bg-[var(--bg-surface)] border rounded-xl px-4 py-2.5 ${
                            form.dest_source === 'json'
                              ? 'border-[var(--color-warning)]/50'
                              : 'border-[var(--color-primary)]/30'
                          }`}>
                            <div className="text-sm">
                              <p className="font-bold text-[var(--text-primary)]">{form.dest_blood_bank_name}</p>
                              <p className="text-xs text-[var(--text-muted)]">
                                {form.dest_city}{form.dest_state ? `, ${form.dest_state}` : ''}
                              </p>
                              {form.dest_source === 'json' && (
                                <p className="text-[10.5px] text-[var(--color-warning)] font-semibold mt-1">
                                  ⚠ Static directory entry — not in the verified database. Pick a different facility.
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
                              className="text-xs font-bold text-[var(--color-primary)] hover:underline cursor-pointer"
                            >
                              Change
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
                              placeholder="Type to search (or pick from the list below)…"
                              className="w-full px-4 py-2.5 bg-[var(--bg-surface)] border border-[var(--border-medium)] rounded-xl text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:ring-2 focus:ring-[var(--color-primary)]/20 focus:border-[var(--color-primary)] outline-none text-sm font-medium"
                            />

                            {bbPickerOpen && (
                              <div className="absolute z-20 left-0 right-0 mt-1 max-h-72 overflow-y-auto bg-[var(--bg-surface)] border border-[var(--border-medium)] rounded-xl shadow-[var(--modal-shadow)]">
                                {verifiedBanksLoading ? (
                                  <p className="text-xs text-[var(--text-muted)] p-3 text-center">
                                    Loading verified facilities…
                                  </p>
                                ) : bbPickerResults.length === 0 ? (
                                  <p className="text-xs text-[var(--text-muted)] p-3 text-center">
                                    {bbQuery.trim()
                                      ? `No verified facilities matched "${bbQuery}". Try a different city or state.`
                                      : 'No verified facilities available right now.'}
                                  </p>
                                ) : (
                                  <>
                                    <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)] px-4 py-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface-secondary)]">
                                      {bbQuery.trim()
                                        ? `Results for "${bbQuery}"`
                                        : userProfile?.city
                                        ? `Verified facilities in ${userProfile.city}`
                                        : 'Top verified facilities'}
                                    </p>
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
                                          className="w-full text-left px-4 py-2.5 hover:bg-[var(--bg-surface-secondary)] transition-colors cursor-pointer"
                                        >
                                          <p className="text-sm font-bold text-[var(--text-primary)]">{b.name}</p>
                                          <p className="text-[11px] text-[var(--text-muted)]">
                                            {[b.city, b.state].filter(Boolean).join(', ')}
                                            {b._source === 'json' && (
                                              <span className="ml-1.5 text-[var(--color-warning)] font-semibold">
                                                · static dataset
                                              </span>
                                            )}
                                          </p>
                                        </button>
                                      </li>
                                    ))}
                                  </ul>
                                  </>
                                )}
                              </div>
                            )}
                          </>
                        )}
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
                          className="w-full px-4 py-2.5 bg-[var(--bg-surface)] border border-[var(--border-medium)] rounded-xl text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:ring-2 focus:ring-[var(--color-primary)]/20 focus:border-[var(--color-primary)] outline-none text-sm font-medium"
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
                        loading={submitting}
                        className="flex-2 text-sm py-2.5 shadow-md font-bold"
                      >
                        Submit & Find Donors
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
                  <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-[var(--color-primary)] dark:border-[#E21A3A]" />
                </div>
              ) : requests.length === 0 ? (
                <div className="text-center py-12 bg-[var(--bg-surface-secondary)] rounded-lg border border-[var(--border-subtle)]">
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
                    const isCancelled = req.status === 'cancelled';
                    const isFulfilled = req.status === 'fulfilled';

                    return (
                      <div
                        key={req.id}
                        className={`bg-[var(--bg-surface-secondary)] border border-[var(--border-subtle)] rounded-2xl p-5 transition-all shadow-sm space-y-4 ${
                          isCancelled
                            ? 'opacity-60 grayscale'
                            : 'hover:border-[var(--border-medium)]'
                        }`}
                      >
                        {isFulfilled && (
                          <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-[var(--color-success)]/10 border border-[var(--color-success)]/30 text-xs">
                            <span className="text-base">✓</span>
                            <span className="font-semibold text-[var(--color-success)]">
                              Donation completed
                            </span>
                            <span className="text-[var(--text-muted)]">
                              This request is closed. No further action is available.
                            </span>
                          </div>
                        )}

                        {isCancelled && (
                          <p className="text-xs text-[var(--text-muted)] italic">
                            This request was cancelled and is closed. No further action is available.
                          </p>
                        )}

                        {req.status === 'open' && acceptedMatches.length === 0 && (
                          <p className="text-xs text-[var(--text-secondary)] flex items-center gap-1.5">
                            <span className="w-1.5 h-1.5 rounded-full bg-[var(--color-info)] animate-pulse" />
                            <span className="italic">
                              Waiting for a donor to respond. You'll be notified when someone accepts.
                            </span>
                          </p>
                        )}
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
                                ? 'app-status-danger'
                                : req.urgency_level === 'high'
                                ? 'app-status-warning'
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
                          {(() => {
                            const parsed = parseNoteDestination(req.note);
                            return (
                              <span>
                                Facility:{' '}
                                <strong className="text-[var(--text-primary)]">
                                  {parsed.destName || 'Blood bank'}
                                </strong>
                                {parsed.destCity ? (
                                  <span className="text-[var(--text-muted)]"> ({parsed.destCity}{parsed.destState ? `, ${parsed.destState}` : ''})</span>
                                ) : null}
                              </span>
                            );
                          })()}
                          <span className="font-mono">Created: {new Date(req.created_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</span>
                        </div>

                        {(() => {
                          const parsed = parseNoteDestination(req.note);
                          if (!parsed.clinicalNote) return null;
                          return (
                            <p className="text-xs text-[var(--text-secondary)] italic bg-[var(--bg-surface)] p-3 rounded-xl border border-[var(--border-subtle)]">
                              "{parsed.clinicalNote}"
                            </p>
                          );
                        })()}

                        {/* Accepted Donors Section */}
                        {acceptedMatches.length > 0 && (
                          <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2.5">
                            <p className="text-xs font-bold uppercase tracking-wider text-[var(--color-success)]">
                              ✓ Accepted Donors ({acceptedMatches.length})
                            </p>
                            
                            <div className="grid gap-2">
                              {acceptedMatches.map((m) => {
                                const reliability = getReliabilityBadge(
                                  reliabilityByDonor[m.donor_id]
                                );
                                return (
                                <div
                                  key={m.id}
                                  className="bg-[var(--bg-surface)] border border-emerald-500/20 p-3.5 rounded-xl flex flex-wrap items-center justify-between gap-3"
                                >
                                  <div>
                                    <div className="flex items-center gap-2 flex-wrap">
                                      <p className="text-sm font-bold text-[var(--text-primary)]">
                                        {m.users?.name || 'Voluntary Donor'}
                                      </p>
                                      <Badge variant={reliability.variant} size="xs" dot>
                                        {reliability.text}
                                      </Badge>
                                    </div>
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
                                        onClick={() =>
                                          setConfirmOutcome({
                                            requestId: req.id,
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
                                        className="text-xs py-1.5 px-3 text-[var(--color-danger)] hover:text-red-600"
                                        disabled={!!outcomeLoading}
                                        onClick={() =>
                                          setConfirmOutcome({
                                            requestId: req.id,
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

      {/* Outcome Confirmation Modal — Mark Completed / No-Show */}
      <Modal
        isOpen={!!confirmOutcome}
        onClose={() => {
          if (!outcomeLoading) setConfirmOutcome(null);
        }}
        title={
          confirmOutcome?.outcome === 'completed'
            ? 'Confirm donation completed?'
            : 'Confirm donor no-show?'
        }
        description={
          confirmOutcome?.outcome === 'completed'
            ? `This will mark the request as fulfilled. ${confirmOutcome?.donorName}'s donation record will be updated.`
            : `This will mark ${confirmOutcome?.donorName ?? 'the donor'} as a no-show. The request will be re-opened and re-matched to new donors automatically.`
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
                ? 'Yes, mark completed'
                : 'Yes, mark no-show'}
            </Button>
          </>
        }
      >
        <p className="text-sm text-[var(--text-secondary)]">
          This action is{' '}
          <strong className="text-[var(--text-primary)]">not reversible</strong>. If
          unsure, cancel and verify with the donor or hospital first.
        </p>
      </Modal>

      <footer className="py-4 text-center text-xs text-[var(--text-muted)] border-t border-[var(--border-subtle)]">
        © {new Date().getFullYear()} LifeLink. National Emergency Blood Donation Network.
      </footer>
    </div>
    </ErrorBoundary>
  );
};
