import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../context/AuthContext';
import { Navbar } from '../../components/common/Navbar';
import { Card } from '../../components/common/Card';
import { Badge } from '../../components/common/Badge';
import { Button } from '../../components/common/Button';
import { ProfileEditModal } from '../../components/common/ProfileEditModal';
import { supabase } from '../../lib/supabaseClient';

const STATUS_BADGES = {
  open:      { text: 'Open',      variant: 'info' },
  matched:   { text: 'Matched',   variant: 'warning' },
  fulfilled: { text: 'Fulfilled', variant: 'success' },
  cancelled: { text: 'Cancelled', variant: 'danger' },
};

const urgencyStyle = (urgency) => {
  if (urgency === 'critical') return 'bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/20';
  if (urgency === 'high')     return 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20';
  return 'bg-[var(--bg-surface-secondary)] text-[var(--text-secondary)] border border-[var(--border-subtle)]';
};

export const HospitalAdminDashboardPage = () => {
  const { userProfile, user, refreshProfile } = useAuth();
  const [hospital, setHospital]   = useState(null);
  const [requests, setRequests]   = useState([]);
  const [loading, setLoading]     = useState(true);
  const [reqLoading, setReqLoading] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);

  // ── Fetch Hospital Details ────────────────────────────────────────────────
  const fetchHospitalData = useCallback(async () => {
    if (!user) return;
    try {
      const { data, error } = await supabase
        .from('hospitals')
        .select('*')
        .eq('admin_user_id', user.id)
        .single();

      if (error) throw error;
      setHospital(data);
      return data;
    } catch (error) {
      console.error('Error fetching hospital data:', error);
      return null;
    } finally {
      setLoading(false);
    }
  }, [user]);

  // ── Fetch Hospital Blood Requests (when verified) ─────────────────────────
  const fetchHospitalRequests = useCallback(async (hospitalId) => {
    if (!hospitalId) return;
    setReqLoading(true);
    try {
      const { data, error } = await supabase
        .from('requests')
        .select('id, blood_group, units_required, urgency_level, status, note, created_at')
        .eq('hospital_id', hospitalId)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setRequests(data || []);
    } catch (error) {
      console.error('Error fetching hospital requests:', error);
    } finally {
      setReqLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user) {
      fetchHospitalData().then((hosp) => {
        if (hosp?.id && hosp?.verified) {
          fetchHospitalRequests(hosp.id);
        }
      });
    }
  }, [user, fetchHospitalData, fetchHospitalRequests]);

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

  // Computed stats from real data
  const totalRequests = requests.length;
  const fulfilledRequests = requests.filter((r) => r.status === 'fulfilled').length;
  const activeRequests = requests.filter((r) => r.status === 'open' || r.status === 'matched').length;

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col justify-between transition-colors duration-200">
      <div>
        <Navbar />
        
        <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
          
          <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="flex items-center space-x-2">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                <span className="text-xs uppercase tracking-wider font-bold text-[var(--text-muted)]">
                  Hospital Portal
                </span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] tracking-tight mt-1">
                Hospital Admin Dashboard
              </h1>
              <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-1">
                Manage institutional verification details and monitor clinical requests
              </p>
            </div>

            <Button
              variant="secondary"
              size="sm"
              className="text-xs py-2 px-4 shadow-sm"
              onClick={() => setShowEditModal(true)}
            >
              ✎ Edit Contact Profile
            </Button>
          </div>

          {/* Approval Status Banner */}
          {!hospital?.verified && (
            <div className="mb-8 bg-amber-500/10 border-l-4 border-amber-500 p-5 sm:p-6 rounded-2xl border border-amber-500/20 shadow-sm">
              <div className="flex items-start">
                <div className="text-2xl sm:text-3xl mr-4">⚠️</div>
                <div>
                  <h3 className="text-base sm:text-lg font-bold text-amber-700 dark:text-amber-400">
                    Institutional Verification in Progress
                  </h3>
                  <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1 leading-relaxed">
                    Your hospital license (<span className="font-mono font-bold text-[var(--text-primary)]">{hospital?.license_number}</span>) is currently awaiting authorization by a Super Administrator. Clinical requests will activate once clearance is approved.
                  </p>
                </div>
              </div>
            </div>
          )}

          <div className="grid lg:grid-cols-3 gap-6">
            {/* Hospital Info Card */}
            <div className="lg:col-span-2">
              <Card title="Hospital Facility Information" subtitle="Registered clinical facility credentials">
                <div className="space-y-6">
                  
                  <div className="flex flex-wrap items-center justify-between p-4 bg-[var(--bg-surface-secondary)] rounded-2xl border border-[var(--border-subtle)] gap-4">
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)] mb-1.5">
                        Verification Status
                      </p>
                      <Badge variant={hospital?.verified ? 'success' : 'warning'} size="md">
                        {hospital?.verified ? '✓ Verified Clinical Partner' : '⏳ Pending Approval'}
                      </Badge>
                    </div>
                    {hospital?.created_at && (
                      <div className="text-right">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)] mb-1">
                          Registration Date
                        </p>
                        <p className="text-sm font-bold text-[var(--text-primary)] font-mono">
                          {new Date(hospital.created_at).toLocaleDateString('en-IN')}
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="grid md:grid-cols-2 gap-3.5">
                    <div className="bg-[var(--bg-surface-secondary)] p-3.5 rounded-xl border border-[var(--border-subtle)]">
                      <p className="text-[11px] font-bold text-[var(--text-muted)] uppercase tracking-wider">Hospital Name</p>
                      <p className="font-bold text-[var(--text-primary)] text-sm mt-0.5">{hospital?.name}</p>
                    </div>
                    <div className="bg-[var(--bg-surface-secondary)] p-3.5 rounded-xl border border-[var(--border-subtle)]">
                      <p className="text-[11px] font-bold text-[var(--text-muted)] uppercase tracking-wider">License Number</p>
                      <p className="font-bold text-[var(--text-primary)] text-sm mt-0.5 font-mono">{hospital?.license_number}</p>
                    </div>
                    <div className="md:col-span-2 bg-[var(--bg-surface-secondary)] p-3.5 rounded-xl border border-[var(--border-subtle)]">
                      <p className="text-[11px] font-bold text-[var(--text-muted)] uppercase tracking-wider">Physical Address</p>
                      <p className="font-bold text-[var(--text-primary)] text-sm mt-0.5">{hospital?.address}</p>
                    </div>
                    <div className="bg-[var(--bg-surface-secondary)] p-3.5 rounded-xl border border-[var(--border-subtle)]">
                      <p className="text-[11px] font-bold text-[var(--text-muted)] uppercase tracking-wider">City</p>
                      <p className="font-bold text-[var(--text-primary)] text-sm mt-0.5">{hospital?.city}</p>
                    </div>
                    <div className="bg-[var(--bg-surface-secondary)] p-3.5 rounded-xl border border-[var(--border-subtle)]">
                      <p className="text-[11px] font-bold text-[var(--text-muted)] uppercase tracking-wider">Contact Phone</p>
                      <p className="font-bold text-[var(--text-primary)] text-sm mt-0.5">{hospital?.phone}</p>
                    </div>
                  </div>

                  <div className="pt-5 border-t border-[var(--border-subtle)]">
                    <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-3">
                      Designated Administrator
                    </p>
                    <div className="grid md:grid-cols-2 gap-3.5">
                      <div className="bg-[var(--bg-surface-secondary)] p-3.5 rounded-xl border border-[var(--border-subtle)]">
                        <p className="text-[11px] font-bold text-[var(--text-muted)] uppercase tracking-wider">Admin Name</p>
                        <p className="font-bold text-[var(--text-primary)] text-sm mt-0.5">{userProfile?.name}</p>
                      </div>
                      <div className="bg-[var(--bg-surface-secondary)] p-3.5 rounded-xl border border-[var(--border-subtle)]">
                        <p className="text-[11px] font-bold text-[var(--text-muted)] uppercase tracking-wider">Admin Email</p>
                        <p className="font-bold text-[var(--text-primary)] text-sm mt-0.5 truncate font-mono">{userProfile?.email}</p>
                      </div>
                    </div>
                  </div>

                </div>
              </Card>
            </div>

            {/* Quick Stats */}
            <div>
              <Card title="Quick Overview" subtitle="Clinical request metrics">
                <div className="space-y-3.5">
                  <div className="bg-[var(--bg-surface-secondary)] border border-[var(--border-subtle)] rounded-xl p-4">
                    <p className="text-xs font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">Total Requests</p>
                    <p className="text-3xl font-extrabold text-[var(--text-primary)] mt-1">
                      {hospital?.verified ? totalRequests : '—'}
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)] mt-1">Clinical blood requests linked to facility</p>
                  </div>

                  <div className="bg-[var(--bg-surface-secondary)] border border-[var(--border-subtle)] rounded-xl p-4">
                    <p className="text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">Fulfilled Requests</p>
                    <p className="text-3xl font-extrabold text-[var(--text-primary)] mt-1">
                      {hospital?.verified ? fulfilledRequests : '—'}
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)] mt-1">Completed transfusions & donations</p>
                  </div>

                  <div className="bg-[var(--bg-surface-secondary)] border border-[var(--border-subtle)] rounded-xl p-4">
                    <p className="text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">Active / In Progress</p>
                    <p className="text-3xl font-extrabold text-[var(--text-primary)] mt-1">
                      {hospital?.verified ? activeRequests : '—'}
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)] mt-1">Open or matched blood requests</p>
                  </div>
                </div>
              </Card>
            </div>
          </div>

          {/* Incoming Clinical Requests Section */}
          <div className="mt-8">
            <Card title="Clinical Blood Requests" subtitle="Emergency requests designated for your medical facility">
              {!hospital?.verified ? (
                <div className="text-center py-12 bg-[var(--bg-surface-secondary)] border border-[var(--border-subtle)] rounded-2xl">
                  <div className="text-4xl mb-2">🔒</div>
                  <p className="text-[var(--text-primary)] text-sm font-bold">Clinical Requests Locked</p>
                  <p className="text-[var(--text-muted)] text-xs mt-1 max-w-md mx-auto">
                    Direct access to incoming clinical blood requests will activate as soon as your hospital medical license is verified by a Super Administrator.
                  </p>
                </div>
              ) : reqLoading ? (
                <div className="flex justify-center py-12">
                  <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-[#C8102E] dark:border-[#E21A3A]" />
                </div>
              ) : requests.length === 0 ? (
                <div className="text-center py-12 bg-[var(--bg-surface-secondary)] border border-[var(--border-subtle)] rounded-2xl">
                  <div className="text-4xl mb-2">📭</div>
                  <p className="text-[var(--text-primary)] text-sm font-bold">No active clinical requests</p>
                  <p className="text-[var(--text-muted)] text-xs mt-1">
                    When requesters initiate blood requests designated for {hospital?.name || 'your hospital'}, they will appear here in real-time.
                  </p>
                </div>
              ) : (
                <div className="space-y-3.5">
                  {requests.map((req) => {
                    const statusCfg = STATUS_BADGES[req.status] ?? STATUS_BADGES.open;
                    return (
                      <div
                        key={req.id}
                        className="bg-[var(--bg-surface-secondary)] border border-[var(--border-subtle)] rounded-2xl p-5 hover:border-[var(--border-medium)] transition-all shadow-sm"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                          <div className="flex items-center gap-2.5">
                            <Badge bloodGroup={req.blood_group}>{req.blood_group}</Badge>
                            <span className="font-bold text-[var(--text-primary)] text-sm">
                              {req.units_required} unit{req.units_required !== 1 ? 's' : ''} requested
                            </span>
                            <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${urgencyStyle(req.urgency_level)}`}>
                              {req.urgency_level
                                ? req.urgency_level.charAt(0).toUpperCase() + req.urgency_level.slice(1)
                                : 'Normal'}
                            </span>
                          </div>
                          <Badge variant={statusCfg.variant}>{statusCfg.text}</Badge>
                        </div>

                        <div className="text-xs text-[var(--text-muted)] mb-2 flex flex-wrap gap-4 font-mono">
                          <span>ID: {req.id.slice(0, 8)}…</span>
                          <span>
                            Created: {new Date(req.created_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
                          </span>
                        </div>

                        {req.note && (
                          <p className="text-xs text-[var(--text-secondary)] italic bg-[var(--bg-surface)] p-3 rounded-xl border border-[var(--border-subtle)] mt-2">
                            "{req.note}"
                          </p>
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
            fetchHospitalData(),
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
