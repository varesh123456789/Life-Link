import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../context/AuthContext';
import { Navbar } from '../../components/common/Navbar';
import { Button } from '../../components/common/Button';
import { Badge } from '../../components/common/Badge';
import { supabase } from '../../lib/supabaseClient';

const STATUS_COLOR = {
  open:        'bg-[var(--color-primary)]/10 text-[var(--color-primary)] border-[var(--color-primary)]/20',
  matched:     'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20',
  fulfilled:   'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20',
  cancelled:   'bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/20',
};

const URGENCY_COLOR = {
  critical: 'text-[var(--color-primary)]',
  high: 'text-amber-600 dark:text-amber-400',
  normal: 'text-[var(--text-muted)]',
};

export const RequesterDashboardPage = () => {
  const { userProfile } = useAuth();
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await supabase.from('blood_requests').select('*').eq('requester_id', userProfile?.id).order('created_at', { ascending: false });
      setRequests(data || []);
      if (data?.length) setSelectedId(data[0].id);
    } finally { setLoading(false); }
  }, [userProfile?.id]);

  useEffect(() => { if (userProfile?.id) load(); }, [load, userProfile?.id]);

  const active = requests.find(r => r.status === 'open' || r.status === 'matched');
  const fulfilled = requests.filter(r => r.status === 'fulfilled').length;
  const openCount = requests.filter(r => r.status === 'open').length;

  const selected = requests.find(r => r.id === selectedId) || active || requests[0];

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] transition-colors">
      <Navbar />

      {/* Header --- editorial, not a template */}
      <header className="max-w-6xl mx-auto px-6 pt-10 pb-6">
        <div className="flex items-end justify-between gap-6 flex-wrap">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[var(--text-muted)] mb-2">Requester Portal</p>
            <h1 className="text-4xl sm:text-5xl font-extrabold tracking-[-0.05em] leading-[1.05]" style={{ fontFamily: 'var(--font-display)' }}>
              <span className="text-[var(--text-primary)]">Blood</span> <span className="text-[var(--color-primary)]">Request</span>
            </h1>
            <p className="mt-2 text-base text-[var(--text-muted)] max-w-lg">Emergency coordination. Every request tracked, every status visible. No hidden steps.</p>
          </div>
          <div className="text-right hidden sm:block">
            <p className="text-3xl font-extrabold leading-none">{userProfile?.name || 'Requester'}</p>
            <p className="text-xs text-[var(--text-muted)] mt-1">{userProfile?.role || 'requester'} · {userProfile?.city || ''}</p>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-6 pb-24">
        {/* Top row: stats (compact, not 4 identical cards) + primary CTA */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 mb-10" aria-label="Overview">
          {/* Compact stat summary — editorial, not hero-metric template */}
          <div className="lg:col-span-3 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl p-6 shadow-sm">
            <div className="flex items-baseline gap-3 mb-1">
              <span className="text-5xl font-extrabold tracking-[-0.06em] leading-none">{requests.length}</span>
              <span className="text-sm font-medium text-[var(--text-muted)]">requests</span>
            </div>
            <div className="text-sm text-[var(--text-muted)]">{openCount > 0 ? `${openCount} active` : 'No active requests'} · {fulfilled} fulfilled</div>
            <div className="mt-4 flex gap-2 text-xs font-medium">
              <span className="inline-flex items-center gap-1.5"><span className="w-1.5 h-1.5 rounded-full bg-[var(--color-primary)]" /> Open</span>
              <span className="inline-flex items-center gap-1.5"><span className="w-1.5 h-1.5 rounded-full bg-amber-500" /> Matched</span>
              <span className="inline-flex items-center gap-1.5"><span className="w-1.5 h-1.5 rounded-full bg-emerald-500" /> Fulfilled</span>
            </div>
          </div>

          {/* Primary action — large, contextual */}
          <div className="lg:col-span-5 bg-gradient-to-br from-[var(--color-primary)]/10 to-[var(--color-primary)]/[0.03] border border-[var(--color-primary)]/20 rounded-2xl p-6 flex flex-col justify-between shadow-sm relative overflow-hidden">
            <div className="absolute top-0 right-0 w-32 h-32 bg-[var(--color-primary)]/10 rounded-full -translate-y-1/2 translate-x-1/3" aria-hidden="true" />
            <div>
              <h2 className="text-xl font-bold tracking-tight mb-2">Need blood now?</h2>
              <p className="text-sm text-[var(--text-muted)] leading-relaxed">Create a request, specify urgency, and connect with verified donors in your network.</p>
            </div>
            <Button className="mt-5 w-fit bg-[var(--color-primary)] text-white hover:brightness-110 shadow-lg shadow-[var(--color-primary)]/20">Create Blood Request</Button>
          </div>

          {/* Active request micro-panel */}
          <div className="lg:col-span-4 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl p-6 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-bold uppercase tracking-[0.15em] text-[var(--text-muted)]">Active Request</h3>
              {active && <Badge className="text-xs">{active.blood_group}</Badge>}
            </div>
            {active ? (
              <div>
                <div className="text-3xl font-extrabold tracking-[-0.05em]">{active.blood_group} <span className="text-xl font-bold text-[var(--text-muted)]">· {active.units} unit{active.units > 1 ? 's' : ''}</span></div>
                <div className={`mt-2 text-sm font-bold ${URGENCY_COLOR[active.urgency] || URGENCY_COLOR.normal} uppercase tracking-wide`}>{active.urgency || 'Normal'} urgency</div>
                <div className="mt-3 text-sm text-[var(--text-secondary)]">{active.note ? active.note.split('\n')[0] : 'Waiting for donor response'}</div>
              </div>
            ) : (
              <p className="text-sm text-[var(--text-muted)]">No active request right now.</p>
            )}
          </div>
        </section>

        {/* Main editorial split: request list + detail */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6" aria-label="Requests">
          {/* Left: request timeline/list */}
          <div className="lg:col-span-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-extrabold tracking-tight">My Requests</h2>
              <span className="text-xs text-[var(--text-muted)]">{requests.length} total</span>
            </div>

            {loading ? (
              <div className="animate-pulse space-y-3">
                {[1,2,3].map(i => <div key={i} className="h-16 bg-[var(--bg-surface-2)] rounded-xl" />)}
              </div>
            ) : requests.length === 0 ? (
              <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl p-10 text-center">
                <div className="text-4xl mb-3" aria-hidden>•</div>
                <h3 className="font-bold text-lg mb-1">No blood requests yet</h3>
                <p className="text-sm text-[var(--text-muted)] mb-4">Create your first request to start coordination.</p>
                <Button>Create Blood Request</Button>
              </div>
            ) : (
              <div className="space-y-3">
                {requests.map(r => {
                  const isSelected = r.id === selectedId;
                  return (
                    <button
                      key={r.id}
                      onClick={() => setSelectedId(r.id)}
                      className={`w-full text-left bg-[var(--bg-surface)] border rounded-xl p-4 transition-all hover:shadow-md ${isSelected ? 'border-[var(--color-primary)]/60 ring-1 ring-[var(--color-primary)]/10' : 'border-[var(--border-subtle)] hover:border-[var(--border-medium)]'}`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <div className="flex items-center gap-2">
                          <span className="text-lg font-extrabold">{r.blood_group}</span>
                          <Badge className={`text-[10px] ${STATUS_COLOR[r.status] || ''}`}>{r.status}</Badge>
                        </div>
                        <span className="text-xs text-[var(--text-muted)]">{new Date(r.created_at).toLocaleDateString('en-IN')}</span>
                      </div>
                      <div className="text-sm text-[var(--text-secondary)]">{r.units} unit{r.units > 1 ? 's' : ''} · {r.dest_city || 'Unknown facility'}</div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right: selected request detail + journey */}
          <div className="lg:col-span-7">
            {selected ? (
              <article className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-3xl p-8 shadow-sm relative overflow-hidden">
                {/* Top decorative line — not a gradient block */}
                <div className="absolute top-0 left-8 right-8 h-px bg-gradient-to-r from-transparent via-[var(--color-primary)]/30 to-transparent" aria-hidden="true" />

                <div className="flex items-start justify-between gap-4 mb-6">
                  <div>
                    <div className="flex items-center gap-3 mb-2">
                      <h2 className="text-3xl font-extrabold tracking-[-0.05em]">{selected.blood_group}</h2>
                      <span className={`text-xs font-bold uppercase tracking-widest px-2.5 py-0.5 rounded-full border ${STATUS_COLOR[selected.status] || ''}`}>{selected.status}</span>
                    </div>
                    <p className="text-sm text-[var(--text-muted)]">Created {new Date(selected.created_at).toLocaleString('en-IN')}</p>
                  </div>
                  <div className="text-right">
                    <div className="text-4xl font-extrabold leading-none">{selected.units}</div>
                    <div className="text-xs text-[var(--text-muted)]">unit{selected.units > 1 ? 's' : ''} required</div>
                  </div>
                </div>

                {/* Urgency indicator */}
                <div className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full border text-xs font-bold uppercase tracking-wider mb-6 ${URGENCY_COLOR[selected.urgency] || URGENCY_COLOR.normal} bg-[var(--bg-canvas)]`}>
                  <span className="w-1.5 h-1.5 rounded-full bg-current" />
                  {selected.urgency || 'Normal'} urgency
                </div>

                {/* Status journey — only real stages */}
                <div className="mb-8" aria-label="Status journey">
                  <h3 className="text-xs font-bold uppercase tracking-[0.15em] text-[var(--text-muted)] mb-4">Progress</h3>
                  <div className="flex items-center gap-2">
                    {['requested','matched','donor_accepted','fulfilled'].map((s, i) => {
                      const done = ['requested','matched','donor_accepted','fulfilled'].indexOf(selected.status) >= i;
                      const active = selected.status === s;
                      return (
                        <div key={s} className="flex items-center gap-2 flex-1 min-w-0">
                          <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-extrabold shrink-0 ${done ? 'bg-[var(--color-primary)] text-white' : 'bg-[var(--bg-canvas)] text-[var(--text-muted)] border border-[var(--border-subtle)]'}`}>{done ? '✓' : i+1}</div>
                          <span className={`text-xs font-medium capitalize hidden sm:block ${done ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)]'}`}>{s.replace('_',' ')}</span>
                          {i < 3 && <div className={`h-px flex-1 ${done ? 'bg-[var(--color-primary)]' : 'bg-[var(--border-subtle)]'}`} />}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Details grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
                  <div>
                    <div className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-1">Facility / Hospital</div>
                    <div className="text-sm font-medium">{selected.note ? selected.note.split('\n')[0].replace(/\[BloodBank:.*?\]/, '').trim() || 'Not specified' : 'Not specified'}</div>
                  </div>
                  <div>
                    <div className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-1">Destination</div>
                    <div className="text-sm font-medium">{selected.dest_city || '—'}, {selected.dest_state || '—'}</div>
                  </div>
                </div>

                <div className="flex gap-3">
                  <Button>View Request Details</Button>
                  <Button variant="secondary">Contact Support</Button>
                </div>
              </article>
            ) : (
              <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-3xl p-10 text-center">
                <h3 className="font-bold text-lg">Select a request to view details</h3>
                <p className="text-sm text-[var(--text-muted)]">Click any request from the list on the left.</p>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};
