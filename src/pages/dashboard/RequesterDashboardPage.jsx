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
import { supabase } from '../../lib/supabaseClient';
import { REQUEST_COMPONENTS } from '../../utils/bloodCompatibility';
import {
  STATUS_CONFIG,
  URGENCY_STYLES,
  EMPTY_FORM,
  parseNoteDestination,
  formatComponentLabel,
} from '../../components/dashboard/requester/requesterHelpers';
import { RequisitionDossier } from '../../components/dashboard/requester/RequisitionDossier';
import { RequisitionModal } from '../../components/dashboard/requester/RequisitionModal';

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
  const [reqModalStage, setReqModalStage] = useState(1);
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

  // Live stock query for Stage 1
  const fetchStage1Stock = useCallback(async (city, bg) => {
    if (!city || !city.trim() || !bg) {
      setStage1Stock([]);
      return;
    }
    setStage1StockLoading(true);
    try {
      const qCity = city.trim();
      const qLower = qCity.toLowerCase();
      const CITY_ALIAS_MAP = {
        bangalore: ['bangalore', 'bengaluru'],
        bengaluru: ['bengaluru', 'bangalore'],
        gurgaon: ['gurgaon', 'gurugram'],
        gurugram: ['gurugram', 'gurgaon'],
        allahabad: ['allahabad', 'prayagraj'],
        prayagraj: ['prayagraj', 'allahabad'],
        kolkata: ['kolkata', 'calcutta'],
        calcutta: ['calcutta', 'kolkata'],
        chennai: ['chennai', 'madras'],
        madras: ['madras', 'chennai'],
        mysore: ['mysore', 'mysuru'],
        mysuru: ['mysuru', 'mysore'],
        mangalore: ['mangalore', 'mangaluru'],
        mangaluru: ['mangaluru', 'mangalore'],
        hubli: ['hubli', 'hubballi'],
        hubballi: ['hubballi', 'hubli'],
        belgaum: ['belgaum', 'belagavi'],
        belagavi: ['belagavi', 'belgaum'],
        pondicherry: ['pondicherry', 'puducherry'],
        puducherry: ['puducherry', 'pondicherry'],
        trivandrum: ['trivandrum', 'thiruvananthapuram'],
        thiruvananthapuram: ['thiruvananthapuram', 'trivandrum'],
        cochin: ['cochin', 'kochi', 'ernakulam'],
        kochi: ['kochi', 'cochin', 'ernakulam'],
        vizag: ['vizag', 'visakhapatnam'],
        visakhapatnam: ['visakhapatnam', 'vizag'],
        vadodara: ['vadodara', 'baroda'],
        baroda: ['baroda', 'vadodara'],
        pimpri: ['pimpri', 'pimpri-chinchwad', 'pune'],
        'pimpri-chinchwad': ['pimpri-chinchwad', 'pimpri', 'pune'],
      };
      const terms = CITY_ALIAS_MAP[qLower] || [qCity];
      const orClauses = terms.flatMap((t) => [`city.ilike.%${t}%`, `district.ilike.%${t}%`]).join(',');

      const dbBanks = [];
      let bOffset = 0;
      while (true) {
        const { data: chunk, error: bbError } = await supabase
          .from('blood_banks')
          .select('id, name, city, district, state, phone, address, verified')
          .or(orClauses)
          .not('name', 'eq', '-, -')
          .range(bOffset, bOffset + 999);
        if (bbError) throw bbError;
        if (!chunk || chunk.length === 0) break;
        dbBanks.push(...chunk);
        if (chunk.length < 1000) break;
        bOffset += 1000;
      }

      if (dbBanks.length === 0) {
        setStage1Stock([]);
        return;
      }

      const bankIds = dbBanks.map((b) => b.id);
      const srcMap = {};
      for (let i = 0; i < bankIds.length; i += 200) {
        const { data: mappings } = await supabase
          .from('stock_bank_mapping')
          .select('blood_bank_id, source_bank_id')
          .in('blood_bank_id', bankIds.slice(i, i + 200));
        (mappings || []).forEach((m) => {
          srcMap[m.source_bank_id] = m.blood_bank_id;
        });
      }

      const sourceIds = Object.keys(srcMap);
      const stagingRows = [];
      for (let i = 0; i < sourceIds.length; i += 80) {
        const chunkIds = sourceIds.slice(i, i + 80);
        let sOffset = 0;
        while (true) {
          const { data: stgData, error: stgErr } = await supabase
            .from('blood_stock_import_staging')
            .select('bank_id, component, blood_group_canonical, stock_count, last_updated')
            .in('bank_id', chunkIds)
            .eq('blood_group_canonical', bg)
            .range(sOffset, sOffset + 999);
          if (stgErr || !stgData || stgData.length === 0) break;
          stagingRows.push(...stgData);
          if (stgData.length < 1000) break;
          sOffset += 1000;
        }
      }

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

      aggregated.sort((a, b) => b.totalUnits - a.totalUnits);
      setStage1Stock(aggregated);
    } catch (err) {
      console.error('Error querying Stage 1 stock:', err);
      setStage1Stock([]);
    } finally {
      setStage1StockLoading(false);
    }
  }, []);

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
      const PAGE_SIZE = 1000;
      const allRows = [];
      let offset = 0;
      while (true) {
        const { data: dbRows, error } = await supabase
          .from('blood_banks')
          .select('id, name, state, district, city, address, phone, verified')
          .eq('verified', true)
          .not('name', 'eq', '-, -')
          .order('name', { ascending: true })
          .range(offset, offset + PAGE_SIZE - 1);
        if (error) throw error;
        if (!dbRows || dbRows.length === 0) break;
        allRows.push(...dbRows);
        if (dbRows.length < PAGE_SIZE) break;
        offset += PAGE_SIZE;
      }

      const cleanedRows = allRows.filter((b) => b.name && !/^[-,\s]*$/.test(b.name));
      if (cleanedRows.length > 0) {
        setVerifiedBanks(cleanedRows.map((b) => ({ ...b, _source: 'db' })));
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

  // Fetch requests from Supabase (gracefully supports pre-migration DBs lacking `component` column)
  const fetchRequests = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const buildQuery = (withComponent) =>
        supabase
          .from('requests')
          .select(`
            id, blood_group, ${withComponent ? 'component, ' : ''}units_required, urgency_level, status, note, created_at,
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

      let { data, error } = await buildQuery(true);
      if (error && (error.code === '42703' || String(error.message || '').includes('component'))) {
        const fallbackRes = await buildQuery(false);
        data = fallbackRes.data;
        error = fallbackRes.error;
      }

      if (error) throw error;
      const list = (data || []).map((r) => ({
        ...r,
        component: r.component || REQUEST_COMPONENTS.WHOLE_BLOOD,
      }));
      setRequests(list);
      setLoading(false);
      fetchReliabilityForMatches(list);
    } catch (err) {
      console.error('Error fetching requests:', err);
      setLoading(false);
    }
  }, [user, fetchReliabilityForMatches]);

  useEffect(() => {
    if (user) {
      fetchRequests();
    }
  }, [user, fetchRequests]);

  const selectRequisition = useCallback(
    (id, targetTab = null) => {
      setSelectedRequestId(id);
      if (targetTab) {
        setFilterTab(targetTab);
      }
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (id) next.set('req', id);
          else next.delete('req');
          return next;
        },
        { replace: true }
      );
      setMobileView('dossier');
    },
    [setSearchParams]
  );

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
          formatComponentLabel(r.component).toLowerCase().includes(q) ||
          parsed.destName?.toLowerCase().includes(q) ||
          parsed.destCity?.toLowerCase().includes(q) ||
          r.urgency_level?.toLowerCase().includes(q)
        );
      });
    }

    return list;
  }, [requests, filterTab, searchQuery]);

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

  const criticalAlert = useMemo(() => {
    return requests.find(
      (r) => (r.status === 'open' || r.status === 'matched') && r.urgency_level === 'critical'
    );
  }, [requests]);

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

  useEffect(() => {
    if (loading) return;
    if (requests.length === 0) {
      setSelectedRequestId(null);
      return;
    }

    if (urlReqId && requests.some((r) => r.id === urlReqId)) {
      if (selectedRequestId !== urlReqId) {
        setSelectedRequestId(urlReqId);
      }
      return;
    }

    if (selectedRequestId && filteredRequests.some((r) => r.id === selectedRequestId)) {
      return;
    }

    if (filteredRequests.length > 0) {
      const nextId = filteredRequests[0].id;
      setSelectedRequestId(nextId);
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set('req', nextId);
          return next;
        },
        { replace: true }
      );
    } else {
      const active = requests.find((r) => r.status === 'open' || r.status === 'matched');
      const fallbackId = active ? active.id : requests[0].id;
      setSelectedRequestId(fallbackId);
    }
  }, [requests, filteredRequests, loading, urlReqId, selectedRequestId, setSearchParams]);

  const pickerResults = useMemo(() => {
    if (verifiedBanks.length === 0) return [];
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
      const selectedComponent = form.component || REQUEST_COMPONENTS.WHOLE_BLOOD;

      let { data: newId, error } = await supabase.rpc('create_blood_request', {
        p_blood_group: form.blood_group,
        p_units: parseInt(form.units, 10),
        p_urgency: form.urgency,
        p_hospital_id: form.dest_blood_bank_id,
        p_note: composedNote,
        p_component: selectedComponent,
      });

      // Safe fallback ONLY for whole_blood if the live DB migration has not been applied yet
      if (
        error &&
        selectedComponent === REQUEST_COMPONENTS.WHOLE_BLOOD &&
        (error.code === 'PGRST202' || String(error.message || '').includes('p_component'))
      ) {
        const legacyRes = await supabase.rpc('create_blood_request', {
          p_blood_group: form.blood_group,
          p_units: parseInt(form.units, 10),
          p_urgency: form.urgency,
          p_hospital_id: form.dest_blood_bank_id,
          p_note: composedNote,
        });
        newId = legacyRes.data;
        error = legacyRes.error;
      }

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
          ? 'Donation verified and requisition fulfilled'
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

          {/* Header Hero */}
          <section className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 md:py-8">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-medium text-[var(--color-primary)]">
                      Patient blood requisition console
                    </span>
                    <span className="text-[var(--text-muted)] text-xs hidden sm:inline">·</span>
                    <Badge variant="subtle" size="xs">
                      {userProfile?.city || 'Regional Center'}
                    </Badge>
                  </div>

                  <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
                    {userProfile?.name || 'Authorized Medical Requester'}
                  </h1>

                  <p className="text-xs text-[var(--text-secondary)]">
                    Manage patient emergency blood requisitions, track volunteer donor dispatches, and verify collections.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3 self-start lg:self-auto">
                  <Link
                    to="/directory"
                    className="min-h-[36px] px-3.5 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-secondary)] text-xs font-medium text-[var(--text-primary)] transition-colors flex items-center gap-1.5"
                  >
                    <svg className="w-4 h-4 text-[var(--text-secondary)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
                    <span>Search blood stock</span>
                  </Link>

                  <Button
                    variant="secondary"
                    size="sm"
                    className="min-h-[36px] text-xs font-medium py-2 px-3.5"
                    onClick={() => setShowEditModal(true)}
                  >
                    Profile
                  </Button>

                  <Button
                    variant="primary"
                    size="sm"
                    className="min-h-[36px] text-xs font-medium py-2 px-4"
                    onClick={() => {
                      setShowRequisitionModal(true);
                      setReqModalStage(1);
                      loadVerifiedBanks();
                    }}
                  >
                    Create blood request
                  </Button>
                </div>
              </div>

              {/* Operational Metrics */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-6 pt-5 border-t border-[var(--border-subtle)]">
                <div className="p-4 rounded-xl bg-[var(--bg-surface-secondary)]/50 border border-[var(--border-subtle)]">
                  <div className="text-xs text-[var(--text-muted)] font-medium">In-flight requests</div>
                  <div className="mt-1.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                    <span className="text-2xl font-semibold font-mono tabular-nums text-[var(--color-primary)]">
                      {counts.active}
                    </span>
                    <span className="text-xs text-[var(--text-muted)]">awaiting delivery</span>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-[var(--bg-surface-secondary)]/50 border border-[var(--border-subtle)]">
                  <div className="text-xs text-[var(--text-muted)] font-medium">Standby donors</div>
                  <div className="mt-1.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                    <span className="text-2xl font-semibold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                      {counts.standbyDonors}
                    </span>
                    <span className="text-xs text-[var(--text-muted)]">matched volunteers</span>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-[var(--bg-surface-secondary)]/50 border border-[var(--border-subtle)]">
                  <div className="text-xs text-[var(--text-muted)] font-medium">Fulfilled transfusions</div>
                  <div className="mt-1.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                    <span className="text-2xl font-semibold font-mono tabular-nums text-[var(--text-primary)]">
                      {counts.fulfilled}
                    </span>
                    <span className="text-xs text-[var(--text-muted)]">verified records</span>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-[var(--bg-surface-secondary)]/50 border border-[var(--border-subtle)]">
                  <div className="text-xs text-[var(--text-muted)] font-medium">Total logged</div>
                  <div className="mt-1.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                    <span className="text-2xl font-semibold font-mono tabular-nums text-[var(--text-primary)]">
                      {counts.all}
                    </span>
                    <span className="text-xs text-[var(--text-muted)]">all requisitions</span>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {criticalAlert && (
            <div className="bg-red-500/10 border-b border-red-500/30 px-4 sm:px-6 py-3">
              <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2.5">
                  <span className="w-2 h-2 rounded-full bg-red-600 shrink-0" />
                  <span className="font-semibold text-red-700 dark:text-red-400">
                    Critical emergency in progress:
                  </span>
                  <span className="text-[var(--text-primary)] tabular-nums">
                    {criticalAlert.blood_group} ({criticalAlert.units_required} units · {formatComponentLabel(criticalAlert.component)}) at{' '}
                    <span className="font-medium">{parseNoteDestination(criticalAlert.note).destName || 'Hospital Unit'}</span>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => selectRequisition(criticalAlert.id, 'active')}
                  className="inline-flex items-center gap-1 font-medium text-red-700 dark:text-red-400 hover:underline cursor-pointer"
                >
                  <span>View active dossier</span>
                  <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>
                </button>
              </div>
            </div>
          )}

          {/* Mobile Tab Switcher */}
          <div className="sm:hidden flex border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-medium">
            <button
              type="button"
              onClick={() => setMobileView('queue')}
              className={`flex-1 py-3 text-center border-b-2 tabular-nums ${
                mobileView === 'queue'
                  ? 'border-[var(--color-primary)] text-[var(--color-primary)]'
                  : 'border-transparent text-[var(--text-muted)]'
              }`}
            >
              Requisition queue ({filteredRequests.length})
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

          <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left Pane: Requisition Queue */}
              <section className={`lg:col-span-5 space-y-4 ${mobileView === 'dossier' ? 'hidden lg:block' : 'block'}`}>
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-xs font-medium text-[var(--text-muted)] tabular-nums">
                      Requisition queue ({filteredRequests.length})
                    </h2>
                    <span className="text-xs text-[var(--text-muted)] font-mono">Real-time sync</span>
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="relative flex-1">
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Filter by blood group, hospital or city"
                        className="w-full pl-9 pr-8 py-2 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-lg text-xs text-[var(--text-primary)] placeholder-[var(--text-muted)] outline-none focus:border-[var(--color-primary)]"
                      />
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none flex items-center">
                        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
                      </span>
                      {searchQuery && (
                        <button
                          type="button"
                          onClick={() => setSearchQuery('')}
                          aria-label="Clear search"
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer flex items-center"
                        >
                          <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 text-xs font-medium">
                    <button
                      type="button"
                      onClick={() => setFilterTab('all')}
                      className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer tabular-nums ${
                        filterTab === 'all'
                          ? 'bg-[var(--color-primary)] text-white'
                          : 'bg-[var(--bg-surface-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      All ({counts.all})
                    </button>
                    <button
                      type="button"
                      onClick={() => setFilterTab('active')}
                      className={`px-3 py-1.5 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer tabular-nums ${
                        filterTab === 'active'
                          ? 'bg-[var(--color-primary)] text-white'
                          : 'bg-[var(--bg-surface-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <span>Active</span>
                      <span className="font-mono text-xs">({counts.active})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setFilterTab('fulfilled')}
                      className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer tabular-nums ${
                        filterTab === 'fulfilled'
                          ? 'bg-[var(--color-primary)] text-white'
                          : 'bg-[var(--bg-surface-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      Fulfilled ({counts.fulfilled})
                    </button>
                  </div>
                </div>

                <div className="border border-[var(--border-subtle)] rounded-xl bg-[var(--bg-surface)] divide-y divide-[var(--border-subtle)] overflow-hidden">
                  {loading ? (
                    <div className="p-8 text-center text-xs text-[var(--text-muted)] font-mono">
                      Synchronizing active requisitions…
                    </div>
                  ) : filteredRequests.length === 0 ? (
                    <div className="p-8 text-center space-y-3">
                      <div className="w-10 h-10 rounded-lg bg-[var(--bg-surface-secondary)] text-[var(--text-muted)] flex items-center justify-center mx-auto">
                        <svg className="w-4 h-4 text-[var(--text-muted)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect x="8" y="2" width="8" height="4" rx="1" ry="1"/></svg>
                      </div>
                      <p className="text-xs font-semibold text-[var(--text-primary)]">
                        {searchQuery
                          ? 'No requisitions matched search'
                          : filterTab === 'active'
                          ? 'No in-flight blood requests'
                          : filterTab === 'fulfilled'
                          ? 'No fulfilled records in archive'
                          : 'Queue is currently empty'}
                      </p>
                      <p className="text-xs text-[var(--text-muted)] max-w-xs mx-auto">
                        Broadcast a patient blood requisition to alert regional blood banks and voluntary donors.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setShowRequisitionModal(true);
                          setReqModalStage(1);
                          loadVerifiedBanks();
                        }}
                        className="inline-block text-xs font-medium text-[var(--color-primary)] hover:underline pt-1 cursor-pointer"
                      >
                        Create blood request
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
                          onClick={() => selectRequisition(req.id)}
                          className={`p-4 cursor-pointer transition-colors flex items-start justify-between gap-3 border-l-4 ${
                            isSelected
                              ? 'bg-red-500/[0.04] border-l-[var(--color-primary)]'
                              : 'border-l-transparent hover:bg-[var(--bg-surface-secondary)]/50'
                          }`}
                        >
                          <div className="flex items-start gap-3 min-w-0">
                            <div className="w-11 h-11 rounded-lg bg-red-600/10 border border-red-600/20 text-red-600 dark:text-red-400 flex flex-col items-center justify-center font-mono font-semibold shrink-0 tabular-nums">
                              <span className="text-sm leading-none">{req.blood_group}</span>
                              <span className="text-[11px] text-[var(--text-muted)] font-normal mt-0.5">
                                {req.units_required}U
                              </span>
                            </div>

                            <div className="min-w-0">
                              <h3 className="text-xs sm:text-sm font-semibold text-[var(--text-primary)] truncate">
                                {parsed.destName || 'Regional Medical Facility'}
                              </h3>

                              <p className="text-xs text-[var(--text-secondary)] truncate mt-0.5 tabular-nums">
                                {[parsed.destCity, parsed.destState].filter(Boolean).join(', ') || 'Facility'} ·{' '}
                                {formatComponentLabel(req.component)} ·{' '}
                                <span className="font-mono text-[var(--text-muted)]">
                                  {new Date(req.created_at).toLocaleDateString('en-IN', {
                                    day: 'numeric',
                                    month: 'short',
                                  })}
                                </span>
                              </p>

                              {acceptedCount > 0 && req.status !== 'fulfilled' && (
                                <div className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-md border border-emerald-500/20 tabular-nums">
                                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                  <span>{acceptedCount} donor{acceptedCount !== 1 ? 's' : ''} standby</span>
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="flex flex-col items-end gap-1.5 shrink-0">
                            <span className={`text-xs font-medium px-2 py-0.5 rounded-md ${urgency.tagClass}`}>
                              {urgency.label}
                            </span>
                            <span className="text-xs text-[var(--text-muted)] flex items-center gap-1.5">
                              <span className={`w-1.5 h-1.5 rounded-full ${status.indicatorClass}`} />
                              <span>{status.label}</span>
                            </span>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                <div className="p-4 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)] flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-emerald-500" />
                    <span>Donor dispatch engine</span>
                  </div>
                  <Link to="/directory" className="inline-flex items-center gap-1 font-medium text-[var(--color-primary)] hover:underline">
                    <span>Find blood stock backup</span>
                    <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>
                  </Link>
                </div>
              </section>

              {/* Right Pane: Patient Requisition Dossier */}
              <div className={`lg:col-span-7 lg:sticky lg:top-6 lg:self-start ${mobileView === 'queue' ? 'hidden lg:block' : 'block'}`}>
                <RequisitionDossier
                  loading={loading}
                  activeRecord={activeRecord}
                  activeParsed={activeParsed}
                  acceptedMatches={acceptedMatches}
                  reliabilityByDonor={reliabilityByDonor}
                  outcomeLoading={outcomeLoading}
                  onSetConfirmOutcome={setConfirmOutcome}
                  onBackToQueue={() => setMobileView('queue')}
                />
              </div>
            </div>
          </main>
        </div>

        <RequisitionModal
          isOpen={showRequisitionModal}
          onClose={() => {
            if (!submitting) setShowRequisitionModal(false);
          }}
          submitting={submitting}
          reqModalStage={reqModalStage}
          setReqModalStage={setReqModalStage}
          stage1BloodGroup={stage1BloodGroup}
          setStage1BloodGroup={setStage1BloodGroup}
          stage1City={stage1City}
          setStage1City={setStage1City}
          stage1Stock={stage1Stock}
          stage1StockLoading={stage1StockLoading}
          form={form}
          setForm={setForm}
          formError={formError}
          bbQuery={bbQuery}
          setBbQuery={setBbQuery}
          bbPickerOpen={bbPickerOpen}
          setBbPickerOpen={setBbPickerOpen}
          pickerResults={pickerResults}
          onSubmit={handleSubmitRequisition}
        />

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

        <footer className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] py-4 text-center text-xs text-[var(--text-muted)]">
          LifeLink Blood Operations System · Requisition Coordination Portal
        </footer>
      </div>
    </ErrorBoundary>
  );
};

export default RequesterDashboardPage;
