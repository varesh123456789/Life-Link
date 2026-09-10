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
    if (userProfile?.id && userProfile?.role === 'donor') fetchUserRegistrations();
  }, [userProfile]);

  const fetchCamps = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('blood_camps')
        .select('id, name, description, organization_name, address, city, date, start_time, end_time, target_units, contact_name, contact_phone, status, verified, created_at')
        .eq('verified', true).eq('status', 'upcoming').order('date', { ascending: true });
      if (error) throw error;
      setCamps(data || []);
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
  const [clearFilters, setClearFilters] = useState(false);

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
      if (userProfile?.role === 'donor') {
        const { data } = await supabase.from('camp_registrations').select('id, attendance_status, registered_at').eq('camp_id', camp.id).eq('donor_id', userProfile.id).maybeSingle();
        if (data) setRegistrations([data]);
      }
    } catch (err) { console.error('Error fetching detail:', err); }
    finally { setDetailLoading(false); }
  };

  const handleRegister = async () => {
    if (!selectedCamp || !userProfile) return;
    setRegistering(true);
    try {
      const { error } = await supabase.from('camp_registrations').insert({ camp_id: selectedCamp.id, donor_id: userProfile.id, attendance_status: 'registered' });
      if (error) {
        if (error.code === '23505') { alert('You are already registered for this camp.'); setRegistrations([{ id: 'existing', camp_id: selectedCamp.id, donor_id: userProfile.id, attendance_status: 'registered', registered_at: new Date().toISOString() }]); }
        else throw error;
      } else {
        setRegistrations([{ id: 'new', camp_id: selectedCamp.id, donor_id: userProfile.id, attendance_status: 'registered', registered_at: new Date().toISOString() }]);
        setRegisteredCampIds(prev => new Set([...prev, selectedCamp.id]));
        setCampDetail(prev => ({ ...prev, registrationCount: (prev.registrationCount || 0) + 1 }));
      }
    } catch (err) { console.error('Registration error:', err); alert('Failed to register. Please try again.'); }
    finally { setRegistering(false); }
  };

  const formatDate = (d) => new Date(d + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
  const formatTime = (t) => { const [h, m] = t.split(':'); const hr = parseInt(h); return `${hr % 12 || 12}:${m} ${hr >= 12 ? 'PM' : 'AM'}`; };

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <Navbar />
      <section className="relative overflow-hidden bg-gradient-to-br from-[#0a0a0a] to-[#1a1a2e] border-b border-[var(--border-subtle)]">
        <div className="absolute inset-0 opacity-30">
          <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-[var(--color-primary)] rounded-full mix-blend-multiply blur-[128px] opacity-20"></div>
          <div className="absolute bottom-1/4 right-1/4 w-64 h-64 bg-blue-500 rounded-full mix-blend-multiply blur-[128px] opacity-10"></div>
        </div>
        <div className="relative max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-24 text-center">
          <h1 className="text-3xl sm:text-4xl md:text-5xl font-extrabold tracking-tight mb-4">
            <span className="text-[var(--color-primary)]">Donate Together.</span> <span className="text-[var(--text-primary)]">Save Together.</span>
          </h1>
          <p className="text-[var(--text-muted)] text-sm sm:text-base max-w-xl mx-auto">Find blood donation camps near you and register to make a difference.</p>
        </div>
      </section>
      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
        <div className="flex flex-col sm:flex-row gap-3 mb-8 items-stretch">
          <div className="flex-1"><Input type="text" placeholder="Search camps, org, or city..." value={search} onChange={(e) => setSearch(e.target.value)} /></div>
          <div className="w-full sm:w-48"><Select value={cityFilter} onChange={(e) => setCityFilter(e.target.value)} options={CITIES.map(c => ({ value: c, label: c }))} /></div>
          <div className="w-full sm:w-48"><Input type="date" value={dateFilter} onChange={(e) => setDateFilter(e.target.value)} placeholder="Filter date" /></div>
          <button onClick={() => { setUpcomingOnly(o => !o); }} className={`w-full sm:w-auto px-3 py-2.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${upcomingOnly ? 'bg-[var(--color-primary)] text-white border-[var(--color-primary)]' : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:text-[var(--text-primary)]'}`}>
            {upcomingOnly ? 'Upcoming Only' : 'All Dates'}
          </button>
          {(search || cityFilter !== 'All Cities' || dateFilter || !upcomingOnly) && (
            <button onClick={() => { setSearch(''); setCityFilter('All Cities'); setDateFilter(''); setUpcomingOnly(true); }} className="text-xs font-bold text-[var(--color-primary)] hover:underline whitespace-nowrap cursor-pointer">Clear filters ✕</button>
          )}
        </div>
        {loading ? (
          <div className="flex justify-center py-16"><Spinner size="md" /></div>
        ) : filteredCamps.length === 0 ? (
          <div className="text-center py-16">
            <h3 className="text-xl font-bold text-[var(--text-primary)] mb-2">{camps.length === 0 ? 'Nothing scheduled yet.' : 'No camps found.'}</h3>
            <p className="text-[var(--text-muted)] text-sm">{camps.length === 0 ? 'New blood donation camps will appear here when they are announced.' : 'Try another city or date.'}</p>
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredCamps.map((camp, i) => {
              const day = new Date(camp.date + 'T00:00:00').getDate();
              const monthAbbr = new Date(camp.date + 'T00:00:00').toLocaleDateString('en-IN', { month: 'short' }).toUpperCase();
              return (
                <div key={camp.id} className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl p-5 hover:border-[var(--color-primary)] hover:shadow-xl transition-all duration-200 cursor-pointer group flex flex-col" style={{ animationDelay: `${i * 60}ms` }} onClick={() => openDetail(camp)}>
                  <div className="flex gap-4 mb-4">
                    <div className="shrink-0 w-14 h-14 flex flex-col items-center justify-center rounded-xl bg-gradient-to-br from-[var(--color-primary)] to-red-800 text-white shadow-lg">
                      <span className="text-lg font-extrabold leading-none">{day}</span>
                      <span className="text-[10px] font-bold uppercase tracking-widest">{monthAbbr}</span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="text-base font-extrabold text-[var(--text-primary)] group-hover:text-[var(--color-primary)] transition-colors truncate leading-tight">{camp.name}</h3>
                      <p className="text-xs text-[var(--text-muted)] mt-0.5 truncate">{camp.organization_name}</p>
                      <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)] mt-1 truncate">
                        <span className="font-medium text-[var(--text-primary)]">{camp.city}</span>
                        <span>·</span>
                        <span>{camp.address || camp.city}</span>
                      </div>
                      <div className="text-[10px] text-[var(--text-muted)] mt-0.5">{formatTime(camp.start_time)} — {formatTime(camp.end_time)}</div>
                    </div>
                    {camp.verified && <span className="shrink-0 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 self-start">Verified</span>}
                  </div>
                  {camp.target_units && (
                    <div className="mb-4">
                      <div className="flex justify-between text-[10px] mb-1"><span className="text-[var(--text-muted)]">Target: {camp.target_units} units</span></div>
                      <div className="h-2 bg-[var(--bg-surface-secondary)] rounded-full overflow-hidden border border-[var(--border-subtle)]"><div className="h-full bg-gradient-to-r from-[var(--color-primary)] to-red-700 rounded-full transition-all duration-500" style={{ width: `${Math.min(100, ((camp.registrationCount || 0) / camp.target_units * 100))}%` }}></div></div>
                    </div>
                  )}
                  <div className="mt-auto pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between gap-3">
                    <span className="text-xs font-bold text-[var(--text-muted)]">Registered</span>
                    <span className="text-xs font-bold text-[var(--text-primary)]">{camp.registrationCount || 0} / {camp.target_units || '—'}</span>
                  </div>
                  <button className={`w-full py-2.5 rounded-xl text-sm font-bold transition-all duration-200 mt-3 ${registeredCampIds.has(camp.id) ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 cursor-default' : 'bg-[var(--color-primary)] hover:bg-[var(--color-primary-dark)] text-white shadow-md hover:shadow-lg'}`} disabled={registeredCampIds.has(camp.id)}>
                    {registeredCampIds.has(camp.id) ? 'Registered ✓' : 'Register →'}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {selectedCamp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={(e) => { if (e.target === e.currentTarget) setSelectedCamp(null); }}>
          <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-2xl">
            {detailLoading ? <div className="flex justify-center py-16"><Spinner size="md" /></div> : campDetail && (
              <>
                <div className="p-6 border-b border-[var(--border-subtle)]">
                  <div className="flex justify-between items-start">
                    <div className="flex-1 min-w-0">
                      <h2 className="text-xl font-extrabold text-[var(--text-primary)]">{campDetail.name}</h2>
                      <p className="text-sm text-[var(--text-muted)] mt-1">{campDetail.organization_name}</p>
                    </div>
                    <button onClick={() => setSelectedCamp(null)} className="text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors shrink-0 ml-4">
                      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2"><path d="M6 18L18 6M6 6l12 12" /></svg>
                    </button>
                  </div>
                </div>
                <div className="p-6 space-y-5">
                  {campDetail.description && <p className="text-sm text-[var(--text-secondary)] leading-relaxed">{campDetail.description}</p>}
                  <div className="grid grid-cols-2 gap-3">
                    <div className="bg-[var(--bg-surface-secondary)] p-3 rounded-xl border border-[var(--border-subtle)]">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)] mb-1">Date</p>
                      <p className="text-sm font-bold text-[var(--text-primary)]">{formatDate(campDetail.date)}</p>
                    </div>
                    <div className="bg-[var(--bg-surface-secondary)] p-3 rounded-xl border border-[var(--border-subtle)]">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)] mb-1">Time</p>
                      <p className="text-sm font-bold text-[var(--text-primary)]">{formatTime(campDetail.start_time)} — {formatTime(campDetail.end_time)}</p>
                    </div>
                    <div className="bg-[var(--bg-surface-secondary)] p-3 rounded-xl border border-[var(--border-subtle)]">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)] mb-1">Location</p>
                      <p className="text-sm font-bold text-[var(--text-primary)]">{campDetail.address}, {campDetail.city}</p>
                    </div>
                    {campDetail.target_units && (
                      <div className="bg-[var(--bg-surface-secondary)] p-3 rounded-xl border border-[var(--border-subtle)]">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)] mb-1">Target</p>
                        <p className="text-sm font-bold text-[var(--text-primary)]">{campDetail.target_units} units</p>
                      </div>
                    )}
                  </div>
                  {(campDetail.contact_name || campDetail.contact_phone) && (
                    <div className="bg-[var(--bg-surface-secondary)] p-3 rounded-xl border border-[var(--border-subtle)]">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)] mb-1">Contact</p>
                      <p className="text-sm text-[var(--text-primary)]">
                        {campDetail.contact_name && <span>{campDetail.contact_name}</span>}
                        {campDetail.contact_name && campDetail.contact_phone && <span> · </span>}
                        {campDetail.contact_phone && <span className="font-mono">{campDetail.contact_phone}</span>}
                      </p>
                    </div>
                  )}
                  {campDetail.registrationCount !== undefined && (
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-[var(--text-muted)]">Registered</span>
                      <span className="font-bold text-[var(--text-primary)]">{campDetail.registrationCount}{campDetail.target_units ? ` / ${campDetail.target_units}` : ''}</span>
                    </div>
                  )}
                </div>
                <div className="p-6 border-t border-[var(--border-subtle)]">
                  {!userProfile ? (
                    <p className="text-center text-xs text-[var(--text-muted)]">Sign in as a donor to register.</p>
                  ) : userProfile.role !== 'donor' ? (
                    <p className="text-center text-xs text-[var(--text-muted)]">Only donors can register for camps.</p>
                  ) : registrations.length > 0 ? (
                    <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-xl p-4 text-center">
                      <p className="text-emerald-400 font-bold text-sm">You are registered for this camp</p>
                      <p className="text-[var(--text-muted)] text-xs mt-1">Registered {new Date(registrations[0].registered_at).toLocaleDateString('en-IN')}</p>
                    </div>
                  ) : (
                    <button onClick={handleRegister} disabled={registering} className="w-full bg-[var(--color-primary)] hover:bg-[var(--color-primary-dark)] disabled:opacity-50 text-white py-3 rounded-xl font-bold text-sm transition-all duration-200">
                      {registering ? 'Registering...' : 'Register for Camp'}
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      <footer className="py-8 text-center text-xs text-[var(--text-muted)] border-t border-[var(--border-subtle)]">
        {new Date().getFullYear()} LifeLink. National Emergency Blood Donation Network.
      </footer>
    </div>
  );
};
