import { useState, useEffect, useMemo } from 'react';
import { supabase } from '../lib/supabaseClient';
import { useAuth } from '../context/AuthContext';
import { Navbar } from '../components/common/Navbar';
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
      const { data, error } = await supabase
        .from('blood_camps')
        .select('id, name, description, organization_name, address, city, date, start_time, end_time, target_units, contact_name, contact_phone, status, verified, created_at')
        .eq('verified', true).order('date', { ascending: true });
      if (error) throw error;
      const campList = data || [];
      // Fetch actual registration counts per camp from source of truth
      const counts = {};
      try {
        const { data: regData } = await supabase.from('camp_registrations').select('camp_id');
        if (regData) {
          regData.forEach(r => { counts[r.camp_id] = (counts[r.camp_id] || 0) + 1; });
        }
      } catch (e) { console.error('Registration count fetch error:', e); }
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
      const { count } = await supabase.from('camp_registrations').select('id', { count: 'exact', head: true }).eq('camp_id', camp.id);
      setCampDetail({ ...camp, registrationCount: count || 0 });
      if (userProfile?.id) {
        const { data } = await supabase.from('camp_registrations').select('id, attendance_status, registered_at').eq('camp_id', camp.id).eq('donor_id', userProfile.id).maybeSingle();
        if (data) setRegistrations([data]);
      }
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

  const formatDate = (d) => new Date(d + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
  const formatTime = (t) => { const [h, m] = t.split(':'); const hr = parseInt(h); return `${hr % 12 || 12}:${m} ${hr >= 12 ? 'PM' : 'AM'}`; };

  return (
    <div className="min-h-screen bg-[#f8f6f3] dark:bg-[#0c0c12] text-[#1a1a1a] dark:text-[#f0ede8]">
      <Navbar />
      {/* Hero — compact, connected */}
      <section className="relative overflow-hidden bg-gradient-to-br from-[#0a0a0a] to-[#1a1a2e] border-b border-[rgba(255,255,255,0.08)]">
        <div className="absolute inset-0 opacity-30 pointer-events-none">
          <div className="absolute top-[-20%] left-[-10%] w-[28rem] h-[28rem] bg-[var(--color-primary)] rounded-full blur-[120px] opacity-20 mix-blend-multiply"></div>
          <div className="absolute bottom-[-20%] right-[-10%] w-64 h-64 bg-blue-400 rounded-full blur-[100px] opacity-10 mix-blend-multiply"></div>
        </div>
        <div className="relative max-w-6xl mx-auto px-4 sm:px-6 py-14 sm:py-16 text-center">
          <h1 className="text-3xl sm:text-4xl md:text-5xl font-extrabold tracking-tight leading-[1.1] mb-3">
            <span className="text-[var(--color-primary)]">Donate Together.</span> <span className="text-[#f0ede8]">Save Together.</span>
          </h1>
          <p className="text-[#b8b4ab] text-sm sm:text-base max-w-lg mx-auto">Find verified blood donation camps near you and register to make a life-saving difference.</p>
        </div>
      </section>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-10 sm:py-14">
        {/* Filter / Search — cohesive control area */}
        <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl p-4 sm:p-5 shadow-sm dark:shadow-none mb-10">
          <div className="flex flex-col lg:flex-row gap-3 items-stretch">
            <div className="flex-1 min-w-0">
              <label htmlFor="camp-search" className="block text-[10px] font-extrabold uppercase tracking-wider text-[var(--text-muted)] mb-1.5">Search</label>
              <Input id="camp-search" type="text" placeholder="Camp, organization, or city…" value={search} onChange={(e) => setSearch(e.target.value)} className="w-full h-11" />
            </div>
            <div className="w-full lg:w-48">
              <label htmlFor="camp-city" className="block text-[10px] font-extrabold uppercase tracking-wider text-[var(--text-muted)] mb-1.5">City</label>
              <Select id="camp-city" value={cityFilter} onChange={(e) => setCityFilter(e.target.value)} options={CITIES.map(c => ({ value: c, label: c }))} className="w-full h-11" />
            </div>
            <div className="w-full lg:w-48">
              <label htmlFor="camp-date" className="block text-[10px] font-extrabold uppercase tracking-wider text-[var(--text-muted)] mb-1.5">Date</label>
              <Input id="camp-date" type="date" value={dateFilter} onChange={(e) => setDateFilter(e.target.value)} className="w-full h-11" />
            </div>
            <div className="flex items-end gap-2">
              <button onClick={() => setUpcomingOnly(o => !o)} className={`h-11 px-4 rounded-xl text-xs font-extrabold border transition-all cursor-pointer whitespace-nowrap ${upcomingOnly ? 'bg-[var(--color-primary)] text-white border-[var(--color-primary)] shadow-md' : 'bg-transparent text-[var(--text-secondary)] border-[var(--border-subtle)] hover:text-[var(--text-primary)]'}`} aria-pressed={upcomingOnly}>
                {upcomingOnly ? 'Upcoming Only' : 'All Dates'}
              </button>
              {(search || cityFilter !== 'All Cities' || dateFilter || !upcomingOnly) && (
                <button onClick={() => { setSearch(''); setCityFilter('All Cities'); setDateFilter(''); setUpcomingOnly(true); }} className="h-11 px-3 rounded-xl text-xs font-bold text-[var(--color-primary)] hover:underline whitespace-nowrap cursor-pointer transition-colors" aria-label="Clear filters">Clear ✕</button>
              )}
            </div>
          </div>
          <div className="flex flex-wrap gap-2 mt-4 pt-3 border-t border-[var(--border-subtle)] text-[11px] font-bold text-[var(--text-muted)]">
            <span>Active:</span>
            {search && <span className="inline-flex items-center gap-1 bg-[var(--bg-surface-secondary)] border border-[var(--border-subtle)] rounded-full px-2 py-0.5 text-[10px]">{search}</span>}
            {cityFilter !== 'All Cities' && <span className="inline-flex items-center gap-1 bg-[var(--bg-surface-secondary)] border border-[var(--border-subtle)] rounded-full px-2 py-0.5 text-[10px]">{cityFilter}</span>}
            {dateFilter && <span className="inline-flex items-center gap-1 bg-[var(--bg-surface-secondary)] border border-[var(--border-subtle)] rounded-full px-2 py-0.5 text-[10px]">{dateFilter}</span>}
            {!upcomingOnly && <span className="inline-flex items-center gap-1 bg-[var(--bg-surface-secondary)] border border-[var(--border-subtle)] rounded-full px-2 py-0.5 text-[10px]">All dates</span>}
          </div>
        </div>

        {loading ? (
          <div className="flex justify-center py-16"><Spinner size="md" /></div>
        ) : filteredCamps.length === 0 ? (
          <div className="text-center py-16 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl">
            <h3 className="text-xl font-extrabold text-[var(--text-primary)] mb-2">{camps.length === 0 ? 'Nothing scheduled yet.' : 'No camps found.'}</h3>
            <p className="text-[var(--text-muted)] text-sm">{camps.length === 0 ? 'New blood donation camps will appear here when they are announced.' : 'Try another city or date.'}</p>
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredCamps.map((camp, i) => {
              const day = new Date(camp.date + 'T00:00:00').getDate();
              const monthAbbr = new Date(camp.date + 'T00:00:00').toLocaleDateString('en-IN', { month: 'short' }).toUpperCase();
              const regCount = camp.registrationCount || 0;
              const progress = camp.target_units ? Math.min(100, (regCount / camp.target_units) * 100) : 0;
              return (
                <article key={camp.id} className="group bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl p-6 shadow-[0_2px_8px_rgba(0,0,0,0.04)] dark:shadow-none hover:shadow-xl hover:border-[var(--color-primary)] hover:-translate-y-0.5 transition-all duration-200 cursor-pointer flex flex-col" onClick={() => openDetail(camp)} aria-label={`${camp.name}, ${camp.city}, ${formatDate(camp.date)}`}>
                  <div className="flex gap-4 mb-4 items-start">
                    <div className="shrink-0 w-16 h-16 flex flex-col items-center justify-center rounded-xl bg-gradient-to-br from-[var(--color-primary)] to-[#8b1e1e] text-white shadow-lg" aria-label={`${day} ${monthAbbr}`}>
                      <span className="text-2xl font-extrabold leading-none">{day}</span>
                      <span className="text-[10px] font-extrabold uppercase tracking-[0.15em] mt-0.5">{monthAbbr}</span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="text-lg font-extrabold text-[var(--text-primary)] group-hover:text-[var(--color-primary)] transition-colors truncate leading-snug">{camp.name}</h3>
                      <p className="text-xs text-[var(--text-secondary)] mt-0.5 truncate font-medium">{camp.organization_name}</p>
                      <div className="flex items-center gap-2 text-xs text-[var(--text-muted)] mt-1.5 truncate">
                        <span className="font-bold text-[var(--text-primary)]">{camp.city}</span>
                        <span className="opacity-60">·</span>
                        <span className="truncate">{camp.address || camp.city}</span>
                      </div>
                      <div className="text-xs text-[var(--text-secondary)] mt-1">{formatTime(camp.start_time)} — {formatTime(camp.end_time)}</div>
                    </div>
                    {camp.verified && <span className="shrink-0 text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 self-start">Verified</span>}
                  </div>

                  {camp.target_units && (
                    <div className="mb-4">
                      <div className="flex justify-between text-[11px] font-bold mb-1.5">
                        <span className="text-[var(--text-muted)]">Target: <span className="text-[var(--text-primary)]">{camp.target_units}</span> units</span>
                        <span className="text-[var(--text-secondary)]">{regCount} registered</span>
                      </div>
                      <div className="h-2 bg-[var(--bg-surface-secondary)] rounded-full overflow-hidden border border-[var(--border-subtle)]" aria-label={`Registration progress ${Math.round(progress)}%`}>
                        <div className="h-full bg-gradient-to-r from-[var(--color-primary)] to-[#9a2222] rounded-full transition-all duration-700" style={{ width: `${progress}%` }}></div>
                      </div>
                    </div>
                  )}

                  <div className="mt-auto pt-4 border-t border-[var(--border-subtle)]">
                    <button className={`w-full py-3 rounded-xl text-sm font-extrabold transition-all duration-200 shadow-sm ${registeredCampIds.has(camp.id) ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 cursor-default' : 'bg-[var(--color-primary)] hover:bg-[#8b1e1e] text-white hover:shadow-lg hover:-translate-y-0.5'}`} disabled={registeredCampIds.has(camp.id)} aria-label={registeredCampIds.has(camp.id) ? 'Already registered' : `Register for ${camp.name}`}>
                      {registeredCampIds.has(camp.id) ? 'Registered ✓' : 'Register →'}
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
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0a0a10]/70 backdrop-blur-md" onClick={(e) => { if (e.target === e.currentTarget) setSelectedCamp(null); }} role="dialog" aria-modal="true" aria-label={`Camp details for ${selectedCamp.name}`}>
          <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-2xl">
            {detailLoading ? <div className="flex justify-center py-16"><Spinner size="md" /></div> : campDetail && (
              <>
                <div className="p-6 border-b border-[var(--border-subtle)]">
                  <div className="flex justify-between items-start gap-3">
                    <div className="flex-1 min-w-0">
                      <h2 className="text-xl font-extrabold text-[var(--text-primary)] leading-snug">{campDetail.name}</h2>
                      <p className="text-sm text-[var(--text-muted)] mt-1">{campDetail.organization_name}</p>
                    </div>
                    <button onClick={() => setSelectedCamp(null)} className="text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors shrink-0" aria-label="Close camp details">
                      <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2"><path d="M6 18L18 6M6 6l12 12" /></svg>
                    </button>
                  </div>
                </div>
                <div className="p-6 space-y-5">
                  {campDetail.description && <p className="text-sm text-[var(--text-secondary)] leading-relaxed">{campDetail.description}</p>}
                  <div className="grid grid-cols-2 gap-3">
                    <div className="bg-[var(--bg-surface-secondary)] p-3 rounded-xl border border-[var(--border-subtle)]">
                      <p className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--text-muted)] mb-1">Date</p>
                      <p className="text-sm font-extrabold text-[var(--text-primary)]">{formatDate(campDetail.date)}</p>
                    </div>
                    <div className="bg-[var(--bg-surface-secondary)] p-3 rounded-xl border border-[var(--border-subtle)]">
                      <p className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--text-muted)] mb-1">Time</p>
                      <p className="text-sm font-extrabold text-[var(--text-primary)]">{formatTime(campDetail.start_time)} — {formatTime(campDetail.end_time)}</p>
                    </div>
                    <div className="bg-[var(--bg-surface-secondary)] p-3 rounded-xl border border-[var(--border-subtle)]">
                      <p className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--text-muted)] mb-1">Location</p>
                      <p className="text-sm font-bold text-[var(--text-primary)]">{campDetail.address}, {campDetail.city}</p>
                    </div>
                    {campDetail.target_units && (
                      <div className="bg-[var(--bg-surface-secondary)] p-3 rounded-xl border border-[var(--border-subtle)]">
                        <p className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--text-muted)] mb-1">Target</p>
                        <p className="text-sm font-bold text-[var(--text-primary)]">{campDetail.target_units} units</p>
                      </div>
                    )}
                  </div>
                  {(campDetail.contact_name || campDetail.contact_phone) && (
                    <div className="bg-[var(--bg-surface-secondary)] p-3 rounded-xl border border-[var(--border-subtle)]">
                      <p className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--text-muted)] mb-1">Contact</p>
                      <p className="text-sm text-[var(--text-primary)] font-medium">
                        {campDetail.contact_name && <span>{campDetail.contact_name}</span>}
                        {campDetail.contact_name && campDetail.contact_phone && <span> · </span>}
                        {campDetail.contact_phone && <span className="font-mono text-xs">{campDetail.contact_phone}</span>}
                      </p>
                    </div>
                  )}
                  {campDetail.registrationCount !== undefined && (
                    <div className="flex items-center justify-between text-sm bg-[var(--bg-surface-secondary)] rounded-xl p-3 border border-[var(--border-subtle)]">
                      <span className="text-[var(--text-muted)] font-medium">Registered</span>
                      <span className="font-extrabold text-[var(--text-primary)]">{campDetail.registrationCount}{campDetail.target_units ? ` / ${campDetail.target_units}` : ''}</span>
                    </div>
                  )}
                </div>
                <div className="p-6 border-t border-[var(--border-subtle)]">
                  {!userProfile ? (
                    <p className="text-center text-xs text-[var(--text-muted)]">Sign in to register for this camp.</p>
                  ) : !canRegister(userProfile) ? (
                    <p className="text-center text-xs text-[var(--text-muted)]">Only donors and requesters can register for camps.</p>
                  ) : registrations.length > 0 ? (
                    <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-xl p-4 text-center">
                      <p className="text-emerald-600 dark:text-emerald-400 font-extrabold text-sm">You are registered for this camp</p>
                      <p className="text-[var(--text-muted)] text-xs mt-1">Registered {new Date(registrations[0].registered_at).toLocaleDateString('en-IN')}</p>
                    </div>
                  ) : (
                    <button onClick={handleRegister} disabled={registering} className="w-full bg-[var(--color-primary)] hover:bg-[#8b1e1e] disabled:opacity-50 text-white py-3.5 rounded-xl font-extrabold text-sm transition-all duration-200 shadow-md hover:shadow-xl" aria-label="Register for this camp">
                      {registering ? 'Registering…' : 'Register for Camp'}
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      <footer className="py-8 text-center text-xs text-[var(--text-muted)] border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
        {new Date().getFullYear()} LifeLink. National Emergency Blood Donation Network.
      </footer>
    </div>
  );
};
