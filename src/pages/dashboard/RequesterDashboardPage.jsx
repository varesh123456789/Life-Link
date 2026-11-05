import { useState, useEffect, useCallback, useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Navbar } from '../../components/common/Navbar';
import { Button } from '../../components/common/Button';
import { Badge } from '../../components/common/Badge';
import { Modal } from '../../components/common/Modal';
import { ProfileEditModal } from '../../components/common/ProfileEditModal';
import { ErrorBoundary } from '../../components/common/ErrorBoundary';
import { getReliabilityBadge } from '../../utils/reliability';
import { supabase } from '../../lib/supabaseClient';
import { BLOOD_GROUPS } from '../../utils/bloodGroups';

// Clinical Status Definitions
const STATUS_CONFIG = {
  open: {
    label: 'Awaiting Donor',
    badgeVariant: 'info',
    indicatorClass: 'bg-sky-500',
    description: 'Requisition broadcasted across voluntary donor network. Awaiting response.',
  },
  matched: {
    label: 'Donor Standby',
    badgeVariant: 'warning',
    indicatorClass: 'bg-amber-500',
    description: 'Voluntary donor has confirmed match. Ready for hospital coordination.',
  },
  fulfilled: {
    label: 'Collected / Complete',
    badgeVariant: 'success',
    indicatorClass: 'bg-emerald-500',
    description: 'Blood collection verified and completed at designated facility.',
  },
  cancelled: {
    label: 'Cancelled',
    badgeVariant: 'danger',
    indicatorClass: 'bg-zinc-400',
    description: 'This emergency requisition was cancelled prior to fulfillment.',
  },
};

const URGENCY_STYLES = {
  critical: {
    label: 'Critical',
    dotClass: 'bg-red-600 animate-pulse',
    tagClass: 'bg-red-500/10 text-red-700 dark:text-red-400 border border-red-500/30',
  },
  high: {
    label: 'High',
    dotClass: 'bg-amber-500',
    tagClass: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/30',
  },
  normal: {
    label: 'Routine',
    dotClass: 'bg-slate-400',
    tagClass: 'bg-slate-500/10 text-slate-700 dark:text-slate-400 border border-slate-500/20',
  },
};

const URGENCY_OPTIONS = ['normal', 'high', 'critical'];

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

// Extract destination prefix from note: "[BloodBank: <name> | <city>, <state>]\n<clinical note>"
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

// Calculate data freshness and identify stale stock reports (> 7 days)
const getStockFreshness = (lastUpdated) => {
  if (!lastUpdated) return { isStale: false, ageDays: null, dateStr: null };
  const updated = new Date(lastUpdated);
  const now = new Date();
  const diffMs = now.getTime() - updated.getTime();
  const ageDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  const dateStr = updated.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  return {
    isStale: ageDays > 7,
    ageDays: Math.max(0, ageDays),
    dateStr,
  };
};

export const RequesterDashboardPage = () => {
  const { userProfile, user, refreshProfile } = useAuth();
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const urlReqId = searchParams.get('req');

  // Requisitions data
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedRequestId, setSelectedRequestId] = useState(null);
  const [filterTab, setFilterTab] = useState('all'); // 'all' | 'active' | 'fulfilled'
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileView, setMobileView] = useState('queue'); // 'queue' | 'dossier'

  // Reliability scores for accepted donors
  const [reliabilityByDonor, setReliabilityByDonor] = useState({});

  // Requisition Modal Workflow (Two Stages)
  const [showRequisitionModal, setShowRequisitionModal] = useState(false);
  const [reqModalStage, setReqModalStage] = useState(1); // 1 = Check Facilities, 2 = Donor Requisition
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Stage 1 Live Stock & Regional Facilities
  const [stage1BloodGroup, setStage1BloodGroup] = useState('');
  const [stage1City, setStage1City] = useState('');
  const [stage1Stock, setStage1Stock] = useState([]);
  const [stage1StockLoading, setStage1StockLoading] = useState(false);

  // Verified facilities for picker
  const [verifiedBanks, setVerifiedBanks] = useState([]);
  const [verifiedBanksLoading, setVerifiedBanksLoading] = useState(false);
  const [verifiedBanksLoaded, setVerifiedBanksLoaded] = useState(false);
  const [bbQuery, setBbQuery] = useState('');
  const [bbPickerOpen, setBbPickerOpen] = useState(false);

  // Actions
  const [outcomeLoading, setOutcomeLoading] = useState(null);
  const [confirmOutcome, setConfirmOutcome] = useState(null);
  const [showEditModal, setShowEditModal] = useState(false);

  // Set initial city default for Stage 1 from profile without mutating profile
  useEffect(() => {
    if (userProfile?.city && !stage1City) {
      setStage1City(userProfile.city);
    }
  }, [userProfile?.city, stage1City]);

  // Live stock query for Stage 1 (queries blood_banks + stock_bank_mapping + blood_stock_import_staging)
  const fetchStage1Stock = useCallback(async (city, bg) => {
    if (!city || !city.trim() || !bg) {
      setStage1Stock([]);
      return;
    }
    setStage1StockLoading(true);
    try {
      const qCity = city.trim();
      // 1. Fetch matching blood_banks in this city / district
      const { data: dbBanks, error: bbError } = await supabase
        .from('blood_banks')
        .select('id, name, city, district, state, phone, address, verified')
        .or(`city.ilike.%${qCity}%,district.ilike.%${qCity}%`);

      if (bbError || !dbBanks || dbBanks.length === 0) {
        setStage1Stock([]);
        return;
      }

      // 2. Map via stock_bank_mapping to source_bank_id
      const bankIds = dbBanks.map((b) => b.id);
      const { data: mappings } = await supabase
        .from('stock_bank_mapping')
        .select('blood_bank_id, source_bank_id')
        .in('blood_bank_id', bankIds);

      const srcMap = {};
      (mappings || []).forEach((m) => {
        srcMap[m.source_bank_id] = m.blood_bank_id;
      });

      const sourceIds = Object.keys(srcMap);
      let stagingRows = [];
      if (sourceIds.length > 0) {
        const { data: stgData } = await supabase
          .from('blood_stock_import_staging')
          .select('bank_id, component, blood_group_canonical, stock_count, last_updated')
          .in('bank_id', sourceIds)
          .eq('blood_group_canonical', bg);

        stagingRows = stgData || [];
      }

      // 3. Aggregate stock per blood bank
      const stockByBankId = {};
      stagingRows.forEach((row) => {
        const bloodBankId = srcMap[row.bank_id];
        if (!bloodBankId) return;

        if (!stockByBankId[bloodBankId]) {
          stockByBankId[bloodBankId] = {
            totalUnits: 0,
            byComponent: {},
            lastUpdated: null,
            hasStockRecord: true,
          };
        }

        const comp = (row.component || '').trim() || 'Whole Blood';
        const units = Number(row.stock_count) || 0;
        stockByBankId[bloodBankId].totalUnits += units;
        stockByBankId[bloodBankId].byComponent[comp] =
          (stockByBankId[bloodBankId].byComponent[comp] || 0) + units;

        if (row.last_updated) {
          const ts = new Date(row.last_updated);
          if (!stockByBankId[bloodBankId].lastUpdated || ts > new Date(stockByBankId[bloodBankId].lastUpdated)) {
            stockByBankId[bloodBankId].lastUpdated = row.last_updated;
          }
        }
      });

      // 4. Combine with dbBanks
      const aggregated = dbBanks.map((b) => {
        const stockInfo = stockByBankId[b.id];
        return {
          id: b.id,
          name: b.name,
          city: b.city,
          state: b.state,
          address: b.address,
          phone: b.phone,
          verified: b.verified,
          hasStockRecord: !!stockInfo,
          totalUnits: stockInfo ? stockInfo.totalUnits : 0,
          byComponent: stockInfo ? stockInfo.byComponent : {},
          lastUpdated: stockInfo ? stockInfo.lastUpdated : null,
        };
      });

      // Sort: facilities with stock first, then facilities with reports, then others
      aggregated.sort((a, b) => b.totalUnits - a.totalUnits);
      setStage1Stock(aggregated);
    } catch (err) {
      console.error('Error querying Stage 1 stock:', err);
      setStage1Stock([]);
    } finally {
      setStage1StockLoading(false);
    }
  }, []);

  // Trigger live stock search when modal is in Stage 1 and BOTH city and group are selected
  useEffect(() => {
    if (showRequisitionModal && reqModalStage === 1 && stage1City && stage1BloodGroup) {
      const timer = setTimeout(() => {
        fetchStage1Stock(stage1City, stage1BloodGroup);
      }, 300);
      return () => clearTimeout(timer);
    } else if (!stage1BloodGroup) {
      setStage1Stock([]);
    }
  }, [showRequisitionModal, reqModalStage, stage1City, stage1BloodGroup, fetchStage1Stock]);

  // Load Verified Facilities
  const loadVerifiedBanks = useCallback(async () => {
    if (verifiedBanksLoaded || verifiedBanksLoading) return;
    setVerifiedBanksLoading(true);
    try {
      const { data: dbRows, error } = await supabase
        .from('blood_banks')
        .select('id, name, state, district, city, address, phone, verified')
        .eq('verified', true)
        .order('name', { ascending: true });

      if (!error && dbRows && dbRows.length > 0) {
        setVerifiedBanks(dbRows.map((b) => ({ ...b, _source: 'db' })));
        setVerifiedBanksLoaded(true);
        return;
      }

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
            phone: b.contactNo || b.mobile || b.phone || '',
            _source: 'json',
          }))
        );
        setVerifiedBanksLoaded(true);
      }
    } catch (err) {
      console.error('Error loading verified banks:', err);
    } finally {
      setVerifiedBanksLoading(false);
    }
  }, [verifiedBanksLoaded, verifiedBanksLoading]);

  // Fetch accepted donors reliability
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

      if (!error && data) {
        const map = {};
        data.forEach((row) => {
          if (row?.user_id) map[row.user_id] = row.reliability_score;
        });
        setReliabilityByDonor(map);
      }
    } catch (err) {
      console.error('Error fetching donor reliability:', err);
    }
  }, []);

  // Fetch requests from Supabase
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
            responded_at,
            users:donor_id ( name, phone )
          )
        `)
        .eq('requester_id', user.id)
        .order('created_at', { ascending: false });

      if (error) throw error;
      const list = data || [];
      setRequests(list);

      await fetchReliabilityForMatches(list);
    } catch (err) {
      console.error('Error fetching requests:', err);
    } finally {
      setLoading(false);
    }
  }, [user, fetchReliabilityForMatches]);

  useEffect(() => {
    if (user) {
      fetchRequests();
    }
  }, [user, fetchRequests]);

  // Unified selector to sync selection with URL and tabs
  const selectRequisition = useCallback((id, targetTab = null) => {
    setSelectedRequestId(id);
    if (targetTab) {
      setFilterTab(targetTab);
    }
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (id) {
        next.set('req', id);
      } else {
        next.delete('req');
      }
      return next;
    }, { replace: true });
    setMobileView('dossier');
  }, [setSearchParams]);

  // Filtered requests list
  const filteredRequests = useMemo(() => {
    let list = requests;
    if (filterTab === 'active') {
      list = list.filter((r) => r.status === 'open' || r.status === 'matched');
    } else if (filterTab === 'fulfilled') {
      list = list.filter((r) => r.status === 'fulfilled');
    }

    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      list = list.filter((r) => {
        const parsed = parseNoteDestination(r.note);
        return (
          r.blood_group?.toLowerCase().includes(q) ||
          parsed.destName?.toLowerCase().includes(q) ||
          parsed.destCity?.toLowerCase().includes(q) ||
          r.urgency_level?.toLowerCase().includes(q)
        );
      });
    }

    return list;
  }, [requests, filterTab, searchQuery]);

  // Operational Counts
  const counts = useMemo(() => {
    const active = requests.filter((r) => r.status === 'open' || r.status === 'matched').length;
    const fulfilled = requests.filter((r) => r.status === 'fulfilled').length;
    let standbyDonors = 0;
    requests.forEach((r) => {
      if (r.status === 'matched' || r.status === 'open') {
        standbyDonors += (r.matches || []).filter((m) => m.response_status === 'accepted').length;
      }
    });
    const criticalInFlight = requests.filter(
      (r) => (r.status === 'open' || r.status === 'matched') && r.urgency_level === 'critical'
    ).length;

    return { all: requests.length, active, fulfilled, standbyDonors, criticalInFlight };
  }, [requests]);

  // Critical in-flight request for emergency callout
  const criticalAlert = useMemo(() => {
    return requests.find(
      (r) => (r.status === 'open' || r.status === 'matched') && r.urgency_level === 'critical'
    );
  }, [requests]);

  // Currently selected request object
  const activeRecord = useMemo(() => {
    if (!selectedRequestId || requests.length === 0) return null;
    return requests.find((r) => r.id === selectedRequestId) || requests[0];
  }, [requests, selectedRequestId]);

  const activeParsed = useMemo(() => {
    if (!activeRecord) return null;
    return parseNoteDestination(activeRecord.note);
  }, [activeRecord]);

  const acceptedMatches = useMemo(() => {
    if (!activeRecord) return [];
    return (activeRecord.matches || []).filter((m) => m.response_status === 'accepted');
  }, [activeRecord]);

  // Selection synchronization with filtered requests and URL parameter
  useEffect(() => {
    if (loading) return;
    if (requests.length === 0) {
      setSelectedRequestId(null);
      return;
    }

    // 1. Check if urlReqId matches an existing request
    if (urlReqId && requests.some((r) => r.id === urlReqId)) {
      if (selectedRequestId !== urlReqId) {
        setSelectedRequestId(urlReqId);
      }
      return;
    }

    // 2. If currently selected request is present in filteredRequests, maintain it
    if (selectedRequestId && filteredRequests.some((r) => r.id === selectedRequestId)) {
      return;
    }

    // 3. If currently selected request is not in filtered list, advance to first visible
    if (filteredRequests.length > 0) {
      const nextId = filteredRequests[0].id;
      setSelectedRequestId(nextId);
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        next.set('req', nextId);
        return next;
      }, { replace: true });
    } else {
      // If filtered list is empty, fall back to first active or list[0]
      const active = requests.find((r) => r.status === 'open' || r.status === 'matched');
      const fallbackId = active ? active.id : requests[0].id;
      setSelectedRequestId(fallbackId);
    }
  }, [requests, filteredRequests, loading, urlReqId, selectedRequestId, setSearchParams]);

  // Verified picker results - ONLY verified DB rows with valid UUIDs
  const pickerResults = useMemo(() => {
    if (verifiedBanks.length === 0) return [];
    // Restrict strictly to database facilities with valid UUIDs
    const validDbBanks = verifiedBanks.filter((b) => b._source === 'db');
    const q = bbQuery.trim().toLowerCase();
    if (!q) {
      const targetCity = (form.dest_city || userProfile?.city || '').toLowerCase();
      if (targetCity) {
        const inCity = validDbBanks.filter((b) => (b.city || '').toLowerCase() === targetCity).slice(0, 10);
        if (inCity.length > 0) return inCity;
      }
      return validDbBanks.slice(0, 10);
    }
    return validDbBanks
      .filter((b) => {
        const name = (b.name || '').toLowerCase();
        const city = (b.city || '').toLowerCase();
        const district = (b.district || '').toLowerCase();
        return name.includes(q) || city.includes(q) || district.includes(q);
      })
      .slice(0, 10);
  }, [bbQuery, verifiedBanks, form.dest_city, userProfile?.city]);

  // Submit Blood Requisition (Stage 2)
  const handleSubmitRequisition = async (e) => {
    e.preventDefault();
    setFormError('');

    if (!form.blood_group) {
      setFormError('Target blood group is required.');
      return;
    }
    if (!form.units || parseInt(form.units, 10) < 1) {
      setFormError('At least 1 unit must be requested.');
      return;
    }
    if (!form.urgency) {
      setFormError('Clinical urgency level is required.');
      return;
    }
    if (!form.dest_blood_bank_id) {
      setFormError('Please select a destination hospital / blood bank.');
      return;
    }
    if (form.dest_source === 'json') {
      setFormError('Selected facility does not have a verified database record. Please select a verified hospital.');
      return;
    }

    setSubmitting(true);
    try {
      const destPrefix = `[BloodBank: ${form.dest_blood_bank_name} | ${form.dest_city}${
        form.dest_state ? ', ' + form.dest_state : ''
      }]`;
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

      toast.success('Emergency blood requisition broadcasted successfully!');
      setForm(EMPTY_FORM);
      setBbQuery('');
      setShowRequisitionModal(false);
      setReqModalStage(1);

      if (newId) selectRequisition(newId, 'active');
      await fetchRequests();
    } catch (err) {
      console.error('Error creating request:', err);
      setFormError(err.message || 'Failed to submit requisition.');
    } finally {
      setSubmitting(false);
    }
  };

  // Outcome Action
  const handleOutcome = async (requestId, donorId, outcome) => {
    setOutcomeLoading({ requestId, donorId, outcome });
    try {
      const { error } = await supabase.rpc('mark_donation_outcome', {
        p_request_id: requestId,
        p_donor_id: donorId,
        p_outcome: outcome,
      });
      if (error) throw error;
      toast.success(
        outcome === 'completed'
          ? 'Donation verified and requisition fulfilled!'
          : 'Donor marked no-show. Re-matching initiated.'
      );
      await fetchRequests();
    } catch (err) {
      console.error('Outcome error:', err);
      toast.error('Failed to record outcome: ' + err.message);
    } finally {
      setOutcomeLoading(null);
    }
  };

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col justify-between selection:bg-[var(--color-primary)] selection:text-white">
        <div>
          <Navbar />

          {/* ═══════════════════════════════════════════════════════════════════ */}
          {/* MODERN REQUISITION CONSOLE HEADER                                   */}
          {/* ═══════════════════════════════════════════════════════════════════ */}
          <section className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 md:py-8">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                
                {/* Hospital / Requester Identity */}
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-mono uppercase tracking-[0.16em] text-[var(--color-primary)] font-bold">
                      Patient Blood Requisition Console
                    </span>
                    <span className="text-[var(--text-muted)] text-xs hidden sm:inline">•</span>
                    <Badge variant="subtle" size="xs">
                      {userProfile?.city || 'Regional Center'}
                    </Badge>
                  </div>

                  <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[var(--text-primary)]">
                    {userProfile?.name || 'Authorized Medical Requester'}
                  </h1>

                  <p className="text-xs text-[var(--text-secondary)]">
                    Manage patient emergency blood requisitions, track volunteer donor dispatches, and verify collections.
                  </p>
                </div>

                {/* Primary Action Buttons */}
                <div className="flex flex-wrap items-center gap-3 self-start lg:self-auto">
                  <Link
                    to="/directory"
                    className="px-3.5 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-secondary)] text-xs font-semibold text-[var(--text-primary)] transition-colors flex items-center gap-1.5 shadow-xs"
                  >
                    <span>🔍</span>
                    <span>Search Blood Stock</span>
                  </Link>

                  <Button
                    variant="secondary"
                    size="sm"
                    className="text-xs font-semibold py-2 px-3.5"
                    onClick={() => setShowEditModal(true)}
                  >
                    Profile
                  </Button>

                  <Button
                    variant="primary"
                    size="sm"
                    className="text-xs font-bold py-2 px-4 shadow-xs"
                    onClick={() => {
                      setShowRequisitionModal(true);
                      setReqModalStage(1);
                      loadVerifiedBanks();
                    }}
                  >
                    + Create Blood Request
                  </Button>
                </div>

              </div>

              {/* Quick Operational Metrics Row */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-6 pt-5 border-t border-[var(--border-subtle)]">
                <div className="p-3.5 rounded-xl bg-[var(--bg-surface-secondary)]/50 border border-[var(--border-subtle)]">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)] font-bold">
                    In-Flight Requests
                  </div>
                  <div className="mt-1 flex items-baseline gap-2">
                    <span className="text-2xl font-extrabold font-mono text-[var(--color-primary)]">
                      {counts.active}
                    </span>
                    <span className="text-[11px] text-[var(--text-muted)]">awaiting delivery</span>
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-[var(--bg-surface-secondary)]/50 border border-[var(--border-subtle)]">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)] font-bold">
                    Standby Donors
                  </div>
                  <div className="mt-1 flex items-baseline gap-2">
                    <span className="text-2xl font-extrabold font-mono text-emerald-600 dark:text-emerald-400">
                      {counts.standbyDonors}
                    </span>
                    <span className="text-[11px] text-[var(--text-muted)]">matched volunteers</span>
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-[var(--bg-surface-secondary)]/50 border border-[var(--border-subtle)]">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)] font-bold">
                    Fulfilled Transfusions
                  </div>
                  <div className="mt-1 flex items-baseline gap-2">
                    <span className="text-2xl font-extrabold font-mono text-[var(--text-primary)]">
                      {counts.fulfilled}
                    </span>
                    <span className="text-[11px] text-[var(--text-muted)]">verified records</span>
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-[var(--bg-surface-secondary)]/50 border border-[var(--border-subtle)]">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)] font-bold">
                    Total Logged
                  </div>
                  <div className="mt-1 flex items-baseline gap-2">
                    <span className="text-2xl font-extrabold font-mono text-[var(--text-primary)]">
                      {counts.all}
                    </span>
                    <span className="text-[11px] text-[var(--text-muted)]">all requisitions</span>
                  </div>
                </div>
              </div>

            </div>
          </section>

          {/* ═══════════════════════════════════════════════════════════════════ */}
          {/* URGENT EMERGENCY ALERT CALLOUT (IF IN-FLIGHT CRITICAL EXISTS)        */}
          {/* ═══════════════════════════════════════════════════════════════════ */}
          {criticalAlert && (
            <div className="bg-red-500/10 border-b border-red-500/30 px-4 sm:px-6 py-3">
              <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-red-600 animate-ping" />
                  <span className="font-bold text-red-700 dark:text-red-400 uppercase tracking-wider">
                    Critical Emergency In Progress:
                  </span>
                  <span className="text-[var(--text-primary)]">
                    {criticalAlert.blood_group} ({criticalAlert.units_required} Units) at{' '}
                    <strong>{parseNoteDestination(criticalAlert.note).destName || 'Hospital Unit'}</strong>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    selectRequisition(criticalAlert.id, 'active');
                  }}
                  className="font-bold text-red-700 dark:text-red-400 hover:underline cursor-pointer"
                >
                  View Active Dossier →
                </button>
              </div>
            </div>
          )}

          {/* Mobile Tab Switcher */}
          <div className="sm:hidden flex border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-bold">
            <button
              type="button"
              onClick={() => setMobileView('queue')}
              className={`flex-1 py-3 text-center border-b-2 ${
                mobileView === 'queue'
                  ? 'border-[var(--color-primary)] text-[var(--color-primary)]'
                  : 'border-transparent text-[var(--text-muted)]'
              }`}
            >
              Requisition Queue ({filteredRequests.length})
            </button>
            <button
              type="button"
              onClick={() => setMobileView('dossier')}
              className={`flex-1 py-3 text-center border-b-2 ${
                mobileView === 'dossier'
                  ? 'border-[var(--color-primary)] text-[var(--color-primary)]'
                  : 'border-transparent text-[var(--text-muted)]'
              }`}
            >
              Dossier {activeRecord ? `(${activeRecord.blood_group})` : ''}
            </button>
          </div>

          {/* ═══════════════════════════════════════════════════════════════════ */}
          {/* MAIN SPLIT-PANE CONSOLE WORKFLOW                                    */}
          {/* ═══════════════════════════════════════════════════════════════════ */}
          <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              
              {/* ───────────────────────────────────────────────────────────── */}
              {/* LEFT PANE: REQUISITION QUEUE & SEARCH (5 Columns)             */}
              {/* ───────────────────────────────────────────────────────────── */}
              <section className={`lg:col-span-5 space-y-4 ${mobileView === 'dossier' ? 'hidden lg:block' : 'block'}`}>
                
                {/* Search & Filter Controls */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-[var(--text-muted)]">
                      Requisition Queue ({filteredRequests.length})
                    </h2>
                    <span className="text-[11px] text-[var(--text-muted)] font-mono">
                      Real-time Sync
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="relative flex-1">
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Filter by blood group, hospital or city…"
                        className="w-full pl-8 pr-3 py-1.5 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-lg text-xs text-[var(--text-primary)] placeholder-[var(--text-muted)] outline-none focus:border-[var(--color-primary)]"
                      />
                      <span className="absolute left-2.5 top-2 text-[var(--text-muted)] text-xs">🔍</span>
                    </div>

                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        className="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] font-bold cursor-pointer"
                      >
                        ✕
                      </button>
                    )}
                  </div>

                  {/* Filter Pills */}
                  <div className="flex items-center gap-1.5 text-xs font-semibold">
                    <button
                      type="button"
                      onClick={() => setFilterTab('all')}
                      className={`px-3 py-1 rounded-md transition-colors cursor-pointer ${
                        filterTab === 'all'
                          ? 'bg-[var(--color-primary)] text-white shadow-xs'
                          : 'bg-[var(--bg-surface-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      All ({counts.all})
                    </button>
                    <button
                      type="button"
                      onClick={() => setFilterTab('active')}
                      className={`px-3 py-1 rounded-md transition-colors flex items-center gap-1.5 cursor-pointer ${
                        filterTab === 'active'
                          ? 'bg-[var(--color-primary)] text-white shadow-xs'
                          : 'bg-[var(--bg-surface-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <span>Active</span>
                      <span className="font-mono text-[10px]">({counts.active})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setFilterTab('fulfilled')}
                      className={`px-3 py-1 rounded-md transition-colors cursor-pointer ${
                        filterTab === 'fulfilled'
                          ? 'bg-[var(--color-primary)] text-white shadow-xs'
                          : 'bg-[var(--bg-surface-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      Fulfilled ({counts.fulfilled})
                    </button>
                  </div>
                </div>

                {/* Queue List Container */}
                <div className="border border-[var(--border-subtle)] rounded-2xl bg-[var(--bg-surface)] divide-y divide-[var(--border-subtle)] overflow-hidden shadow-xs">
                  {loading ? (
                    <div className="p-8 text-center text-xs text-[var(--text-muted)] font-mono animate-pulse">
                      Synchronizing active requisitions…
                    </div>
                  ) : filteredRequests.length === 0 ? (
                    <div className="p-8 text-center space-y-3">
                      <div className="w-10 h-10 rounded-xl bg-[var(--bg-surface-secondary)] text-[var(--text-muted)] flex items-center justify-center mx-auto text-lg">
                        📋
                      </div>
                      <p className="text-xs font-bold text-[var(--text-primary)]">
                        {searchQuery
                          ? 'No requisitions matched search'
                          : filterTab === 'active'
                          ? 'No in-flight blood requests'
                          : filterTab === 'fulfilled'
                          ? 'No fulfilled records in archive'
                          : 'Queue is currently empty'}
                      </p>
                      <p className="text-[11px] text-[var(--text-muted)] max-w-xs mx-auto">
                        Broadcast a patient blood requisition to alert regional blood banks and voluntary donors.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setShowRequisitionModal(true);
                          setReqModalStage(1);
                          loadVerifiedBanks();
                        }}
                        className="inline-block text-xs font-bold text-[var(--color-primary)] hover:underline pt-1 cursor-pointer"
                      >
                        + Create Blood Request
                      </button>
                    </div>
                  ) : (
                    filteredRequests.map((req) => {
                      const parsed = parseNoteDestination(req.note);
                      const isSelected = activeRecord?.id === req.id;
                      const acceptedCount = (req.matches || []).filter((m) => m.response_status === 'accepted').length;
                      const urgency = URGENCY_STYLES[req.urgency_level] || URGENCY_STYLES.normal;
                      const status = STATUS_CONFIG[req.status] || STATUS_CONFIG.open;

                      return (
                        <div
                          key={req.id}
                          onClick={() => {
                            selectRequisition(req.id);
                          }}
                          className={`p-4 cursor-pointer transition-all flex items-start justify-between gap-3 border-l-4 ${
                            isSelected
                              ? 'bg-red-500/[0.04] border-l-[var(--color-primary)]'
                              : 'border-l-transparent hover:bg-[var(--bg-surface-secondary)]/50'
                          }`}
                        >
                          {/* Left: Blood Group Box & Info */}
                          <div className="flex items-start gap-3 min-w-0">
                            <div className="w-11 h-11 rounded-xl bg-red-600/10 border border-red-600/20 text-red-600 dark:text-red-400 flex flex-col items-center justify-center font-mono font-bold shrink-0">
                              <span className="text-base leading-none">{req.blood_group}</span>
                              <span className="text-[9px] text-[var(--text-muted)] font-normal mt-0.5">
                                {req.units_required}U
                              </span>
                            </div>

                            <div className="min-w-0">
                              <h3 className="text-xs sm:text-sm font-bold text-[var(--text-primary)] truncate">
                                {parsed.destName || 'Regional Medical Facility'}
                              </h3>

                              <p className="text-[11px] text-[var(--text-secondary)] truncate mt-0.5">
                                {[parsed.destCity, parsed.destState].filter(Boolean).join(', ') || 'Facility'} ·{' '}
                                <span className="font-mono text-[var(--text-muted)]">
                                  {new Date(req.created_at).toLocaleDateString('en-IN', {
                                    day: 'numeric',
                                    month: 'short',
                                  })}
                                </span>
                              </p>

                              {acceptedCount > 0 && req.status !== 'fulfilled' && (
                                <div className="mt-1.5 inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20">
                                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                  <span>{acceptedCount} Donor{acceptedCount !== 1 ? 's' : ''} Standby</span>
                                </div>
                              )}
                            </div>
                          </div>

                          {/* Right: Urgency & Status Tags */}
                          <div className="flex flex-col items-end gap-1.5 shrink-0">
                            <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${urgency.tagClass}`}>
                              {urgency.label}
                            </span>
                            <span className="text-[10px] font-semibold text-[var(--text-muted)] flex items-center gap-1">
                              <span className={`w-1.5 h-1.5 rounded-full ${status.indicatorClass}`} />
                              <span>{status.label}</span>
                            </span>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Queue Summary Callout */}
                <div className="p-3.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)] flex items-center justify-between shadow-xs">
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-emerald-500" />
                    <span>Donor Dispatch Engine</span>
                  </div>
                  <Link to="/directory" className="font-bold text-[var(--color-primary)] hover:underline">
                    Find Blood Stock Backup →
                  </Link>
                </div>

              </section>

              {/* ───────────────────────────────────────────────────────────── */}
              {/* RIGHT PANE: PATIENT REQUISITION DOSSIER (7 Columns)           */}
              {/* ───────────────────────────────────────────────────────────── */}
              <section className={`lg:col-span-7 space-y-4 lg:sticky lg:top-6 lg:self-start ${mobileView === 'queue' ? 'hidden lg:block' : 'block'}`}>
                
                {/* Mobile Back to Queue Button */}
                <div className="lg:hidden pb-1">
                  <button
                    type="button"
                    onClick={() => setMobileView('queue')}
                    className="text-xs font-bold text-[var(--color-primary)] flex items-center gap-1 cursor-pointer py-1"
                  >
                    ← Back to Requisition Queue
                  </button>
                </div>

                {loading ? (
                  <div className="border border-[var(--border-subtle)] rounded-2xl bg-[var(--bg-surface)] p-8 text-center shadow-xs">
                    <div className="animate-pulse space-y-4 max-w-md mx-auto">
                      <div className="h-6 bg-[var(--bg-surface-secondary)] rounded-md w-1/2 mx-auto" />
                      <div className="h-20 bg-[var(--bg-surface-secondary)] rounded-xl" />
                      <div className="h-28 bg-[var(--bg-surface-secondary)] rounded-xl" />
                    </div>
                    <p className="text-xs text-[var(--text-muted)] font-mono mt-4">
                      Loading requisition dossier…
                    </p>
                  </div>
                ) : activeRecord ? (
                  <div className="border border-[var(--border-subtle)] rounded-2xl bg-[var(--bg-surface)] overflow-hidden shadow-xs divide-y divide-[var(--border-subtle)]">
                    
                    {/* Dossier Header */}
                    <div className="p-5 sm:p-6 bg-[var(--bg-surface-secondary)]/40 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-mono uppercase tracking-[0.16em] text-[var(--color-primary)] font-bold">
                            PATIENT REQUISITION RECORD
                          </span>
                          <span className="text-xs text-[var(--text-muted)] font-mono">
                            #{activeRecord.id.slice(0, 8).toUpperCase()}
                          </span>
                        </div>
                        <div className="text-xs text-[var(--text-muted)] mt-1">
                          Logged on {new Date(activeRecord.created_at).toLocaleString('en-IN', {
                            dateStyle: 'medium',
                            timeStyle: 'short',
                          })}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className={`text-xs font-bold px-2.5 py-1 rounded-full uppercase tracking-wider ${
                          (URGENCY_STYLES[activeRecord.urgency_level] || URGENCY_STYLES.normal).tagClass
                        }`}>
                          {(URGENCY_STYLES[activeRecord.urgency_level] || URGENCY_STYLES.normal).label} Urgency
                        </span>

                        <Badge variant={(STATUS_CONFIG[activeRecord.status] || STATUS_CONFIG.open).badgeVariant} size="sm">
                          {(STATUS_CONFIG[activeRecord.status] || STATUS_CONFIG.open).label}
                        </Badge>
                      </div>
                    </div>

                    {/* Blood Requirement & Clinical Facility */}
                    <div className="p-5 sm:p-6 space-y-6">
                      
                      {/* Blood Component Requirement Box */}
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-2xl bg-[var(--bg-surface-secondary)]/50 border border-[var(--border-subtle)]">
                        <div>
                          <span className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)] font-bold">
                            REQUIRED BLOOD PRODUCT
                          </span>
                          <div className="flex items-baseline gap-2 mt-1">
                            <span className="font-mono text-3xl sm:text-4xl font-black text-red-600 dark:text-red-500">
                              {activeRecord.blood_group}
                            </span>
                            <span className="text-base sm:text-lg font-bold text-[var(--text-primary)]">
                              · {activeRecord.units_required} Unit{activeRecord.units_required !== 1 ? 's' : ''} (Whole Blood / PRC)
                            </span>
                          </div>
                        </div>

                        <div className="text-xs text-[var(--text-secondary)] sm:text-right border-t sm:border-t-0 pt-2 sm:pt-0 border-[var(--border-subtle)]">
                          <div className="font-bold text-[var(--text-primary)]">
                            {activeRecord.status === 'open'
                              ? 'Broadcasting to Donors'
                              : activeRecord.status === 'matched'
                              ? 'Donor Standby Confirmed'
                              : activeRecord.status === 'fulfilled'
                              ? 'Transfusion Completed'
                              : 'Requisition Cancelled'}
                          </div>
                          <div className="text-[11px] text-[var(--text-muted)] mt-0.5 max-w-xs">
                            {(STATUS_CONFIG[activeRecord.status] || STATUS_CONFIG.open).description}
                          </div>
                        </div>
                      </div>

                      {/* Designated Transfusion Facility */}
                      <div className="space-y-1.5">
                        <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)] font-bold">
                          Designated Transfusion Facility
                        </div>
                        <div className="text-base font-bold text-[var(--text-primary)]">
                          {activeParsed?.destName || 'Hospital Blood Bank Unit'}
                        </div>
                        <div className="text-xs text-[var(--text-secondary)] flex items-center gap-1.5">
                          <span>📍</span>
                          <span>{[activeParsed?.destCity, activeParsed?.destState].filter(Boolean).join(', ') || 'Regional Facility'}</span>
                        </div>

                        {activeParsed?.clinicalNote && (
                          <div className="mt-3 p-3.5 rounded-xl bg-[var(--bg-surface-secondary)] border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)]">
                            <span className="font-bold text-[var(--text-primary)]">Clinical Note: </span>
                            "{activeParsed.clinicalNote}"
                          </div>
                        )}
                      </div>

                      {/* Coordination Status Stepper */}
                      <div className="pt-2">
                        <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)] font-bold mb-3">
                          Requisition Fulfillment Pipeline
                        </div>
                        {activeRecord.status === 'cancelled' ? (
                          <div className="p-3.5 rounded-xl border border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-400 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                            <div className="flex items-center gap-2 font-bold">
                              <span className="w-2.5 h-2.5 rounded-full bg-red-500" />
                              <span>Requisition Terminated (Cancelled)</span>
                            </div>
                            <span className="text-[11px] font-mono text-red-600/90 dark:text-red-400/90">
                              Historical record · Closed prior to transfusion
                            </span>
                          </div>
                        ) : (
                          <div className="grid grid-cols-3 gap-2 text-xs">
                            <div className="p-2.5 rounded-xl border text-center font-bold bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-400">
                              <div>1. Broadcasted</div>
                              <div className="text-[10px] font-normal font-mono opacity-80 mt-0.5">
                                {new Date(activeRecord.created_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                              </div>
                            </div>
                            <div
                              className={`p-2.5 rounded-xl border text-center font-bold ${
                                activeRecord.status === 'matched' || activeRecord.status === 'fulfilled'
                                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-400'
                                  : 'bg-[var(--bg-surface-secondary)] border-[var(--border-subtle)] text-[var(--text-muted)]'
                              }`}
                            >
                              <div>2. Donor Standby</div>
                              <div className="text-[10px] font-normal font-mono opacity-80 mt-0.5">
                                {acceptedMatches.length > 0
                                  ? `${acceptedMatches.length} Standby`
                                  : activeRecord.status === 'matched'
                                  ? 'Matched'
                                  : 'Awaiting Match'}
                              </div>
                            </div>
                            <div
                              className={`p-2.5 rounded-xl border text-center font-bold ${
                                activeRecord.status === 'fulfilled'
                                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-400'
                                  : 'bg-[var(--bg-surface-secondary)] border-[var(--border-subtle)] text-[var(--text-muted)]'
                              }`}
                            >
                              <div>3. Collected</div>
                              <div className="text-[10px] font-normal font-mono opacity-80 mt-0.5">
                                {activeRecord.status === 'fulfilled' ? 'Verified' : 'Pending'}
                              </div>
                            </div>
                          </div>
                        )}
                      </div>

                    </div>

                    {/* Matched Donors Section (Supported by Existing Database) */}
                    <div className="p-5 sm:p-6 space-y-4 bg-[var(--bg-surface-secondary)]/20">
                      <div className="flex items-center justify-between">
                        <div className="text-xs font-bold uppercase tracking-wider text-[var(--text-primary)] flex items-center gap-2">
                          <span className={`w-2 h-2 rounded-full ${acceptedMatches.length > 0 ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                          <span>Matched Donors on Standby ({acceptedMatches.length})</span>
                        </div>
                        <span className="text-[11px] text-[var(--text-muted)]">
                          Coordinate collection on arrival
                        </span>
                      </div>

                      {acceptedMatches.length === 0 ? (
                        <div className="p-5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)] space-y-2">
                          {activeRecord.status === 'open' ? (
                            <>
                              <p>
                                Active broadcast in progress for <strong className="text-[var(--text-primary)]">{activeRecord.blood_group}</strong>. The instant a voluntary donor accepts this requisition, their verified contact details and reliability score will appear here.
                              </p>
                              <div className="pt-2 flex items-center gap-2">
                                <Link
                                  to="/directory"
                                  className="text-[var(--color-primary)] font-bold hover:underline"
                                >
                                  Search alternative blood banks for backup stock →
                                </Link>
                              </div>
                            </>
                          ) : (
                            <p className="text-[var(--text-muted)]">No active donor standby records for this requisition.</p>
                          )}
                        </div>
                      ) : (
                        <div className="space-y-3">
                          {acceptedMatches.map((m) => {
                            const rel = getReliabilityBadge(reliabilityByDonor[m.donor_id]);
                            return (
                              <div
                                key={m.id}
                                className="p-4 rounded-xl bg-[var(--bg-surface)] border border-emerald-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs"
                              >
                                <div className="space-y-1">
                                  <div className="flex items-center gap-2">
                                    <span className="font-bold text-sm text-[var(--text-primary)]">
                                      {m.users?.name || 'Voluntary Donor'}
                                    </span>
                                    <Badge variant={rel.variant} size="xs">
                                      {rel.text} ({rel.score}/100)
                                    </Badge>
                                    {m.match_score != null && (
                                      <span className="text-[10px] font-mono text-emerald-700 dark:text-emerald-400 font-bold">
                                        {m.match_score}% Match
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-xs text-[var(--text-secondary)] font-mono">
                                    Direct Phone Line:{' '}
                                    <a
                                      href={`tel:${m.users?.phone}`}
                                      className="font-bold text-[var(--text-primary)] underline hover:text-[var(--color-primary)]"
                                    >
                                      {m.users?.phone || 'Coordinate via Hospital Coordinator'}
                                    </a>
                                  </div>
                                </div>

                                {activeRecord.status === 'matched' && (
                                  <div className="flex items-center gap-2 self-end sm:self-auto">
                                    <Button
                                      variant="success"
                                      size="sm"
                                      disabled={!!outcomeLoading}
                                      onClick={() =>
                                        setConfirmOutcome({
                                          requestId: activeRecord.id,
                                          donorId: m.donor_id,
                                          donorName: m.users?.name || 'the donor',
                                          outcome: 'completed',
                                        })
                                      }
                                      className="text-xs py-1.5 px-3 font-bold"
                                    >
                                      ✓ Confirm Donated
                                    </Button>
                                    <Button
                                      variant="secondary"
                                      size="sm"
                                      disabled={!!outcomeLoading}
                                      onClick={() =>
                                        setConfirmOutcome({
                                          requestId: activeRecord.id,
                                          donorId: m.donor_id,
                                          donorName: m.users?.name || 'the donor',
                                          outcome: 'no_show',
                                        })
                                      }
                                      className="text-xs py-1.5 px-2.5 text-red-600 dark:text-red-400"
                                    >
                                      No-Show
                                    </Button>
                                  </div>
                                )}
                                {activeRecord.status === 'cancelled' && (
                                  <span className="text-[11px] font-mono text-[var(--text-muted)] italic">
                                    Requisition cancelled — matching closed
                                  </span>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Dossier Footer Actions */}
                    <div className="p-4 sm:p-5 bg-[var(--bg-surface)] flex items-center justify-between gap-3 text-xs">
                      <Link
                        to="/directory"
                        className="text-[var(--text-secondary)] hover:text-[var(--color-primary)] font-semibold flex items-center gap-1.5"
                      >
                        <span>🏥</span>
                        <span>Search Blood Bank Directory for Alternatives</span>
                      </Link>
                    </div>

                  </div>
                ) : (
                  <div className="border border-dashed border-[var(--border-medium)] rounded-2xl p-12 text-center bg-[var(--bg-surface)] shadow-xs">
                    <p className="text-xs text-[var(--text-muted)] font-mono">
                      Select a requisition from the queue to inspect coordination details.
                    </p>
                  </div>
                )}

              </section>

            </div>
          </main>
        </div>

        {/* ═══════════════════════════════════════════════════════════════════ */}
        {/* TWO-STAGE REQUISITION MODAL                                          */}
        {/* ═══════════════════════════════════════════════════════════════════ */}
        <Modal
          isOpen={showRequisitionModal}
          onClose={() => {
            if (!submitting) setShowRequisitionModal(false);
          }}
          title={
            reqModalStage === 1
              ? 'Stage 1: Check Regional Blood Bank Stocks'
              : 'Stage 2: Emergency Volunteer Donor Requisition'
          }
          description={
            reqModalStage === 1
              ? 'Check availability at certified facilities and call facility direct lines before escalating to an emergency volunteer donor dispatch.'
              : 'Broadcast an emergency requisition across registered voluntary donors in this city matching patient blood requirements.'
          }
          size="lg"
        >
          {reqModalStage === 1 ? (
            <div className="space-y-4">
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
                    Target Blood Group
                  </label>
                  <select
                    value={stage1BloodGroup}
                    onChange={(e) => setStage1BloodGroup(e.target.value)}
                    className="w-full px-3 py-2 bg-[var(--bg-surface)] border border-[var(--border-medium)] rounded-lg text-xs font-bold text-[var(--text-primary)]"
                  >
                    <option value="">Select blood group</option>
                    {BLOOD_GROUPS.map((bg) => (
                      <option key={bg} value={bg}>{bg}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
                    Facility City / District
                  </label>
                  <input
                    type="text"
                    value={stage1City}
                    onChange={(e) => setStage1City(e.target.value)}
                    placeholder="e.g. Pune, Mumbai, Delhi…"
                    className="w-full px-3 py-2 bg-[var(--bg-surface)] border border-[var(--border-medium)] rounded-lg text-xs font-semibold text-[var(--text-primary)]"
                  />
                </div>
              </div>

              {/* Blood Bank Live Stock Results Preview */}
              <div className="border border-[var(--border-subtle)] rounded-xl p-3 max-h-64 overflow-y-auto divide-y divide-[var(--border-subtle)] bg-[var(--bg-surface-secondary)]/40 text-xs">
                {stage1StockLoading ? (
                  <div className="py-6 text-center space-y-2">
                    <p className="text-[var(--text-muted)] font-mono animate-pulse">
                      Querying live regional stock feeds for {stage1BloodGroup}…
                    </p>
                  </div>
                ) : !stage1BloodGroup ? (
                  <div className="py-6 px-4 text-center space-y-2 bg-[var(--bg-surface)] rounded-lg border border-[var(--border-subtle)]">
                    <div className="text-xl">🩸</div>
                    <p className="font-bold text-[var(--text-primary)]">Please select patient blood group</p>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      Stock feeds are group-specific. Select a blood group above to check verified inventory in {stage1City || 'your facility area'}.
                    </p>
                  </div>
                ) : !stage1City ? (
                  <p className="text-center py-6 text-[var(--text-muted)]">
                    Enter patient's facility city / district to check real-time availability.
                  </p>
                ) : stage1Stock.length === 0 ? (
                  <div className="text-center py-6 space-y-1">
                    <p className="font-bold text-[var(--text-primary)]">No indexed blood banks found for "{stage1City}".</p>
                    <p className="text-[11px] text-[var(--text-muted)]">Proceed directly to volunteer donor broadcast below.</p>
                  </div>
                ) : (
                  stage1Stock.slice(0, 10).map((b) => {
                    const phone = b.phone;
                    const compEntries = Object.entries(b.byComponent || {});
                    const freshness = getStockFreshness(b.lastUpdated);

                    return (
                      <div key={b.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-[var(--text-primary)] truncate">{b.name}</span>
                            {b.verified && (
                              <Badge variant="success" size="xs">
                                Verified
                              </Badge>
                            )}
                          </div>
                          <div className="text-[11px] text-[var(--text-muted)] truncate">
                            {b.address || b.city}
                          </div>

                          {/* Live Stock Units & Component Breakdown */}
                          <div className="pt-1 flex flex-wrap items-center gap-1.5">
                            {b.totalUnits > 0 ? (
                              <>
                                {freshness.isStale ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/30 font-mono">
                                    ⚠️ {b.totalUnits} Units Reported ({stage1BloodGroup}) · STALE DATA ({freshness.ageDays}d old)
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20 font-mono">
                                    ✓ {b.totalUnits} Units Available ({stage1BloodGroup})
                                  </span>
                                )}
                                {compEntries.length > 0 && (
                                  <span className="text-[10px] text-[var(--text-secondary)] font-mono">
                                    [{compEntries.map(([comp, u]) => `${comp}: ${u}U`).join(', ')}]
                                  </span>
                                )}
                              </>
                            ) : b.hasStockRecord ? (
                              freshness.isStale ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-500/10 text-slate-700 dark:text-slate-400 border border-slate-500/20 font-mono">
                                  0 Units Reported · STALE RECORD ({freshness.ageDays}d old)
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/20 font-mono">
                                  0 Units Available (Confirmed)
                                </span>
                              )
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--bg-surface)] text-[var(--text-muted)] border border-[var(--border-subtle)]">
                                Electronic feed unavailable · Call direct
                              </span>
                            )}

                            {freshness.dateStr && (
                              <span className={`text-[10px] ${freshness.isStale ? 'text-amber-600 dark:text-amber-400 font-medium' : 'text-[var(--text-muted)]'}`}>
                                · {freshness.isStale ? `Stale: ${freshness.dateStr}` : `Updated ${freshness.dateStr}`}
                              </span>
                            )}
                          </div>

                          {freshness.isStale && b.hasStockRecord && (
                            <p className="text-[10px] text-amber-700 dark:text-amber-400 italic">
                              Warning: Stock data is older than 7 days. Verify availability directly with hospital before dispatch.
                            </p>
                          )}
                        </div>

                        {phone && (
                          <a
                            href={`tel:${phone}`}
                            className="shrink-0 self-start sm:self-center px-3 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-medium)] text-xs font-mono font-bold text-[var(--text-primary)] hover:border-[var(--color-primary)] flex items-center gap-1.5 shadow-xs"
                          >
                            <span>📞</span>
                            <span>{phone}</span>
                          </a>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-[var(--border-subtle)]">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setShowRequisitionModal(false)}
                >
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  disabled={!stage1BloodGroup}
                  onClick={() => {
                    if (!stage1BloodGroup) return;
                    setForm((prev) => ({
                      ...prev,
                      blood_group: stage1BloodGroup,
                      dest_city: stage1City || prev.dest_city,
                    }));
                    if (stage1City) {
                      setBbQuery(stage1City);
                    }
                    setReqModalStage(2);
                  }}
                  className="font-bold text-xs"
                >
                  Units Unavailable — Escalate to Voluntary Donors →
                </Button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmitRequisition} className="space-y-4">
              {formError && (
                <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-600 dark:text-red-400 font-medium">
                  ⚠ {formError}
                </div>
              )}

              <div className="grid sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
                    Blood Group *
                  </label>
                  <select
                    value={form.blood_group}
                    onChange={(e) => setForm({ ...form, blood_group: e.target.value })}
                    className="w-full px-3 py-2 bg-[var(--bg-surface)] border border-[var(--border-medium)] rounded-lg text-xs font-bold text-[var(--text-primary)]"
                  >
                    <option value="">Select</option>
                    {BLOOD_GROUPS.map((bg) => (
                      <option key={bg} value={bg}>{bg}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
                    Units Needed *
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="20"
                    value={form.units}
                    onChange={(e) => setForm({ ...form, units: e.target.value })}
                    className="w-full px-3 py-2 bg-[var(--bg-surface)] border border-[var(--border-medium)] rounded-lg text-xs font-bold text-[var(--text-primary)]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
                    Urgency Level *
                  </label>
                  <select
                    value={form.urgency}
                    onChange={(e) => setForm({ ...form, urgency: e.target.value })}
                    className="w-full px-3 py-2 bg-[var(--bg-surface)] border border-[var(--border-medium)] rounded-lg text-xs font-bold text-[var(--text-primary)] capitalize"
                  >
                    <option value="">Select</option>
                    {URGENCY_OPTIONS.map((u) => (
                      <option key={u} value={u} className="capitalize">{u}</option>
                    ))}
                  </select>
                </div>

                {/* Facility Picker */}
                <div className="sm:col-span-3 relative">
                  <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
                    Destination Transfusion Hospital / Center *
                  </label>

                  {form.dest_blood_bank_id ? (
                    <div className="p-3 rounded-lg border border-[var(--color-primary)]/40 bg-[var(--bg-surface-secondary)] flex items-center justify-between text-xs">
                      <div>
                        <div className="font-bold text-[var(--text-primary)]">{form.dest_blood_bank_name}</div>
                        <div className="text-[11px] text-[var(--text-muted)]">
                          {form.dest_city}{form.dest_state ? `, ${form.dest_state}` : ''}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setForm({
                            ...form,
                            dest_blood_bank_id: '',
                            dest_blood_bank_name: '',
                            dest_city: '',
                            dest_state: '',
                            dest_source: '',
                          });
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
                        placeholder="Type hospital or city name to select verified facility…"
                        className="w-full px-3 py-2 bg-[var(--bg-surface)] border border-[var(--border-medium)] rounded-lg text-xs font-semibold text-[var(--text-primary)]"
                      />

                      {bbPickerOpen && (
                        <div className="absolute z-20 left-0 right-0 mt-1 max-h-48 overflow-y-auto bg-[var(--bg-surface)] border border-[var(--border-medium)] rounded-lg shadow-lg text-xs divide-y divide-[var(--border-subtle)]">
                          {pickerResults.length === 0 ? (
                            <p className="p-3 text-[var(--text-muted)]">No verified facility found.</p>
                          ) : (
                            pickerResults.map((b) => (
                              <button
                                key={b.id}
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
                                className="w-full text-left p-2.5 hover:bg-[var(--bg-surface-secondary)] cursor-pointer"
                              >
                                <div className="font-bold text-[var(--text-primary)] truncate">{b.name}</div>
                                <div className="text-[10px] text-[var(--text-muted)] truncate">
                                  {[b.city, b.state].filter(Boolean).join(', ')}
                                </div>
                              </button>
                            ))
                          )}
                        </div>
                      )}
                    </>
                  )}
                </div>

                {/* Clinical Notes */}
                <div className="sm:col-span-3">
                  <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-1">
                    Clinical Indication / Bed / Ward Details (Optional)
                  </label>
                  <textarea
                    rows="2"
                    value={form.note}
                    onChange={(e) => setForm({ ...form, note: e.target.value })}
                    placeholder="e.g. ICU Bed 4 emergency replacement for scheduled bypass."
                    className="w-full px-3 py-2 bg-[var(--bg-surface)] border border-[var(--border-medium)] rounded-lg text-xs font-medium text-[var(--text-primary)]"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-[var(--border-subtle)]">
                <button
                  type="button"
                  onClick={() => setReqModalStage(1)}
                  className="text-xs font-bold text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  ← Back to Facilities
                </button>

                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setShowRequisitionModal(false)}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    loading={submitting}
                    className="font-bold text-xs"
                  >
                    Broadcast Requisition
                  </Button>
                </div>
              </div>
            </form>
          )}
        </Modal>

        {/* ═══════════════════════════════════════════════════════════════════ */}
        {/* CONFIRMATION DIALOGS                                                */}
        {/* ═══════════════════════════════════════════════════════════════════ */}
        <Modal
          isOpen={!!confirmOutcome}
          onClose={() => {
            if (!outcomeLoading) setConfirmOutcome(null);
          }}
          title={
            confirmOutcome?.outcome === 'completed'
              ? 'Confirm Donation Transfusion?'
              : 'Mark Donor No-Show?'
          }
          description={
            confirmOutcome?.outcome === 'completed'
              ? `Confirming this donation closes the requisition as fulfilled and credits ${confirmOutcome?.donorName}'s verified service record.`
              : `Marking ${confirmOutcome?.donorName} as absent keeps this requisition in the active queue for other voluntary donors.`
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
                  await handleOutcome(confirmOutcome.requestId, confirmOutcome.donorId, confirmOutcome.outcome);
                  setConfirmOutcome(null);
                }}
              >
                {confirmOutcome?.outcome === 'completed' ? 'Confirm Collection' : 'Confirm No-Show'}
              </Button>
            </>
          }
        />

        <ProfileEditModal
          isOpen={showEditModal}
          onClose={() => setShowEditModal(false)}
          userProfile={userProfile}
          onProfileUpdated={async () => {
            await Promise.all([fetchRequests(), refreshProfile?.()]);
          }}
        />

        {/* Clean Footer */}
        <footer className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] py-4 text-center text-xs text-[var(--text-muted)]">
          LifeLink Blood Operations System · Requisition Coordination Portal
        </footer>

      </div>
    </ErrorBoundary>
  );
};

export default RequesterDashboardPage;
