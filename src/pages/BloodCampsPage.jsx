import { useState, useEffect, useMemo } from 'react';
import { supabase } from '../lib/supabaseClient';
import { useAuth } from '../context/AuthContext';
import { Navbar } from '../components/common/Navbar';
import { HomeFooter } from '../components/homepage/HomeFooter';
import { Spinner } from '../components/common/Spinner';
import { Input } from '../components/common/Input';
import { Select } from '../components/common/Select';

const CITIES = ['All Cities', 'Pune', 'Mumbai', 'Bangalore', 'Delhi', 'Chennai', 'Hyderabad', 'Ahmedabad', 'Jaipur', 'Kolkata'];

export const BloodCampsPage = () => {
  const { userProfile } = useAuth();
  const [camps, setCamps] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [cityFilter, setCityFilter] = useState('All Cities');
  const [dateFilter, setDateFilter] = useState('');
  const [selectedCamp, setSelectedCamp] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [campDetail, setCampDetail] = useState(null);
  const [registrations, setRegistrations] = useState([]);
  const [registering, setRegistering] = useState(false);
  const [registeredCampIds, setRegisteredCampIds] = useState(new Set());

  useEffect(() => { fetchCamps(); }, []);

  useEffect(() => {
    if (userProfile?.id) fetchUserRegistrations();
  }, [userProfile]);

  const fetchCamps = async () => {
    setLoading(true);
    try {
      const [campsRes, regsRes] = await Promise.all([
        supabase
          .from('blood_camps')
          .select('id, name, description, organization_name, address, city, date, start_time, end_time, target_units, contact_name, contact_phone, status, verified, created_at')
          .eq('verified', true)
          .order('date', { ascending: true }),
        supabase.from('camp_registrations').select('camp_id'),
      ]);
      if (campsRes.error) throw campsRes.error;
      const campList = campsRes.data || [];
      const counts = {};
      if (regsRes.data) {
        regsRes.data.forEach(r => { counts[r.camp_id] = (counts[r.camp_id] || 0) + 1; });
      }
      setCamps(campList.map(c => ({ ...c, registrationCount: counts[c.id] || 0 })));
    } catch (err) { console.error('Error fetching camps:', err); }
    finally { setLoading(false); }
  };

  const fetchUserRegistrations = async () => {
    try {
      const { data, error } = await supabase.from('camp_registrations').select('camp_id').eq('donor_id', userProfile.id);
      if (error) throw error;
      setRegisteredCampIds(new Set(data.map(r => r.camp_id)));
    } catch (err) { console.error('Error fetching registrations:', err); }
  };

  const [upcomingOnly, setUpcomingOnly] = useState(true);

  const filteredCamps = useMemo(() => {
    const todayStr = new Date().toISOString().split('T')[0];
    return camps.filter(camp => {
      const matchesSearch = search === '' || camp.name.toLowerCase().includes(search.toLowerCase()) || (camp.organization_name || '').toLowerCase().includes(search.toLowerCase()) || (camp.city || '').toLowerCase().includes(search.toLowerCase());
      const matchesCity = cityFilter === 'All Cities' || camp.city === cityFilter;
      const matchesDate = dateFilter === '' || camp.date === dateFilter;
      const matchesUpcoming = !upcomingOnly || camp.date >= todayStr;
      return matchesSearch && matchesCity && matchesDate && matchesUpcoming;
    });
  }, [camps, search, cityFilter, dateFilter, upcomingOnly]);

  const openDetail = async (camp) => {
    setSelectedCamp(camp); setDetailLoading(true); setCampDetail(null); setRegistrations([]);
    try {
      const [countRes, userRegRes] = await Promise.all([
        supabase.from('camp_registrations').select('id', { count: 'exact', head: true }).eq('camp_id', camp.id),
        userProfile?.id
          ? supabase.from('camp_registrations').select('id, attendance_status, registered_at').eq('camp_id', camp.id).eq('donor_id', userProfile.id).maybeSingle()
          : Promise.resolve({ data: null }),
      ]);
      setCampDetail({ ...camp, registrationCount: countRes.count || 0 });
      if (userRegRes?.data) setRegistrations([userRegRes.data]);
    } catch (err) { console.error('Error fetching detail:', err); }
    finally { setDetailLoading(false); }
  };

  const canRegister = (profile) => {
    if (!profile) return false;
    // Donor and requester are eligible participants; organizer/admin keep management rights
    const eligible = ['donor', 'requester'].includes(profile.role);
    return eligible;
  };

  const handleRegister = async () => {
    if (!selectedCamp || !userProfile) return;
    if (!canRegister(userProfile)) { alert('Only donors and requesters can register for camps.'); return; }
    setRegistering(true);
    try {
      const { error } = await supabase.from('camp_registrations').insert({ camp_id: selectedCamp.id, donor_id: userProfile.id, attendance_status: 'registered' });
      if (error) {
        if (error.code === '23505') { alert('You are already registered for this camp.'); setRegistrations([{ id: 'existing', camp_id: selectedCamp.id, donor_id: userProfile.id, attendance_status: 'registered', registered_at: new Date().toISOString() }]); }
        else throw error;
      } else {
        setRegistrations([{ id: 'new', camp_id: selectedCamp.id, donor_id: userProfile.id, attendance_status: 'registered', registered_at: new Date().toISOString() }]);
        setRegisteredCampIds(prev => new Set([...prev, selectedCamp.id]));
        // Re-fetch count from source of truth instead of blind increment
        const { count } = await supabase.from('camp_registrations').select('id', { count: 'exact', head: true }).eq('camp_id', selectedCamp.id);
        const liveCount = count || 0;
        setCampDetail(prev => ({ ...prev, registrationCount: liveCount }));
        // Also refresh card list so the grid reflects the real count
        setCamps(prev => prev.map(c => c.id === selectedCamp.id ? { ...c, registrationCount: liveCount } : c));
      }
    } catch (err) { console.error('Registration error:', err); alert('Failed to register. Please try again.'); }
    finally { setRegistering(false); }
  };

  const formatDate = (d) => {
    if (!d) return 'TBD';
    const dateObj = new Date(d.includes('T') ? d : d + 'T00:00:00');
    return isNaN(dateObj.getTime()) ? 'TBD' : dateObj.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
  };
  const formatTime = (t) => {
    if (!t || typeof t !== 'string' || !t.includes(':')) return 'TBD';
    const [h, m] = t.split(':');
    const hr = parseInt(h, 10);
    if (isNaN(hr)) return 'TBD';
    return `${hr % 12 || 12}:${m || '00'} ${hr >= 12 ? 'PM' : 'AM'}`;
  };

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <Navbar />
      {/* Hero — compact, connected */}
      <section className="relative overflow-hidden bg-[var(--bg-canvas)] border-b border-[var(--border-subtle)]">
        <div className="relative max-w-6xl mx-auto px-4 sm:px-6 py-12 sm:py-14 text-center">
          <h1 className="text-3xl sm:text-4xl md:text-5xl font-semibold tracking-tight leading-[1.1] mb-3 text-[var(--text-primary)]">
            <span className="text-[var(--color-primary)]">Donate together,</span> <span>save together</span>
          </h1>
          <p className="text-[var(--text-secondary)] text-sm sm:text-base max-w-lg mx-auto">
            Find verified blood donation camps near you and register to donate
          </p>
        </div>
      </section>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-10 sm:py-14">
        {/* Filter / Search */}
        <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-xl p-4 sm:p-5 mb-8">
          <div className="flex flex-col lg:flex-row gap-3 items-stretch">
            <div className="flex-1 min-w-0">
              <label htmlFor="camp-search" className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">Search</label>
              <Input id="camp-search" type="text" placeholder="Camp, organization, or city" value={search} onChange={(e) => setSearch(e.target.value)} className="w-full h-11" />
            </div>
            <div className="w-full lg:w-48">
              <label htmlFor="camp-city" className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">City</label>
              <Select id="camp-city" value={cityFilter} onChange={(e) => setCityFilter(e.target.value)} options={CITIES.map(c => ({ value: c, label: c }))} className="w-full h-11" />
            </div>
            <div className="w-full lg:w-48">
              <label htmlFor="camp-date" className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">Date</label>
              <Input id="camp-date" type="date" value={dateFilter} onChange={(e) => setDateFilter(e.target.value)} className="w-full h-11" />
            </div>
            <div className="flex items-end gap-2">
              <button
                type="button"
                onClick={() => setUpcomingOnly(o => !o)}
                className={`h-11 px-4 rounded-lg text-xs font-medium border transition-colors duration-150 cursor-pointer whitespace-nowrap ${
                  upcomingOnly
                    ? 'bg-[var(--color-primary)] text-white border-[var(--color-primary)]'
                    : 'bg-transparent text-[var(--text-secondary)] border-[var(--border-subtle)] hover:text-[var(--text-primary)]'
                }`}
                aria-pressed={upcomingOnly}
              >
                {upcomingOnly ? 'Upcoming only' : 'All dates'}
              </button>
              {(search || cityFilter !== 'All Cities' || dateFilter || !upcomingOnly) && (
                <button
                  type="button"
                  onClick={() => { setSearch(''); setCityFilter('All Cities'); setDateFilter(''); setUpcomingOnly(true); }}
                  className="h-11 px-3 rounded-lg text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] whitespace-nowrap cursor-pointer transition-colors duration-150"
                  aria-label="Clear filters"
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          {(search || cityFilter !== 'All Cities' || dateFilter || !upcomingOnly) && (
            <div className="flex flex-wrap items-center gap-2 mt-4 pt-3 border-t border-[var(--border-subtle)] text-xs text-[var(--text-muted)]">
              <span className="font-medium">Active</span>
              {search && <span className="inline-flex items-center bg-[var(--bg-surface-secondary)] border border-[var(--border-subtle)] rounded-md px-2 py-0.5 text-xs text-[var(--text-secondary)]">{search}</span>}
              {cityFilter !== 'All Cities' && <span className="inline-flex items-center bg-[var(--bg-surface-secondary)] border border-[var(--border-subtle)] rounded-md px-2 py-0.5 text-xs text-[var(--text-secondary)]">{cityFilter}</span>}
              {dateFilter && <span className="inline-flex items-center bg-[var(--bg-surface-secondary)] border border-[var(--border-subtle)] rounded-md px-2 py-0.5 text-xs tabular-nums text-[var(--text-secondary)]">{dateFilter}</span>}
              {!upcomingOnly && <span className="inline-flex items-center bg-[var(--bg-surface-secondary)] border border-[var(--border-subtle)] rounded-md px-2 py-0.5 text-xs text-[var(--text-secondary)]">All dates</span>}
            </div>
          )}
        </div>

        {loading ? (
          <div className="flex justify-center py-16"><Spinner size="md" /></div>
        ) : filteredCamps.length === 0 ? (
          <div className="text-center py-16 px-4 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-xl">
            <h2 className="text-lg font-semibold text-[var(--text-primary)] mb-1.5">{camps.length === 0 ? 'Nothing scheduled yet' : 'No camps found'}</h2>
            <p className="text-[var(--text-muted)] text-sm">{camps.length === 0 ? 'New blood donation camps will appear here when they are announced' : 'Try another city or date'}</p>
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredCamps.map((camp) => {
              const campDate = camp.date ? new Date(camp.date.includes('T') ? camp.date : camp.date + 'T00:00:00') : null;
              const isValidDate = campDate && !isNaN(campDate.getTime());
              const day = isValidDate ? campDate.getDate() : '--';
              const monthAbbr = isValidDate ? campDate.toLocaleDateString('en-IN', { month: 'short' }) : 'TBD';
              const regCount = camp.registrationCount || 0;
              const progress = camp.target_units ? Math.min(100, (regCount / camp.target_units) * 100) : 0;
              const isRegistered = registeredCampIds.has(camp.id);
              return (
                <article
                  key={camp.id}
                  className="group bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-xl p-5 hover:border-[var(--color-primary)] transition-colors duration-150 cursor-pointer flex flex-col"
                  onClick={() => openDetail(camp)}
                  aria-label={`${camp.name}, ${camp.city}, ${formatDate(camp.date)}`}
                >
                  <div className="flex gap-4 mb-4 items-start">
                    <div className="shrink-0 w-14 h-14 flex flex-col items-center justify-center rounded-lg bg-[var(--color-primary)] text-white" aria-label={`${day} ${monthAbbr}`}>
                      <span className="text-xl font-semibold tabular-nums leading-none">{day}</span>
                      <span className="text-xs font-medium mt-0.5">{monthAbbr}</span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <h2 className="text-base font-semibold text-[var(--text-primary)] group-hover:text-[var(--color-primary)] transition-colors duration-150 truncate leading-snug">{camp.name}</h2>
                      <p className="text-xs text-[var(--text-secondary)] mt-0.5 truncate">{camp.organization_name}</p>
                      <div className="flex items-center gap-1.5 text-xs text-[var(--text-muted)] mt-1.5 truncate">
                        <span className="font-medium text-[var(--text-primary)]">{camp.city}</span>
                        <span className="opacity-60">·</span>
                        <span className="truncate">{camp.address || camp.city}</span>
                      </div>
                      <div className="text-xs text-[var(--text-secondary)] tabular-nums mt-1">{formatTime(camp.start_time)} – {formatTime(camp.end_time)}</div>
                    </div>
                    {camp.verified && (
                      <span className="shrink-0 inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400 self-start">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                        Verified
                      </span>
                    )}
                  </div>

                  {camp.target_units && (
                    <div className="mb-4">
                      <div className="flex justify-between text-xs mb-1.5">
                        <span className="text-[var(--text-muted)]">Target <span className="text-[var(--text-primary)] font-medium tabular-nums">{camp.target_units}</span> units</span>
                        <span className="text-[var(--text-secondary)] tabular-nums">{regCount} registered</span>
                      </div>
                      <div className="h-1.5 bg-[var(--bg-surface-secondary)] rounded-full overflow-hidden" aria-label={`Registration progress ${Math.round(progress)}%`}>
                        <div className="h-full bg-[var(--color-primary)] rounded-full" style={{ width: `${progress}%` }} />
                      </div>
                    </div>
                  )}

                  <div className="mt-auto pt-4 border-t border-[var(--border-subtle)]">
                    <button
                      type="button"
                      className={`w-full py-2.5 rounded-lg text-xs font-medium transition-colors duration-150 ${
                        isRegistered
                          ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 cursor-default'
                          : 'bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white cursor-pointer'
                      }`}
                      disabled={isRegistered}
                      aria-label={isRegistered ? 'Already registered' : `Register for ${camp.name}`}
                    >
                      {isRegistered ? 'Registered' : 'Register'}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>

      {/* Detail Modal */}
      {selectedCamp && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70"
          onClick={(e) => { if (e.target === e.currentTarget) setSelectedCamp(null); }}
          role="dialog"
          aria-modal="true"
          aria-label={`Camp details for ${selectedCamp.name}`}
        >
          <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
            {detailLoading ? <div className="flex justify-center py-16"><Spinner size="md" /></div> : campDetail && (
              <>
                <div className="p-6 border-b border-[var(--border-subtle)]">
                  <div className="flex justify-between items-start gap-3">
                    <div className="flex-1 min-w-0">
                      <h2 className="text-lg font-semibold text-[var(--text-primary)] leading-snug">{campDetail.name}</h2>
                      <p className="text-sm text-[var(--text-muted)] mt-1">{campDetail.organization_name}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedCamp(null)}
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-secondary)] transition-colors duration-150 shrink-0 cursor-pointer"
                      aria-label="Close camp details"
                    >
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M18 6 6 18M6 6l12 12" />
                      </svg>
                    </button>
                  </div>
                </div>
                <div className="p-6 space-y-5">
                  {campDetail.description && (
                    <div className="text-sm text-[var(--text-secondary)] leading-relaxed space-y-2">
                      {(() => {
                        const gmapsMatch = campDetail.description.match(/\[Google Maps\]\((https?:\/\/[^\s)]+)\)/i);
                        const cleanDesc = campDetail.description.replace(/\[Google Maps\]\(https?:\/\/[^\s)]+\)/gi, '').trim();
                        const gmapsUrl = gmapsMatch ? gmapsMatch[1] : null;

                        return (
                          <>
                            {cleanDesc && <p>{cleanDesc}</p>}
                            {gmapsUrl && (
                              <div className="pt-1">
                                <a
                                  href={gmapsUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--bg-surface-secondary)] text-[var(--text-primary)] hover:border-[var(--color-primary)] border border-[var(--border-subtle)] text-xs font-medium transition-colors duration-150 cursor-pointer"
                                >
                                  <svg className="w-4 h-4 text-[var(--color-primary)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                    <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
                                    <circle cx="12" cy="10" r="3" />
                                  </svg>
                                  <span>View on Google Maps</span>
                                  <svg className="w-3.5 h-3.5 text-[var(--text-muted)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                    <path d="M7 17 17 7M7 7h10v10" />
                                  </svg>
                                </a>
                              </div>
                            )}
                          </>
                        );
                      })()}
                    </div>
                  )}
                  <div className="grid grid-cols-2 gap-3">
                    <div className="bg-[var(--bg-surface-secondary)] p-3.5 rounded-lg border border-[var(--border-subtle)]">
                      <p className="text-xs font-medium text-[var(--text-muted)] mb-1">Date</p>
                      <p className="text-sm font-medium tabular-nums text-[var(--text-primary)]">{formatDate(campDetail.date)}</p>
                    </div>
                    <div className="bg-[var(--bg-surface-secondary)] p-3.5 rounded-lg border border-[var(--border-subtle)]">
                      <p className="text-xs font-medium text-[var(--text-muted)] mb-1">Time</p>
                      <p className="text-sm font-medium tabular-nums text-[var(--text-primary)]">{formatTime(campDetail.start_time)} – {formatTime(campDetail.end_time)}</p>
                    </div>
                    <div className="bg-[var(--bg-surface-secondary)] p-3.5 rounded-lg border border-[var(--border-subtle)]">
                      <p className="text-xs font-medium text-[var(--text-muted)] mb-1">Location</p>
                      <p className="text-sm font-medium text-[var(--text-primary)]">{campDetail.address}, {campDetail.city}</p>
                    </div>
                    {campDetail.target_units && (
                      <div className="bg-[var(--bg-surface-secondary)] p-3.5 rounded-lg border border-[var(--border-subtle)]">
                        <p className="text-xs font-medium text-[var(--text-muted)] mb-1">Target</p>
                        <p className="text-sm font-medium tabular-nums text-[var(--text-primary)]">{campDetail.target_units} units</p>
                      </div>
                    )}
                  </div>
                  {(campDetail.contact_name || campDetail.contact_phone) && (
                    <div className="bg-[var(--bg-surface-secondary)] p-3.5 rounded-lg border border-[var(--border-subtle)]">
                      <p className="text-xs font-medium text-[var(--text-muted)] mb-1">Contact</p>
                      <p className="text-sm text-[var(--text-primary)] font-medium">
                        {campDetail.contact_name && <span>{campDetail.contact_name}</span>}
                        {campDetail.contact_name && campDetail.contact_phone && <span> · </span>}
                        {campDetail.contact_phone && <span className="font-mono tabular-nums text-xs">{campDetail.contact_phone}</span>}
                      </p>
                    </div>
                  )}
                  {campDetail.registrationCount !== undefined && (
                    <div className="flex items-center justify-between text-sm bg-[var(--bg-surface-secondary)] rounded-lg p-3.5 border border-[var(--border-subtle)]">
                      <span className="text-[var(--text-muted)] font-medium">Registered</span>
                      <span className="font-semibold tabular-nums text-[var(--text-primary)]">{campDetail.registrationCount}{campDetail.target_units ? ` / ${campDetail.target_units}` : ''}</span>
                    </div>
                  )}
                </div>
                <div className="p-6 border-t border-[var(--border-subtle)]">
                  {!userProfile ? (
                    <p className="text-center text-xs text-[var(--text-muted)]">Sign in to register for this camp</p>
                  ) : !canRegister(userProfile) ? (
                    <p className="text-center text-xs text-[var(--text-muted)]">Only donors and requesters can register for camps</p>
                  ) : registrations.length > 0 ? (
                    <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-lg p-4 text-center">
                      <p className="text-emerald-600 dark:text-emerald-400 font-medium text-sm">You are registered for this camp</p>
                      <p className="text-[var(--text-muted)] text-xs tabular-nums mt-1">Registered {new Date(registrations[0].registered_at).toLocaleDateString('en-IN')}</p>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={handleRegister}
                      disabled={registering}
                      className="w-full bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] disabled:opacity-50 text-white py-3 rounded-lg font-medium text-sm transition-colors duration-150 cursor-pointer"
                      aria-label="Register for this camp"
                    >
                      {registering ? 'Registering…' : 'Register for camp'}
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      <HomeFooter />
    </div>
  );
};
