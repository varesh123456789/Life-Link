import { useState, useEffect, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Navbar } from '../../components/common/Navbar';
import { Button } from '../../components/common/Button';
import { Badge } from '../../components/common/Badge';
import { Modal } from '../../components/common/Modal';
import { ProfileEditModal } from '../../components/common/ProfileEditModal';
import { ErrorBoundary } from '../../components/common/ErrorBoundary';
import { getReliabilityBadge } from '../../utils/reliability';
import { COMPONENT_LABELS, REQUEST_COMPONENTS } from '../../utils/bloodCompatibility';
import { supabase } from '../../lib/supabaseClient';

// Helper to extract destination blood bank + clinical note from a request's note field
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

// Blood group compatibility information
const BLOOD_COMPATIBILITY = {
  'O-': { givesTo: 'All Blood Types (Universal Donor)', receivesFrom: 'O-' },
  'O+': { givesTo: 'O+, A+, B+, AB+', receivesFrom: 'O+, O-' },
  'A-': { givesTo: 'A-, A+, AB-, AB+', receivesFrom: 'A-, O-' },
  'A+': { givesTo: 'A+, AB+', receivesFrom: 'A+, A-, O+, O-' },
  'B-': { givesTo: 'B-, B+, AB-, AB+', receivesFrom: 'B-, O-' },
  'B+': { givesTo: 'B+, AB+', receivesFrom: 'B+, B-, O+, O-' },
  'AB-': { givesTo: 'AB-, AB+', receivesFrom: 'AB-, A-, B-, O-' },
  'AB+': { givesTo: 'AB+ only', receivesFrom: 'All Blood Types (Universal Recipient)' },
};

// Camp attendance status configuration
const CAMP_ATTENDANCE_CONFIG = {
  registered: {
    label: 'Registered',
    variant: 'info',
  },
  attended: {
    label: 'Attended',
    variant: 'success',
  },
  no_show: {
    label: 'No-Show',
    variant: 'danger',
  },
};

export const DonorDashboardPage = () => {
  const { userProfile, user, refreshProfile } = useAuth();
  const toast = useToast();
  const [donorProfile, setDonorProfile] = useState(null);
  const [notifPermission, setNotifPermission] = useState(() =>
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );
  const [pendingMatches, setPendingMatches] = useState([]);
  const [activeCommitments, setActiveCommitments] = useState([]);
  const [donationHistory, setDonationHistory] = useState([]);
  const [totalDonations, setTotalDonations] = useState(0);
  const [loading, setLoading] = useState(true);
  const [matchesLoading, setMatchesLoading] = useState(true);
  const [updatingAvailability, setUpdatingAvailability] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);

  // Match response states
  const [respondLoading, setRespondLoading] = useState(null);
  const [declineMatchId, setDeclineMatchId] = useState(null);

  // Camp registrations & upcoming community camps
  const [campRegistrations, setCampRegistrations] = useState([]);
  const [upcomingCamps, setUpcomingCamps] = useState([]);
  const [campRegLoading, setCampRegLoading] = useState(true);

  // Active sub-tab in lower section: 'history' | 'camps' | 'impact'
  const [activeTab, setActiveTab] = useState('history');

  // ── Fetch donor profile ───────────────────────────────────────────────────
  const fetchDonorProfile = useCallback(async () => {
    if (!user) return;
    try {
      const { data, error } = await supabase
        .from('donor_profiles')
        .select('*')
        .eq('user_id', user.id)
        .single();

      if (error && error.code !== 'PGRST116') throw error;
      setDonorProfile(data || null);
    } catch (error) {
      console.error('Error fetching donor profile:', error);
    } finally {
      setLoading(false);
    }
  }, [user]);

  // ── Fetch incoming matches & active commitments ───────────────────────────
  const fetchPendingMatches = useCallback(async () => {
    if (!user) return;
    setMatchesLoading(true);
    try {
      const buildMatchQuery = (withComponent) =>
        supabase
          .from('matches')
          .select(`
            id,
            match_score,
            response_status,
            responded_at,
            requests (
              id, blood_group, ${withComponent ? 'component, ' : ''}units_required, urgency_level, note, created_at, status
            )
          `)
          .eq('donor_id', user.id)
          .in('response_status', ['pending', 'accepted']);

      let { data, error } = await buildMatchQuery(true);
      if (error && (error.code === '42703' || String(error.message || '').includes('component'))) {
        const fallback = await buildMatchQuery(false);
        data = fallback.data;
        error = fallback.error;
      }

      if (error) throw error;

      const allMatches = (data || []).map((m) => ({
        ...m,
        requests: m.requests
          ? { ...m.requests, component: m.requests.component || REQUEST_COMPONENTS.WHOLE_BLOOD }
          : m.requests,
      }));
      // Requisitions that are open and pending response from this donor:
      const actionable = allMatches.filter(
        (m) => m.response_status === 'pending' && m.requests && m.requests.status === 'open'
      );
      // Confirmed commitments where this donor accepted and hospital coordination is in-flight:
      const commitments = allMatches.filter(
        (m) => m.response_status === 'accepted' && m.requests && m.requests.status === 'matched'
      );

      setPendingMatches(actionable);
      setActiveCommitments(commitments);
    } catch (error) {
      console.error('Error fetching matches:', error);
    } finally {
      setMatchesLoading(false);
    }
  }, [user]);

  // ── Fetch completed donation count and ledger ──────────────────────────────
  const fetchDonationsData = useCallback(async () => {
    if (!user) return;
    try {
      // 1. Total completed count
      const { count, error: countError } = await supabase
        .from('donations')
        .select('id', { count: 'exact', head: true })
        .eq('donor_id', user.id)
        .eq('completion_status', 'completed');

      if (!countError) {
        setTotalDonations(count ?? 0);
      }

      // 2. Individual donation records with linked request
      const { data: historyData, error: historyError } = await supabase
        .from('donations')
        .select(`
          id,
          completion_status,
          created_at,
          request_id,
          requests (
            id,
            blood_group,
            units_required,
            urgency_level,
            note
          )
        `)
        .eq('donor_id', user.id)
        .order('created_at', { ascending: false });

      if (!historyError && historyData) {
        setDonationHistory(historyData);
      }
    } catch (error) {
      console.error('Error fetching donations:', error);
    }
  }, [user]);

  // ── Fetch blood camp registrations & upcoming public camps ─────────────────
  const fetchCampData = useCallback(async () => {
    if (!user?.id) return;
    setCampRegLoading(true);
    try {
      // User's registrations
      const { data: regData, error: regError } = await supabase
        .from('camp_registrations')
        .select(`
          id, camp_id, attendance_status, registered_at,
          blood_camps (
            id, name, organization_name, date, start_time, end_time, city, address
          )
        `)
        .eq('donor_id', user.id)
        .order('registered_at', { ascending: false });

      if (!regError) {
        setCampRegistrations(regData || []);
      }

      // Upcoming community camps
      const todayStr = new Date().toISOString().split('T')[0];
      const { data: campsData, error: campsError } = await supabase
        .from('blood_camps')
        .select('id, name, organization_name, date, start_time, end_time, city, address')
        .eq('verified', true)
        .gte('date', todayStr)
        .order('date', { ascending: true })
        .limit(3);

      if (!campsError && campsData) {
        setUpcomingCamps(campsData);
      }
    } catch (err) {
      console.error('Camp data error:', err);
    } finally {
      setCampRegLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (user) {
      fetchDonorProfile();
      fetchPendingMatches();
      fetchDonationsData();
      fetchCampData();
    }
  }, [user, fetchDonorProfile, fetchPendingMatches, fetchDonationsData, fetchCampData]);

  // Real-time match alerts via Supabase Postgres Changes + optional browser notification
  useEffect(() => {
    if (!user?.id) return undefined;
    const channel = supabase
      .channel(`donor-matches-${user.id}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'matches',
          filter: `donor_id=eq.${user.id}`,
        },
        () => {
          toast.success('New emergency blood match alert received. Check your pending requisitions.');
          if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
            try {
              new Notification('LifeLink Emergency Match Alert', {
                body: 'A nearby hospital has an urgent compatible blood request awaiting your response.',
              });
            } catch {
              // Ignore browser notification constraints
            }
          }
          fetchPendingMatches();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user?.id, toast, fetchPendingMatches]);

  const requestDesktopAlerts = async () => {
    if (typeof Notification === 'undefined') return;
    try {
      const perm = await Notification.requestPermission();
      setNotifPermission(perm);
      if (perm === 'granted') {
        toast.success('Desktop emergency match alerts enabled.');
      }
    } catch {
      // Ignore permission rejection
    }
  };

  // ── Toggle Availability ───────────────────────────────────────────────────
  const toggleAvailability = async () => {
    if (!donorProfile) return;
    setUpdatingAvailability(true);
    const newAvailability = !donorProfile.availability;
    try {
      const { error } = await supabase
        .from('donor_profiles')
        .update({ availability: newAvailability })
        .eq('user_id', user.id);

      if (error) throw error;
      setDonorProfile((prev) => ({ ...prev, availability: newAvailability }));
    } catch (error) {
      console.error('Error updating availability:', error);
      alert('Failed to update availability: ' + error.message);
    } finally {
      setUpdatingAvailability(false);
    }
  };

  // ── Respond to match ──────────────────────────────────────────────────────
  const handleRespond = async (matchId, response) => {
    setRespondLoading({ matchId, response });
    try {
      const { error } = await supabase.rpc('respond_to_match', {
        p_match_id: matchId,
        p_response: response,
      });

      if (error) throw error;
    } catch (err) {
      console.error('Error responding to match:', err);
      const msg = err?.message || '';
      if (
        msg.includes('no longer open') ||
        msg.includes('already resolved') ||
        msg.includes('not actionable')
      ) {
        alert('This emergency requisition is no longer open or was already fulfilled by another voluntary donor. Refreshing your dispatch queue.');
      } else {
        alert('Failed to respond: ' + msg);
      }
    } finally {
      // Refresh pending queue & active commitments after both success and failure to clear stale cards
      await Promise.all([
        fetchPendingMatches(),
        fetchDonorProfile(),
        fetchDonationsData(),
        refreshProfile?.(),
      ]);
      setRespondLoading(null);
      setDeclineMatchId(null);
    }
  };

  // ── Clinical Eligibility Calculation ──────────────────────────────────────
  const eligibility = useMemo(() => {
    if (!donorProfile?.last_donation_date) {
      return {
        isEligible: true,
        statusText: 'Cleared for donation',
        badgeVariant: 'success',
        detail: 'No recent donation on record. You are clinically cleared for whole blood donation.',
        daysRemaining: 0,
        nextDateStr: null,
        percentCooldown: 100,
      };
    }

    const last = new Date(donorProfile.last_donation_date);
    const nextEligible = new Date(last);
    nextEligible.setDate(nextEligible.getDate() + 90);

    const today = new Date();
    const isReady = today >= nextEligible;

    if (isReady) {
      return {
        isEligible: true,
        statusText: 'Cleared for donation',
        badgeVariant: 'success',
        detail: `Last donation completed on ${last.toLocaleDateString('en-IN')}. The mandatory 90-day whole blood recovery window is satisfied.`,
        daysRemaining: 0,
        nextDateStr: null,
        percentCooldown: 100,
      };
    }

    const diffMs = nextEligible - today;
    const diffDays = Math.max(1, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
    const elapsedDays = Math.max(0, 90 - diffDays);
    const percentCooldown = Math.min(100, Math.round((elapsedDays / 90) * 100));

    return {
      isEligible: false,
      statusText: 'In recovery cooldown',
      badgeVariant: 'warning',
      detail: `Standard 90-day clinical recovery period in progress. Next eligible on ${nextEligible.toLocaleDateString('en-IN')} (${diffDays} day${diffDays !== 1 ? 's' : ''} remaining).`,
      daysRemaining: diffDays,
      nextDateStr: nextEligible.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }),
      percentCooldown,
    };
  }, [donorProfile?.last_donation_date]);

  // Profile completion score (strictly checks actionable profile fields)
  const profileCompletion = useMemo(() => {
    const checks = [
      Boolean(userProfile?.name),
      Boolean(userProfile?.phone),
      Boolean(userProfile?.city),
      Boolean(donorProfile?.blood_group),
    ];
    const completedCount = checks.filter(Boolean).length;
    return Math.round((completedCount / checks.length) * 100);
  }, [userProfile, donorProfile]);

  const reliabilityBadge = getReliabilityBadge(donorProfile?.reliability_score ?? 50);
  const compatibility = donorProfile?.blood_group ? BLOOD_COMPATIBILITY[donorProfile.blood_group] : null;

  if (loading) {
    return (
      <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
        <Navbar />
        <div className="flex flex-col items-center justify-center py-32 space-y-3">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-[var(--color-primary)]" />
          <p className="text-xs text-[var(--text-muted)] font-mono">Synchronizing donor profile…</p>
        </div>
      </div>
    );
  }

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col justify-between selection:bg-[var(--color-primary)] selection:text-white">
        <div>
          <Navbar />

          {/* ═══════════════════════════════════════════════════════════════════ */}
          {/* MODERN CLINICAL HEADER HERO                                         */}
          {/* ═══════════════════════════════════════════════════════════════════ */}
          <section className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
            <div className="max-w-content-fluid mx-auto px-4 sm:px-6 py-6 md:py-8">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                
                {/* User Identity & Medical Metadata */}
                <div className="flex items-start sm:items-center gap-4">
                  <div className="relative shrink-0">
                    <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl bg-red-600/10 border border-red-600/20 text-red-600 dark:text-red-400 flex items-center justify-center font-mono font-semibold text-2xl">
                      {donorProfile?.blood_group || '—'}
                    </div>
                    <span
                      className={`absolute -bottom-1 -right-1 w-4 h-4 rounded-full border-2 border-[var(--bg-surface)] ${
                        donorProfile?.availability ? 'bg-emerald-500' : 'bg-zinc-400'
                      }`}
                      title={donorProfile?.availability ? 'Dispatch Active' : 'Dispatch Paused'}
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-medium text-[var(--color-primary)]">
                        Voluntary donor registry
                      </span>
                      <span className="text-[var(--text-muted)] text-xs hidden sm:inline">·</span>
                      <Badge variant="subtle" size="xs">
                        {userProfile?.city || 'Regional Center'}
                      </Badge>
                      <Badge variant={reliabilityBadge.variant} size="xs" dot>
                        {reliabilityBadge.text}
                      </Badge>
                    </div>

                    <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
                      {userProfile?.name || 'Registered Voluntary Donor'}
                    </h1>

                    <p className="text-xs text-[var(--text-secondary)]">
                      {compatibility?.givesTo ? `Red cells (PRBC) can donate to: ${compatibility.givesTo} · Hospital performs final cross-match` : 'Standby for regional patient requisitions'}
                    </p>
                  </div>
                </div>

                {/* Quick Action Controls */}
                <div className="flex flex-wrap items-center gap-2.5 sm:self-auto self-stretch">
                  <Button
                    variant="secondary"
                    size="sm"
                    className="text-xs font-medium"
                    onClick={() => setShowEditModal(true)}
                  >
                    Clinical profile
                  </Button>

                  <Link
                    to="/pledge"
                    className="px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-secondary)] text-xs font-medium text-[var(--text-primary)] transition-colors flex items-center gap-1.5"
                  >
                    <svg className="w-4 h-4 text-[var(--text-secondary)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
                    <span>Donor pledge</span>
                  </Link>

                  <Link
                    to="/blood-camps"
                    className="px-3 py-1.5 rounded-lg bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white text-xs font-medium transition-colors flex items-center gap-1.5"
                  >
                    <span>Find camps</span>
                    <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>
                  </Link>
                </div>

              </div>

              {/* Profile Completion Bar (Quick Health Action) */}
              {profileCompletion < 100 && (
                <div className="mt-6 pt-4 border-t border-[var(--border-subtle)] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs bg-[var(--bg-surface-secondary)]/50 p-3.5 rounded-xl">
                  <div className="flex items-center gap-2.5">
                    <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />
                    <span className="text-[var(--text-secondary)] tabular-nums">
                      Profile is <strong className="font-semibold text-[var(--text-primary)]">{profileCompletion}% complete</strong>. Complete your clinical details for faster emergency match dispatch.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowEditModal(true)}
                    className="inline-flex items-center gap-1 font-medium text-[var(--color-primary)] hover:underline self-start sm:self-auto cursor-pointer"
                  >
                    <span>Complete profile</span>
                    <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>
                  </button>
                </div>
              )}

            </div>
          </section>

          <main className="max-w-content-fluid mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-8">

            {/* ═══════════════════════════════════════════════════════════════════ */}
            {/* ELIGIBILITY & AVAILABILITY BANNER (HIGH PRIORITY CLINICAL STRIP)    */}
            {/* ═══════════════════════════════════════════════════════════════════ */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-stretch">
              
              {/* Clinical Eligibility Card (8 cols) */}
              <div
                className={`md:col-span-8 p-5 rounded-xl border transition-colors flex flex-col justify-between ${
                  eligibility.isEligible
                    ? 'bg-emerald-500/[0.04] border-emerald-500/25'
                    : 'bg-amber-500/[0.04] border-amber-500/25'
                }`}
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`w-2 h-2 rounded-full ${
                          eligibility.isEligible ? 'bg-emerald-500' : 'bg-amber-500'
                        }`}
                      />
                      <span className="text-xs font-semibold text-[var(--text-primary)]">
                        {eligibility.statusText}
                      </span>
                    </div>

                    <Badge variant={eligibility.badgeVariant} size="xs">
                      {eligibility.isEligible ? 'Active Clinical Clearance' : 'Cooldown Window'}
                    </Badge>
                  </div>

                  <p className="text-xs text-[var(--text-secondary)] mt-2 leading-relaxed">
                    {eligibility.detail}
                  </p>
                </div>

                {/* Cooldown progress bar if in recovery */}
                {!eligibility.isEligible && (
                  <div className="mt-4 pt-3 border-t border-amber-500/15 space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-mono tabular-nums text-[var(--text-muted)]">
                      <span>Recovery progress</span>
                      <span className="font-semibold text-[var(--text-primary)]">
                        {eligibility.percentCooldown}% ({eligibility.daysRemaining} days left)
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-amber-500/20 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-amber-500 transition-[width] duration-300 rounded-full"
                        style={{ width: `${eligibility.percentCooldown}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Real-time Dispatch Availability Toggle (4 cols) */}
              <div className="md:col-span-4 p-5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-xs font-medium text-[var(--text-muted)]">
                      Emergency dispatch
                    </span>
                    <span
                      className={`inline-flex items-center gap-1.5 text-xs font-medium px-2 py-0.5 rounded-md ${
                        donorProfile?.availability
                          ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                          : 'bg-zinc-500/10 text-zinc-600 dark:text-zinc-400'
                      }`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${donorProfile?.availability ? 'bg-emerald-500' : 'bg-zinc-400'}`} />
                      {donorProfile?.availability ? 'Live beacon' : 'Standby'}
                    </span>
                  </div>

                  <div className="mt-2.5">
                    <div className="text-sm font-semibold text-[var(--text-primary)]">
                      {donorProfile?.availability ? 'Ready for emergency calls' : 'Notifications paused'}
                    </div>
                    <p className="text-xs text-[var(--text-muted)] mt-0.5">
                      {donorProfile?.availability
                        ? 'You are active in the regional dispatcher queue for matched patients.'
                        : 'Standby mode. You will not receive urgent emergency broadcast pings.'}
                    </p>
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between">
                  <span className="text-xs font-medium text-[var(--text-secondary)]">
                    Toggle availability
                  </span>
                  <button
                    type="button"
                    onClick={toggleAvailability}
                    disabled={updatingAvailability}
                    className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors cursor-pointer ${
                      donorProfile?.availability ? 'bg-emerald-600' : 'bg-[var(--border-medium)]'
                    } ${updatingAvailability ? 'opacity-50 cursor-not-allowed' : ''}`}
                    aria-label="Toggle donor availability"
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                        donorProfile?.availability ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>
              </div>

            </div>

            {/* ═══════════════════════════════════════════════════════════════════ */}
            {/* OPERATIONAL METRICS & IMPACT STATS TILES (GENUINE DATA ONLY)        */}
            {/* ═══════════════════════════════════════════════════════════════════ */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              
              {/* Tile 1: Blood Group & Antigen */}
              <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-xl p-5 flex flex-col justify-between">
                <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
                  <span className="font-medium">Blood group</span>
                  <span className="font-mono text-xs">Confirmed</span>
                </div>
                <div className="my-2.5 flex items-baseline gap-2">
                  <span className="font-mono text-3xl sm:text-4xl font-semibold text-red-600 dark:text-red-500">
                    {donorProfile?.blood_group || '—'}
                  </span>
                </div>
                <div className="pt-2 border-t border-[var(--border-subtle)] text-xs text-[var(--text-muted)] truncate">
                  {compatibility?.receivesFrom ? `Receives: ${compatibility.receivesFrom}` : 'Clinical antigen group'}
                </div>
              </div>

              {/* Tile 2: Lifetime Completed Transfusions */}
              <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-xl p-5 flex flex-col justify-between">
                <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
                  <span className="font-medium text-emerald-700 dark:text-emerald-400">
                    Transfusions completed
                  </span>
                  <span className="font-mono text-xs">Verified</span>
                </div>
                <div className="my-2.5 flex items-baseline gap-2">
                  <span className="font-mono tabular-nums text-3xl sm:text-4xl font-semibold text-[var(--text-primary)]">
                    {totalDonations}
                  </span>
                  <span className="text-xs text-[var(--text-secondary)]">unit{totalDonations !== 1 ? 's' : ''} donated</span>
                </div>
                <div className="pt-2 border-t border-[var(--border-subtle)] text-xs text-[var(--text-muted)]">
                  Verified by hospital coordinator logs
                </div>
              </div>

              {/* Tile 3: Lives Touched (Clinical Estimate from Real Donations) */}
              <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-xl p-5 flex flex-col justify-between">
                <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
                  <span className="font-medium">Patient impact</span>
                  <span className="font-mono text-xs">Estimated</span>
                </div>
                <div className="my-2.5 flex items-baseline gap-2">
                  <span className="font-mono tabular-nums text-3xl sm:text-4xl font-semibold text-[var(--color-primary)]">
                    {totalDonations > 0 ? totalDonations * 3 : '3'}
                  </span>
                  <span className="text-xs text-[var(--text-secondary)]">
                    {totalDonations > 0 ? 'patients impacted' : 'lives per donation'}
                  </span>
                </div>
                <div className="pt-2 border-t border-[var(--border-subtle)] text-xs text-[var(--text-muted)]">
                  1 unit yields PRBC, platelets & plasma
                </div>
              </div>

              {/* Tile 4: Reliability Index & Badge */}
              <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-xl p-5 flex flex-col justify-between">
                <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
                  <span className="font-medium">Reliability score</span>
                  <Badge variant={reliabilityBadge.variant} size="xs">
                    {reliabilityBadge.text}
                  </Badge>
                </div>
                <div className="my-2.5 flex items-baseline gap-2">
                  <span className="font-mono tabular-nums text-3xl sm:text-4xl font-semibold text-[var(--text-primary)]">
                    {donorProfile?.reliability_score ?? 50}
                  </span>
                  <span className="text-xs text-[var(--text-muted)] font-mono">/ 100</span>
                </div>
                <div className="pt-2 border-t border-[var(--border-subtle)] text-xs text-[var(--text-muted)]">
                  Earned via prompt emergency responses
                </div>
              </div>

            </div>

            {/* ═══════════════════════════════════════════════════════════════════ */}
            {/* ACTIVE COMMITMENTS (CONFIRMED MATCHES IN-FLIGHT)                   */}
            {/* ═══════════════════════════════════════════════════════════════════ */}
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
                <div>
                  <h2 className="text-base sm:text-lg font-semibold text-[var(--text-primary)] tracking-tight flex items-center gap-2">
                    <span>Active commitments</span>
                    {activeCommitments.length > 0 && (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium tabular-nums bg-emerald-600 text-white">
                        {activeCommitments.length} in-flight
                      </span>
                    )}
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Emergency requisitions you have accepted awaiting hospital blood collection.
                  </p>
                </div>
                <span className="font-mono tabular-nums text-xs text-[var(--text-muted)]">
                  {activeCommitments.length} confirmed
                </span>
              </div>

              {matchesLoading ? (
                <div className="p-6 text-center text-xs text-[var(--text-muted)] font-mono bg-[var(--bg-surface)] rounded-xl border border-[var(--border-subtle)]">
                  Checking active commitments…
                </div>
              ) : activeCommitments.length === 0 ? (
                <div className="p-6 text-center bg-[var(--bg-surface)] rounded-xl border border-[var(--border-subtle)] space-y-1.5">
                  <p className="text-xs font-semibold text-[var(--text-primary)]">
                    No active commitments in-flight
                  </p>
                  <p className="text-xs text-[var(--text-muted)] max-w-md mx-auto">
                    When you accept an emergency match alert, the hospital location, patient blood group, and coordination details will appear here until donation collection is complete.
                  </p>
                </div>
              ) : (
                <div className="grid gap-4">
                  {activeCommitments.map((match) => {
                    const req = match.requests;
                    const parsed = parseNoteDestination(req?.note);
                    const isCritical = req?.urgency_level === 'critical';

                    return (
                      <div
                        key={match.id}
                        className="bg-[var(--bg-surface)] rounded-xl p-5 sm:p-6 space-y-4 border border-emerald-500/40 bg-emerald-500/[0.02]"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--border-subtle)]">
                          <div className="flex flex-wrap items-center gap-2.5">
                            <span className="font-mono text-lg font-semibold text-red-600 dark:text-red-500">
                              {req?.blood_group}
                            </span>
                            <span className="text-xs font-medium tabular-nums text-[var(--text-primary)]">
                              · {req?.units_required} Unit{req?.units_required !== 1 ? 's' : ''} Needed ({COMPONENT_LABELS[req?.component] || COMPONENT_LABELS[REQUEST_COMPONENTS.WHOLE_BLOOD]})
                            </span>

                            <Badge variant="success" size="xs" dot>
                              Match Confirmed · Standby
                            </Badge>

                            <span className={`text-xs font-medium px-2 py-0.5 rounded-md capitalize ${
                              isCritical
                                ? 'bg-red-500/15 text-red-600 dark:text-red-400 border border-red-500/30'
                                : req?.urgency_level === 'high'
                                ? 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30'
                                : 'bg-[var(--bg-surface-secondary)] text-[var(--text-secondary)] border border-[var(--border-subtle)]'
                            }`}>
                              {req?.urgency_level || 'Normal'} urgency
                            </span>
                          </div>

                          <span className="text-xs font-mono tabular-nums text-[var(--text-muted)]">
                            {match.responded_at
                              ? `Accepted ${new Date(match.responded_at).toLocaleString('en-IN', {
                                  dateStyle: 'medium',
                                  timeStyle: 'short',
                                })}`
                              : req?.created_at
                              ? new Date(req.created_at).toLocaleString('en-IN', {
                                  dateStyle: 'medium',
                                  timeStyle: 'short',
                                })
                              : 'In-flight'}
                          </span>
                        </div>

                        <div className="space-y-1.5">
                          <div className="text-base font-semibold text-[var(--text-primary)] flex items-center gap-2">
                            <svg className="w-4 h-4 text-[var(--color-primary)] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>
                            <span>{parsed.destName || 'Hospital Blood Transfusion Unit'}</span>
                          </div>
                          <div className="text-xs text-[var(--text-secondary)] flex items-center gap-1.5">
                            <svg className="w-4 h-4 text-[var(--text-muted)] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
                            <span>{[parsed.destCity, parsed.destState].filter(Boolean).join(', ') || 'Regional Facility'}</span>
                          </div>

                          {parsed.clinicalNote && (
                            <div className="mt-2 p-3 rounded-lg bg-[var(--bg-surface-secondary)] border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)]">
                              "{parsed.clinicalNote}"
                            </div>
                          )}
                        </div>

                        <div className="pt-3 border-t border-[var(--border-subtle)] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs bg-emerald-500/[0.05] -mx-5 -mb-5 sm:-mx-6 sm:-mb-6 p-4 rounded-b-xl border-t border-emerald-500/20">
                          <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-300 font-medium">
                            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>
                            <span>Hospital coordination active. The requester has your contact details and will coordinate physical collection.</span>
                          </div>
                          <div className="font-mono tabular-nums text-xs text-[var(--text-muted)] shrink-0">
                            Requisition ID: {req?.id?.slice(0, 8)}…
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* ═══════════════════════════════════════════════════════════════════ */}
            {/* PENDING EMERGENCY MATCH REQUESTS (CRITICAL WORKFLOW)                 */}
            {/* ═══════════════════════════════════════════════════════════════════ */}
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
                <div>
                  <h2 className="text-base sm:text-lg font-semibold text-[var(--text-primary)] tracking-tight flex items-center gap-2">
                    <span>Emergency patient requisitions</span>
                    {pendingMatches.length > 0 && (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium tabular-nums bg-red-600 text-white">
                        {pendingMatches.length} urgent
                      </span>
                    )}
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Real-time match alerts for compatible requisitions in your region ({donorProfile?.blood_group || 'Registered'}). Hospital performs final cross-matching.
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  {notifPermission === 'default' && (
                    <button
                      type="button"
                      onClick={requestDesktopAlerts}
                      className="text-xs font-medium text-[var(--color-primary)] hover:underline cursor-pointer"
                    >
                      Enable desktop alerts
                    </button>
                  )}
                  <span className="font-mono tabular-nums text-xs text-[var(--text-muted)]">
                    {pendingMatches.length} active alert{pendingMatches.length === 1 ? '' : 's'}
                  </span>
                </div>
              </div>

              {matchesLoading ? (
                <div className="p-8 text-center text-xs text-[var(--text-muted)] font-mono bg-[var(--bg-surface)] rounded-xl border border-[var(--border-subtle)]">
                  Checking emergency dispatch queue…
                </div>
              ) : pendingMatches.length === 0 ? (
                <div className="p-8 sm:p-10 text-center bg-[var(--bg-surface)] rounded-xl border border-[var(--border-subtle)] space-y-3">
                  <div className="w-12 h-12 rounded-xl bg-[var(--bg-surface-secondary)] text-[var(--text-muted)] mx-auto flex items-center justify-center">
                    <svg className="w-5 h-5 text-[var(--text-muted)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>
                  </div>
                  <div>
                    <h3 className="text-sm sm:text-base font-semibold text-[var(--text-primary)]">
                      No pending emergency requests
                    </h3>
                    <p className="text-xs text-[var(--text-secondary)] mt-1 max-w-md mx-auto">
                      There are currently no unmatched patient requisitions for <strong className="font-semibold text-[var(--text-primary)]">{donorProfile?.blood_group || 'your group'}</strong> in your region. Keep your availability active to receive immediate dispatch notifications.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="grid gap-4">
                  {pendingMatches.map((match) => {
                    const req = match.requests;
                    const parsed = parseNoteDestination(req?.note);
                    const isCritical = req?.urgency_level === 'critical';
                    const isActing = respondLoading?.matchId === match.id;

                    return (
                      <div
                        key={match.id}
                        className={`bg-[var(--bg-surface)] rounded-xl p-5 sm:p-6 space-y-4 ${
                          isCritical
                            ? 'border border-red-500/40 bg-red-500/[0.02]'
                            : 'border border-[var(--border-subtle)] hover:border-[var(--border-medium)]'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--border-subtle)]">
                          <div className="flex flex-wrap items-center gap-2.5">
                            <span className="font-mono text-lg font-semibold text-red-600 dark:text-red-500">
                              {req?.blood_group}
                            </span>
                            <span className="text-xs font-medium tabular-nums text-[var(--text-primary)]">
                              · {req?.units_required} Unit{req?.units_required !== 1 ? 's' : ''} Needed ({COMPONENT_LABELS[req?.component] || COMPONENT_LABELS[REQUEST_COMPONENTS.WHOLE_BLOOD]})
                            </span>
                            
                            <span className={`text-xs font-medium px-2 py-0.5 rounded-md capitalize ${
                              isCritical
                                ? 'bg-red-500/15 text-red-600 dark:text-red-400 border border-red-500/30'
                                : req?.urgency_level === 'high'
                                ? 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30'
                                : 'bg-[var(--bg-surface-secondary)] text-[var(--text-secondary)] border border-[var(--border-subtle)]'
                            }`}>
                              {req?.urgency_level || 'Normal'} urgency
                            </span>

                            {match.match_score != null && (
                              <span className="text-xs font-mono tabular-nums font-medium px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/25">
                                {match.match_score}% match
                              </span>
                            )}
                          </div>

                          <span className="text-xs font-mono tabular-nums text-[var(--text-muted)]">
                            {req?.created_at
                              ? new Date(req.created_at).toLocaleString('en-IN', {
                                  dateStyle: 'medium',
                                  timeStyle: 'short',
                                })
                              : 'Recently logged'}
                          </span>
                        </div>

                        <div className="space-y-1.5">
                          <div className="text-base font-semibold text-[var(--text-primary)]">
                            {parsed.destName || 'Hospital Blood Transfusion Unit'}
                          </div>
                          <div className="text-xs text-[var(--text-secondary)] flex items-center gap-1.5">
                            <svg className="w-4 h-4 text-[var(--text-muted)] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
                            <span>{[parsed.destCity, parsed.destState].filter(Boolean).join(', ') || 'Regional Center'}</span>
                          </div>

                          {parsed.clinicalNote && (
                            <div className="mt-2 p-3 rounded-lg bg-[var(--bg-surface-secondary)] border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)]">
                              "{parsed.clinicalNote}"
                            </div>
                          )}
                        </div>

                        <div className="pt-3 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-end gap-3">
                          <Button
                            variant="secondary"
                            size="sm"
                            className="text-xs py-2 px-4"
                            disabled={!!respondLoading}
                            onClick={() => setDeclineMatchId(match.id)}
                          >
                            Decline
                          </Button>
                          <Button
                            variant="success"
                            size="sm"
                            className="text-xs py-2 px-5 font-medium inline-flex items-center gap-1.5"
                            loading={isActing && respondLoading?.response === 'accepted'}
                            disabled={!!respondLoading}
                            onClick={() => handleRespond(match.id, 'accepted')}
                          >
                            <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>
                            <span>Accept match & help patient</span>
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* ═══════════════════════════════════════════════════════════════════ */}
            {/* LOWER SECTION: TABS FOR HISTORY, CAMPS & CLINICAL IMPACT             */}
            {/* ═══════════════════════════════════════════════════════════════════ */}
            <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-xl p-5 sm:p-6 space-y-6">
              
              {/* Tab Navigation Header */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveTab('history')}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer tabular-nums ${
                      activeTab === 'history'
                        ? 'bg-[var(--color-primary)] text-white'
                        : 'bg-[var(--bg-surface-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    Donation history ({donationHistory.length})
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('camps')}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                      activeTab === 'camps'
                        ? 'bg-[var(--color-primary)] text-white'
                        : 'bg-[var(--bg-surface-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    Blood donation camps
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('impact')}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                      activeTab === 'impact'
                        ? 'bg-[var(--color-primary)] text-white'
                        : 'bg-[var(--bg-surface-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    Clinical impact & guidelines
                  </button>
                </div>

                <div className="text-xs text-[var(--text-muted)] font-mono hidden sm:block">
                  Verified records only
                </div>
              </div>

              {/* Tab 1: Donation History */}
              {activeTab === 'history' && (
                <div className="space-y-4">
                  {donationHistory.length === 0 ? (
                    <div className="py-12 text-center space-y-3">
                      <div className="w-12 h-12 rounded-xl bg-[var(--bg-surface-secondary)] text-[var(--color-primary)] mx-auto flex items-center justify-center">
                        <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 2C6.5 7.5 4 11.5 4 15a8 8 0 0 0 16 0c0-3.5-2.5-7.5-8-13z"/></svg>
                      </div>
                      <div className="max-w-md mx-auto">
                        <p className="text-sm font-semibold text-[var(--text-primary)]">No recorded donations yet</p>
                        <p className="text-xs text-[var(--text-secondary)] mt-1">
                          When you accept an emergency match or attend a verified blood camp, your completed transfusion will be officially logged and credited here.
                        </p>
                      </div>
                      <Link
                        to="/blood-camps"
                        className="inline-flex items-center gap-1 text-xs font-medium text-[var(--color-primary)] hover:underline pt-2"
                      >
                        <span>Explore upcoming donation camps</span>
                        <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>
                      </Link>
                    </div>
                  ) : (
                    <div className="divide-y divide-[var(--border-subtle)] border border-[var(--border-subtle)] rounded-xl overflow-hidden">
                      {donationHistory.map((don) => {
                        const req = don.requests;
                        const parsed = parseNoteDestination(req?.note);
                        const isCompleted = don.completion_status === 'completed';

                        return (
                          <div key={don.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[var(--bg-surface-secondary)]/50 transition-colors">
                            <div className="flex items-center gap-3.5">
                              <div className="w-10 h-10 rounded-lg bg-red-600/10 text-red-600 dark:text-red-400 font-mono font-semibold flex items-center justify-center shrink-0">
                                {req?.blood_group || donorProfile?.blood_group || '—'}
                              </div>
                              <div>
                                <div className="text-sm font-semibold text-[var(--text-primary)]">
                                  {parsed.destName || 'Designated Transfusion Facility'}
                                </div>
                                <div className="text-xs text-[var(--text-secondary)]">
                                  {[parsed.destCity, parsed.destState].filter(Boolean).join(', ') || 'Regional Facility'} ·{' '}
                                  <span className="font-mono tabular-nums text-[var(--text-muted)]">
                                    {new Date(don.created_at).toLocaleDateString('en-IN', {
                                      day: 'numeric',
                                      month: 'short',
                                      year: 'numeric',
                                    })}
                                  </span>
                                </div>
                              </div>
                            </div>

                            <div className="self-end sm:self-center">
                              <Badge variant={isCompleted ? 'success' : 'danger'} size="sm" dot>
                                {isCompleted ? 'Completed Transfusion' : 'No-Show Recorded'}
                              </Badge>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Tab 2: Blood Donation Camps (Registered + Community Discovery) */}
              {activeTab === 'camps' && (
                <div className="space-y-6">
                  {/* Registered Camps */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-semibold text-[var(--text-primary)] tabular-nums">
                        Your camp registrations ({campRegistrations.length})
                      </h4>
                      <Link to="/blood-camps" className="inline-flex items-center gap-1 text-xs font-medium text-[var(--color-primary)] hover:underline">
                        <span>Browse all camps</span>
                        <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>
                      </Link>
                    </div>

                    {campRegLoading ? (
                      <div className="p-4 text-center text-xs text-[var(--text-muted)] font-mono">
                        Loading registrations…
                      </div>
                    ) : campRegistrations.length === 0 ? (
                      <div className="p-6 text-center rounded-xl bg-[var(--bg-surface-secondary)]/40 border border-[var(--border-subtle)] text-xs text-[var(--text-muted)] space-y-2">
                        <p>You haven't registered for any blood donation camps yet.</p>
                        <Link to="/blood-camps" className="inline-block font-medium text-[var(--color-primary)] hover:underline">
                          Find community blood camps near you
                        </Link>
                      </div>
                    ) : (
                      <div className="grid sm:grid-cols-2 gap-3">
                        {campRegistrations.filter((r) => r.blood_camps).map((reg) => {
                          const camp = reg.blood_camps;
                          const dateStr = camp?.date
                            ? new Date(camp.date + 'T00:00:00').toLocaleDateString('en-IN', {
                                day: 'numeric',
                                month: 'short',
                                year: 'numeric',
                              })
                            : '';

                          const attendanceConfig = CAMP_ATTENDANCE_CONFIG[reg.attendance_status] || {
                            label: reg.attendance_status || 'Registered',
                            variant: 'default',
                          };

                          return (
                            <div
                              key={reg.id}
                              className="p-4 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-2"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="text-sm font-semibold text-[var(--text-primary)] truncate">
                                  {camp.name}
                                </div>
                                <Badge variant={attendanceConfig.variant} size="xs" dot>
                                  {attendanceConfig.label}
                                </Badge>
                              </div>
                              <div className="text-xs text-[var(--text-secondary)]">
                                Organized by {camp.organization_name}
                              </div>
                              <div className="pt-2 border-t border-[var(--border-subtle)] flex items-center justify-between text-xs text-[var(--text-muted)] font-mono tabular-nums">
                                <span className="inline-flex items-center gap-1.5"><svg className="w-3.5 h-3.5 text-[var(--text-muted)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>{dateStr}</span>
                                <span className="inline-flex items-center gap-1.5"><svg className="w-3.5 h-3.5 text-[var(--text-muted)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>{camp.city}</span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Upcoming Verified Community Camps */}
                  {upcomingCamps.length > 0 && (
                    <div className="space-y-3 pt-4 border-t border-[var(--border-subtle)]">
                      <div className="flex items-center justify-between">
                        <h4 className="text-xs font-semibold text-[var(--text-primary)]">
                          Upcoming verified blood camps
                        </h4>
                        <Link to="/blood-camps" className="text-xs text-[var(--text-secondary)] hover:text-[var(--color-primary)]">
                          View details
                        </Link>
                      </div>

                      <div className="grid sm:grid-cols-3 gap-3">
                        {upcomingCamps.map((camp) => (
                          <div
                            key={camp.id}
                            className="p-4 rounded-xl bg-[var(--bg-surface-secondary)]/50 border border-[var(--border-subtle)] space-y-2"
                          >
                            <div className="text-xs font-semibold text-[var(--text-primary)] truncate" title={camp.name}>
                              {camp.name}
                            </div>
                            <div className="text-xs text-[var(--text-muted)] truncate">
                              {camp.organization_name}
                            </div>
                            <div className="pt-2 border-t border-[var(--border-subtle)] flex items-center justify-between text-xs text-[var(--text-secondary)] tabular-nums">
                              <span className="inline-flex items-center gap-1.5"><svg className="w-3.5 h-3.5 text-[var(--text-muted)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>{camp.date}</span>
                              <span className="font-medium">{camp.city}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Tab 3: Clinical Impact & Donor Guidelines */}
              {activeTab === 'impact' && (
                <div className="grid md:grid-cols-2 gap-6 items-start">
                  <div className="space-y-4">
                    <h4 className="text-sm font-semibold text-[var(--text-primary)] flex items-center gap-2">
                      <svg className="w-4 h-4 text-[var(--color-primary)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M22 12h-4l-3 9L9 3l-3 9H2"/></svg>
                      <span>Whole blood component separation</span>
                    </h4>
                    <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                      Every unit of whole blood you donate is centrifugally separated into three essential clinical products to treat up to three distinct patients:
                    </p>
                    <div className="space-y-2.5 text-xs">
                      <div className="p-3.5 rounded-xl bg-[var(--bg-surface-secondary)] border border-[var(--border-subtle)]">
                        <div className="font-semibold text-[var(--text-primary)]">Packed Red Blood Cells (PRBC)</div>
                        <div className="text-xs text-[var(--text-muted)] mt-0.5">Critical for trauma resuscitations, major surgeries, and severe anemia.</div>
                      </div>
                      <div className="p-3.5 rounded-xl bg-[var(--bg-surface-secondary)] border border-[var(--border-subtle)]">
                        <div className="font-semibold text-[var(--text-primary)]">Platelets (RDP / SDP)</div>
                        <div className="text-xs text-[var(--text-muted)] mt-0.5">Essential for oncology patients, dengue management, and clotting disorders.</div>
                      </div>
                      <div className="p-3.5 rounded-xl bg-[var(--bg-surface-secondary)] border border-[var(--border-subtle)]">
                        <div className="font-semibold text-[var(--text-primary)]">Fresh Frozen Plasma (FFP)</div>
                        <div className="text-xs text-[var(--text-muted)] mt-0.5">Vital for severe burns, liver disease, and major coagulopathies.</div>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-4">
                    <h4 className="text-sm font-semibold text-[var(--text-primary)] flex items-center gap-2">
                      <svg className="w-4 h-4 text-[var(--text-secondary)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>
                      <span>Standard donor eligibility checklist</span>
                    </h4>
                    <ul className="text-xs text-[var(--text-secondary)] space-y-2 list-disc list-inside bg-[var(--bg-surface-secondary)]/50 p-4 rounded-xl border border-[var(--border-subtle)]">
                      <li>Age between 18 and 65 years</li>
                      <li>Weight minimum of 45 kg (whole blood collection)</li>
                      <li>Hemoglobin &ge; 12.5 g/dL verified pre-donation</li>
                      <li>Mandatory 90-day cooldown between whole blood donations</li>
                      <li>No antibiotics, acute infections, or tattoos within the last 6 months</li>
                    </ul>
                    <p className="text-xs text-[var(--text-muted)]">
                      Final clinical suitability is confirmed on-site by a licensed medical phlebotomist prior to blood draw.
                    </p>
                  </div>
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
          donorProfile={donorProfile}
          onProfileUpdated={async () => {
            await Promise.all([
              fetchDonorProfile(),
              refreshProfile?.(),
            ]);
          }}
        />

        {/* Decline Match Confirmation Modal */}
        <Modal
          isOpen={!!declineMatchId}
          onClose={() => {
            if (!respondLoading) setDeclineMatchId(null);
          }}
          title="Decline Emergency Match Alert?"
          description="Are you sure you want to decline this request? The system will immediately release this alert and attempt to match another nearby voluntary donor."
          size="sm"
          footer={
            <>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setDeclineMatchId(null)}
                disabled={!!respondLoading}
              >
                Back
              </Button>
              <Button
                variant="danger"
                size="sm"
                loading={respondLoading?.matchId === declineMatchId}
                onClick={() => handleRespond(declineMatchId, 'declined')}
              >
                Confirm Decline
              </Button>
            </>
          }
        >
          <p className="text-xs text-[var(--text-secondary)]">
            If you are temporarily unable to donate, consider pausing your live availability status from the dashboard.
          </p>
        </Modal>

        {/* Modern Medical Footer */}
        <footer className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] py-4 text-center text-xs text-[var(--text-muted)]">
          LifeLink National Emergency Blood Network · Voluntary Donor Coordination Portal
        </footer>
      </div>
    </ErrorBoundary>
  );
};

export default DonorDashboardPage;
