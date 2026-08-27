import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../context/AuthContext';
import { Navbar } from '../../components/common/Navbar';
import { Card } from '../../components/common/Card';
import { Badge } from '../../components/common/Badge';
import { Button } from '../../components/common/Button';
import { ProfileEditModal } from '../../components/common/ProfileEditModal';
import { getReliabilityBadge } from '../../utils/reliability';
import { supabase } from '../../lib/supabaseClient';

export const DonorDashboardPage = () => {
  const { userProfile, user, refreshProfile } = useAuth();
  const [donorProfile, setDonorProfile]   = useState(null);
  const [pendingMatches, setPendingMatches] = useState([]);
  const [totalDonations, setTotalDonations] = useState(0);
  const [loading, setLoading]             = useState(true);
  const [matchesLoading, setMatchesLoading] = useState(true);
  const [updating, setUpdating]           = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  // respondLoading: match id currently being responded to
  const [respondLoading, setRespondLoading] = useState(null);

  // ── Fetch donor profile ───────────────────────────────────────────────────
  const fetchDonorProfile = useCallback(async () => {
    if (!user) return;
    try {
      const { data, error } = await supabase
        .from('donor_profiles')
        .select('*')
        .eq('user_id', user.id)
        .single();

      if (error) throw error;
      setDonorProfile(data);
    } catch (error) {
      console.error('Error fetching donor profile:', error);
    } finally {
      setLoading(false);
    }
  }, [user]);

  // ── Fetch pending matches (exact required query) ──────────────────────────
  const fetchPendingMatches = useCallback(async () => {
    if (!user) return;
    setMatchesLoading(true);
    try {
      const { data, error } = await supabase
        .from('matches')
        .select(`
          id,
          match_score,
          response_status,
          requests (
            id, blood_group, units_required, urgency_level, note,
            hospitals ( name, city )
          )
        `)
        .eq('donor_id', user.id)
        .eq('response_status', 'pending');

      if (error) {
        console.error('Error fetching pending matches:', error);
        throw error;
      }
      setPendingMatches(data || []);
    } catch (error) {
      console.error('Error fetching pending matches:', error);
    } finally {
      setMatchesLoading(false);
    }
  }, [user]);

  // ── Fetch completed donation count ────────────────────────────────────────
  const fetchDonationCount = useCallback(async () => {
    if (!user) return;
    try {
      const { count, error } = await supabase
        .from('donations')
        .select('id', { count: 'exact', head: true })
        .eq('donor_id', user.id)
        .eq('completion_status', 'completed');

      if (error) throw error;
      setTotalDonations(count ?? 0);
    } catch (error) {
      console.error('Error fetching donation count:', error);
    }
  }, [user]);

  useEffect(() => {
    if (user) {
      fetchDonorProfile();
      fetchPendingMatches();
      fetchDonationCount();
    }
  }, [user, fetchDonorProfile, fetchPendingMatches, fetchDonationCount]);

  // ── Toggle availability ───────────────────────────────────────────────────
  const toggleAvailability = async () => {
    if (!donorProfile) return;
    setUpdating(true);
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
      setUpdating(false);
    }
  };

  // ── Respond to a match ────────────────────────────────────────────────────
  const handleRespond = async (matchId, response) => {
    setRespondLoading({ matchId, response });
    try {
      const { error } = await supabase.rpc('respond_to_match', {
        p_match_id: matchId,
        p_response: response,
      });
      if (error) throw error;
      // Refresh matches, profile, and donation stats immediately
      await Promise.all([
        fetchPendingMatches(),
        fetchDonorProfile(),
        fetchDonationCount(),
        refreshProfile?.(),
      ]);
    } catch (err) {
      console.error('Error responding to match:', err);
      alert('Failed to respond: ' + err.message);
    } finally {
      setRespondLoading(null);
    }
  };

  // ── Helpers ───────────────────────────────────────────────────────────────
  const calculateNextEligibleDate = () => {
    if (!donorProfile?.last_donation_date) return 'Eligible now';
    const next = new Date(donorProfile.last_donation_date);
    next.setDate(next.getDate() + 90);
    return new Date() >= next
      ? 'Eligible now'
      : next.toLocaleDateString('en-IN');
  };

  const urgencyStyle = (urgency) => {
    if (urgency === 'critical') return 'bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/20';
    if (urgency === 'high')     return 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20';
    return 'bg-[var(--bg-surface-secondary)] text-[var(--text-secondary)] border border-[var(--border-subtle)]';
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
        <Navbar />
        <div className="flex items-center justify-center py-32">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#C8102E] dark:border-[#E21A3A]" />
        </div>
      </div>
    );
  }

  const reliabilityBadge = getReliabilityBadge(donorProfile?.reliability_score ?? 50);

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col justify-between transition-colors duration-200">
      <div>
        <Navbar />

        <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
          
          {/* Header */}
          <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="flex items-center space-x-2">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                <span className="text-xs uppercase tracking-wider font-bold text-[var(--text-muted)]">
                  Donor Portal
                </span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] tracking-tight mt-1">
                Donor Dashboard
              </h1>
              <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-1">
                Manage your voluntary blood donor profile and live emergency availability
              </p>
            </div>
            
            <Button
              variant="secondary"
              size="sm"
              className="text-xs py-2 px-4 shadow-sm"
              onClick={() => setShowEditModal(true)}
            >
              ✎ Edit Profile
            </Button>
          </div>

          <div className="grid lg:grid-cols-3 gap-6">
            
            {/* Profile Overview Card */}
            <div className="lg:col-span-2">
              <Card title="Donor Profile" subtitle="Your identity and verified medical details">
                <div className="space-y-6">
                  
                  <div className="flex flex-wrap items-center justify-between gap-4 p-4 bg-[var(--bg-surface-secondary)] rounded-2xl border border-[var(--border-subtle)]">
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)] mb-1.5">
                        Registered Blood Group
                      </p>
                      <Badge bloodGroup={donorProfile?.blood_group} size="md">
                        {donorProfile?.blood_group || 'Not Set'}
                      </Badge>
                    </div>
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)] mb-1.5">
                        Reliability Rating
                      </p>
                      <div className="flex items-center gap-2">
                        <Badge variant={reliabilityBadge.variant}>
                          {reliabilityBadge.text}
                        </Badge>
                        <span className="text-xs font-mono font-bold text-[var(--text-secondary)]">
                          ({donorProfile?.reliability_score ?? 50}/100)
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="grid sm:grid-cols-2 gap-3.5">
                    <div className="bg-[var(--bg-surface-secondary)] p-3.5 rounded-xl border border-[var(--border-subtle)]">
                      <p className="text-[11px] font-bold text-[var(--text-muted)] uppercase tracking-wider">Full Name</p>
                      <p className="font-bold text-[var(--text-primary)] text-sm mt-0.5">{userProfile?.name}</p>
                    </div>
                    <div className="bg-[var(--bg-surface-secondary)] p-3.5 rounded-xl border border-[var(--border-subtle)]">
                      <p className="text-[11px] font-bold text-[var(--text-muted)] uppercase tracking-wider">Email Address</p>
                      <p className="font-bold text-[var(--text-primary)] text-sm mt-0.5 truncate font-mono">{userProfile?.email}</p>
                    </div>
                    <div className="bg-[var(--bg-surface-secondary)] p-3.5 rounded-xl border border-[var(--border-subtle)]">
                      <p className="text-[11px] font-bold text-[var(--text-muted)] uppercase tracking-wider">Phone Number</p>
                      <p className="font-bold text-[var(--text-primary)] text-sm mt-0.5">{userProfile?.phone || '—'}</p>
                    </div>
                    <div className="bg-[var(--bg-surface-secondary)] p-3.5 rounded-xl border border-[var(--border-subtle)]">
                      <p className="text-[11px] font-bold text-[var(--text-muted)] uppercase tracking-wider">Designated City</p>
                      <p className="font-bold text-[var(--text-primary)] text-sm mt-0.5">{userProfile?.city || '—'}</p>
                    </div>
                    <div className="bg-[var(--bg-surface-secondary)] p-3.5 rounded-xl border border-[var(--border-subtle)]">
                      <p className="text-[11px] font-bold text-[var(--text-muted)] uppercase tracking-wider">Last Donation Date</p>
                      <p className="font-bold text-[var(--text-primary)] text-sm mt-0.5">
                        {donorProfile?.last_donation_date
                          ? new Date(donorProfile.last_donation_date).toLocaleDateString('en-IN')
                          : 'Never recorded'}
                      </p>
                    </div>
                    <div className="bg-[var(--bg-surface-secondary)] p-3.5 rounded-xl border border-[var(--border-subtle)]">
                      <p className="text-[11px] font-bold text-[var(--text-muted)] uppercase tracking-wider">Reliability Score</p>
                      <p className="font-bold text-[var(--text-primary)] text-sm mt-0.5">{donorProfile?.reliability_score ?? 50} / 100</p>
                    </div>
                  </div>

                  {/* Availability Toggle Box */}
                  <div className="p-4 bg-[var(--bg-surface-secondary)] rounded-2xl border border-[var(--border-subtle)] flex items-center justify-between gap-4">
                    <div>
                      <div className="flex items-center space-x-2">
                        <span className={`w-2 h-2 rounded-full ${donorProfile?.availability ? 'bg-emerald-500' : 'bg-gray-400'}`} />
                        <p className="font-bold text-[var(--text-primary)] text-sm sm:text-base">
                          Live Availability Status
                        </p>
                      </div>
                      <p className="text-xs text-[var(--text-muted)] mt-1">
                        {donorProfile?.availability
                          ? 'Active — you will receive match alerts for urgent patient requirements nearby'
                          : 'Paused — notifications are temporarily paused'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={toggleAvailability}
                      disabled={updating}
                      className={`relative inline-flex h-7 w-12 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-[#C8102E] cursor-pointer ${
                        donorProfile?.availability ? 'bg-emerald-500' : 'bg-gray-300 dark:bg-gray-700'
                      } ${updating ? 'opacity-50 cursor-not-allowed' : ''}`}
                    >
                      <span
                        className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform shadow-md ${
                          donorProfile?.availability ? 'translate-x-6' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>

                </div>
              </Card>
            </div>

            {/* Quick Metrics Column */}
            <div>
              <Card title="Quick Overview" subtitle="Activity metrics and recovery timing">
                <div className="space-y-3.5">
                  
                  <div className="bg-[var(--bg-surface-secondary)] border border-[var(--border-subtle)] rounded-xl p-4">
                    <p className="text-xs font-bold uppercase tracking-wider text-[#C8102E] dark:text-[#E21A3A]">
                      Total Donations
                    </p>
                    <p className="text-3xl font-extrabold text-[var(--text-primary)] mt-1">
                      {totalDonations}
                    </p>
                  </div>

                  <div className="bg-[var(--bg-surface-secondary)] border border-[var(--border-subtle)] rounded-xl p-4">
                    <p className="text-xs font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                      Pending Match Alerts
                    </p>
                    <p className="text-3xl font-extrabold text-[var(--text-primary)] mt-1">
                      {matchesLoading ? '—' : pendingMatches.length}
                    </p>
                  </div>

                  <div className="bg-[var(--bg-surface-secondary)] border border-[var(--border-subtle)] rounded-xl p-4">
                    <p className="text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                      Next Eligible Date
                    </p>
                    <p className="text-lg font-bold text-[var(--text-primary)] mt-1">
                      {calculateNextEligibleDate()}
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)] mt-1">
                      Standard 90-day clinical recovery cooldown
                    </p>
                  </div>

                </div>
              </Card>
            </div>

          </div>

          {/* Pending Match Requests Section */}
          <div className="mt-8">
            <Card
              title="Pending Emergency Match Requests"
              subtitle="Hospital blood requirements matching your blood group and city"
            >
              {matchesLoading ? (
                <div className="flex justify-center py-12">
                  <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-[#C8102E] dark:border-[#E21A3A]" />
                </div>
              ) : pendingMatches.length === 0 ? (
                <div className="text-center py-12 bg-[var(--bg-surface-secondary)] rounded-2xl border border-[var(--border-subtle)]">
                  <div className="text-4xl mb-2">📭</div>
                  <p className="text-[var(--text-primary)] text-sm font-bold">No pending match requests</p>
                  <p className="text-[var(--text-muted)] text-xs mt-1 max-w-md mx-auto">
                    You will receive real-time notifications here as soon as a hospital or requester needs your blood group nearby.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {pendingMatches.map((match) => {
                    const req      = match.requests;
                    const hospital = req?.hospitals;
                    const isActing = respondLoading?.matchId === match.id;

                    return (
                      <div
                        key={match.id}
                        className="bg-[var(--bg-surface-secondary)] border border-[var(--border-subtle)] rounded-2xl p-5 hover:border-[var(--border-medium)] transition-all shadow-sm"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                          <div className="flex flex-wrap items-center gap-2.5">
                            <Badge bloodGroup={req?.blood_group}>{req?.blood_group}</Badge>
                            <span className="font-bold text-[var(--text-primary)] text-sm">
                              {req?.units_required} unit{req?.units_required !== 1 ? 's' : ''} requested
                            </span>
                            <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${urgencyStyle(req?.urgency_level)}`}>
                              {req?.urgency_level
                                ? req.urgency_level.charAt(0).toUpperCase() + req.urgency_level.slice(1)
                                : 'Normal'}
                            </span>
                            {match.match_score != null && (
                              <span className="text-xs font-mono font-bold bg-[#C8102E]/10 text-[#C8102E] dark:text-[#E21A3A] px-2.5 py-0.5 rounded-full border border-[#C8102E]/20">
                                {match.match_score}% Match Score
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="text-sm text-[var(--text-secondary)] mb-2">
                          <span className="font-bold text-[var(--text-primary)]">{hospital?.name || 'Hospital Facility'}</span>
                          {hospital?.city && (
                            <span className="text-[var(--text-muted)]"> • {hospital.city}</span>
                          )}
                        </div>

                        {req?.note && (
                          <p className="text-xs text-[var(--text-secondary)] italic mb-4 bg-[var(--bg-surface)] p-3 rounded-xl border border-[var(--border-subtle)]">
                            "{req.note}"
                          </p>
                        )}

                        <div className="flex flex-wrap gap-3 mt-4 pt-4 border-t border-[var(--border-subtle)]">
                          <Button
                            variant="success"
                            size="sm"
                            className="flex-1 text-xs py-2 font-bold"
                            disabled={!!respondLoading}
                            onClick={() => handleRespond(match.id, 'accepted')}
                          >
                            {isActing && respondLoading.response === 'accepted'
                              ? 'Saving…'
                              : '✓ Accept Match & Help Patient'}
                          </Button>
                          <Button
                            variant="secondary"
                            size="sm"
                            className="flex-1 text-xs py-2"
                            disabled={!!respondLoading}
                            onClick={() => handleRespond(match.id, 'declined')}
                          >
                            {isActing && respondLoading.response === 'declined'
                              ? 'Saving…'
                              : '✗ Decline'}
                          </Button>
                        </div>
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
        donorProfile={donorProfile}
        onProfileUpdated={async () => {
          await Promise.all([
            fetchDonorProfile(),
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
