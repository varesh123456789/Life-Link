import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../../lib/supabaseClient';
import { useAuth } from '../../context/AuthContext';
import { Navbar } from '../../components/common/Navbar';
import { Card } from '../../components/common/Card';
import { Button } from '../../components/common/Button';
import { Spinner } from '../../components/common/Spinner';
import { Input } from '../../components/common/Input';
import { Select } from '../../components/common/Select';

export const OrganizerDashboardPage = () => {
  const { userProfile, user } = useAuth();
  const [camps, setCamps] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedCampId, setSelectedCampId] = useState(null);
  const [registrations, setRegistrations] = useState([]);
  const [regsLoading, setRegsLoading] = useState(false);
  const [updatingId, setUpdatingId] = useState(null);

  // Create Camp Modal state
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState(null);
  const [formData, setFormData] = useState({
    name: '',
    organization_name: '',
    description: '',
    address: '',
    city: '',
    date: '',
    start_time: '',
    end_time: '',
    target_units: '',
    contact_name: '',
    contact_phone: '',
  });

  const fetchCamps = useCallback(async () => {
    if (!userProfile?.id) return;
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('blood_camps')
        .select('id, name, organization_name, date, city, status, verified')
        .eq('organizer_id', userProfile.id)
        .order('date', { ascending: false });
      if (error) throw error;
      setCamps(data || []);
    } catch (err) { console.error('Error fetching organizer camps:', err); }
    finally { setLoading(false); }
  }, [userProfile]);

  useEffect(() => { fetchCamps(); }, [fetchCamps]);

  const openCamp = async (campId) => {
    setSelectedCampId(campId);
    setRegsLoading(true);
    try {
      const { data, error } = await supabase
        .from('camp_registrations')
        .select('id, donor_id, attendance_status, registered_at, users(name, email)')
        .eq('camp_id', campId)
        .order('registered_at', { ascending: true });
      if (error) throw error;
      setRegistrations(data || []);
    } catch (err) { console.error('Error fetching registrations:', err); setRegistrations([]); }
    finally { setRegsLoading(false); }
  };

  const updateAttendance = async (regId, status) => {
    setUpdatingId(regId);
    try {
      const { error } = await supabase.from('camp_registrations').update({ attendance_status: status }).eq('id', regId);
      if (error) throw error;
      setRegistrations(prev => prev.map(r => r.id === regId ? { ...r, attendance_status: status } : r));
    } catch (err) { console.error('Update failed:', err); alert('Failed to update attendance.'); }
    finally { setUpdatingId(null); }
  };

  // Create Camp
  const handleCreateCamp = async (e) => {
    e.preventDefault();
    setCreateError(null);
    setCreating(true);

    // Validation
    const errors = [];
    if (!formData.name.trim()) errors.push('Camp Name is required');
    if (!formData.organization_name.trim()) errors.push('Organization Name is required');
    if (!formData.address.trim()) errors.push('Address is required');
    if (!formData.city.trim()) errors.push('City is required');
    if (!formData.date) errors.push('Date is required');
    if (!formData.start_time) errors.push('Start Time is required');
    if (!formData.end_time) errors.push('End Time is required');
    if (!formData.contact_name.trim()) errors.push('Contact Name is required');
    if (!formData.contact_phone.trim()) errors.push('Contact Phone is required');
    if (!formData.target_units || parseInt(formData.target_units) <= 0) errors.push('Target Units must be a positive number');

    // Date validation - prevent past dates
    const today = new Date().toISOString().split('T')[0];
    if (formData.date && formData.date < today) {
      errors.push('Camp date cannot be in the past');
    }

    // Time validation
    if (formData.start_time && formData.end_time && formData.start_time >= formData.end_time) {
      errors.push('End Time must be after Start Time');
    }

    if (errors.length > 0) {
      setCreateError(errors.join('. '));
      setCreating(false);
      return;
    }

    try {
      const { data, error } = await supabase
        .from('blood_camps')
        .insert({
          organizer_id: userProfile.id,
          organization_name: formData.organization_name.trim(),
          name: formData.name.trim(),
          description: formData.description.trim() || null,
          address: formData.address.trim(),
          city: formData.city.trim(),
          date: formData.date,
          start_time: formData.start_time,
          end_time: formData.end_time,
          target_units: parseInt(formData.target_units) || null,
          contact_name: formData.contact_name.trim(),
          contact_phone: formData.contact_phone.trim(),
          status: 'upcoming',
          verified: false,
        })
        .select()
        .single();

      if (error) throw error;

      // Success - reset form, close modal, refresh list
      setFormData({
        name: '', organization_name: '', description: '', address: '', city: '',
        date: '', start_time: '', end_time: '', target_units: '',
        contact_name: '', contact_phone: '',
      });
      setShowCreateModal(false);
      await fetchCamps();
    } catch (err) {
      console.error('Create camp error:', err);
      setCreateError(err.message || 'Failed to create camp. Please try again.');
    } finally {
      setCreating(false);
    }
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const formatDate = (d) => d ? new Date(d + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
  const formatTime = (t) => { if (!t) return ''; const [h, m] = t.split(':'); const hr = parseInt(h); return `${hr % 12 || 12}:${m} ${hr >= 12 ? 'PM' : 'AM'}`; };

  const selectedCamp = camps.find(c => c.id === selectedCampId);
  const attendedCount = registrations.filter(r => r.attendance_status === 'attended').length;

  const getRegCount = async (campId) => {
    try {
      const { count } = await supabase.from('camp_registrations').select('id', { count: 'exact', head: true }).eq('camp_id', campId);
      return count || 0;
    } catch { return 0; }
  };

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <Navbar />
      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-10">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
          <div>
            <h1 className="text-2xl font-extrabold mb-1">Camp Organizer Dashboard</h1>
            <p className="text-[var(--text-muted)] text-sm">Manage attendance for your blood donation camps.</p>
          </div>
          <Button
            variant="primary"
            size="md"
            onClick={() => setShowCreateModal(true)}
            disabled={creating}
            loading={creating}
          >
            + Create Blood Camp
          </Button>
        </div>

        {loading ? (
          <div className="flex justify-center py-16"><Spinner size="md" /></div>
        ) : camps.length === 0 ? (
          <Card className="text-center py-12">
            <p className="text-sm text-[var(--text-muted)] mb-4">No camps organized yet.</p>
            <Button variant="primary" onClick={() => setShowCreateModal(true)}>Create Your First Camp</Button>
          </Card>
        ) : !selectedCampId ? (
          <div className="grid md:grid-cols-2 gap-4">
            {camps.map(camp => (
              <button key={camp.id} onClick={() => openCamp(camp.id)} className="text-left bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl p-5 hover:border-[var(--color-primary)] hover:shadow-md transition-all cursor-pointer">
                <div className="flex justify-between items-start mb-2">
                  <h3 className="font-bold text-[var(--text-primary)] truncate">{camp.name}</h3>
                  <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${camp.verified ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' : 'bg-yellow-500/10 text-yellow-400 border border-yellow-500/20'}`}>
                    {camp.verified ? 'Verified' : 'Pending'}
                  </span>
                </div>
                <p className="text-xs text-[var(--text-muted)] mb-3">{formatDate(camp.date)} · {camp.city}</p>
                <span className={`text-xs font-bold capitalize ${camp.status === 'upcoming' ? 'text-[var(--color-primary)]' : camp.status === 'completed' ? 'text-emerald-400' : 'text-red-400'}`}>
                  {camp.status}
                </span>
              </button>
            ))}
          </div>
        ) : (
          <div>
            <button onClick={() => { setSelectedCampId(null); setRegistrations([]); }} className="text-xs font-bold text-[var(--color-primary)] hover:underline mb-4 cursor-pointer">← Back to all camps</button>
            {selectedCamp && (
              <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl p-5 mb-6 shadow-sm">
                <h2 className="font-extrabold text-lg text-[var(--text-primary)]">{selectedCamp.name}</h2>
                <p className="text-xs text-[var(--text-muted)] mt-1">{selectedCamp.organization_name} · {formatDate(selectedCamp.date)} · {selectedCamp.city}</p>
                <div className="flex gap-4 mt-3 text-xs font-bold">
                  <span className="text-[var(--text-secondary)]">Registered: <span className="text-[var(--text-primary)]">{registrations.length}</span></span>
                  <span className="text-[var(--text-secondary)]">Attended: <span className="text-emerald-400">{attendedCount}</span></span>
                  <span className="text-[var(--text-secondary)]">No-show: <span className="text-red-400">{registrations.filter(r => r.attendance_status === 'no_show').length}</span></span>
                </div>
              </div>
            )}

            {regsLoading ? (
              <div className="flex justify-center py-12"><Spinner size="sm" /></div>
            ) : registrations.length === 0 ? (
              <Card><p className="text-sm text-[var(--text-muted)] text-center py-8">No donors registered yet.</p></Card>
            ) : (
              <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl overflow-hidden shadow-sm">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[var(--bg-surface-secondary)] border-b border-[var(--border-subtle)] text-[var(--text-muted)] uppercase tracking-wider font-bold text-[10px]">
                    <tr>
                      <th className="px-4 py-3">Donor</th>
                      <th className="px-4 py-3">Registered</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {registrations.map(reg => (
                      <tr key={reg.id} className="hover:bg-[var(--bg-surface-secondary)] transition-colors">
                        <td className="px-4 py-3 font-bold text-[var(--text-primary)]">{reg.users?.name || 'Unknown'}</td>
                        <td className="px-4 py-3 text-[var(--text-muted)]">{new Date(reg.registered_at).toLocaleDateString('en-IN')}</td>
                        <td className="px-4 py-3">
                          <span className={`font-bold capitalize ${reg.attendance_status === 'attended' ? 'text-emerald-400' : reg.attendance_status === 'no_show' ? 'text-red-400' : 'text-[var(--color-primary)]'}`}>
                            {reg.attendance_status === 'registered' ? 'Registered' : reg.attendance_status === 'attended' ? 'Attended' : 'No-show'}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right space-x-2">
                          {reg.attendance_status === 'registered' ? (
                            <>
                              <Button size="sm" variant="success" className="text-[10px] py-1 px-2" disabled={!!updatingId} loading={updatingId === reg.id} onClick={() => updateAttendance(reg.id, 'attended')}>Mark Attended</Button>
                              <Button size="sm" variant="danger" className="text-[10px] py-1 px-2" disabled={!!updatingId} loading={updatingId === reg.id} onClick={() => updateAttendance(reg.id, 'no_show')}>Mark No-show</Button>
                            </>
                          ) : (
                            <span className="text-[10px] text-[var(--text-muted)]">Finalized</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Create Camp Modal */}
        {showCreateModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={(e) => { if (e.target === e.currentTarget) setShowCreateModal(false); }}>
            <div className="bg-[#f8f6f3] dark:bg-[#12121a] border border-[rgba(0,0,0,0.08)] dark:border-[rgba(255,255,255,0.08)] rounded-2xl w-full max-w-2xl max-h-[92vh] overflow-y-auto shadow-2xl">
              <div className="p-6 border-b border-[rgba(0,0,0,0.08)] dark:border-[rgba(255,255,255,0.08)]">
                <div className="flex justify-between items-start gap-3">
                  <div>
                    <h2 className="text-2xl font-extrabold text-[#1a1a1a] dark:text-[#f0ede8] tracking-tight">Create Blood Camp</h2>
                    <p className="text-sm text-[#6a665d] dark:text-[#928e85] mt-1">Schedule a new donation event. All fields are required unless marked optional.</p>
                  </div>
                  <button onClick={() => setShowCreateModal(false)} className="text-[#6a665d] dark:text-[#928e85] hover:text-[#1a1a1a] dark:hover:text-[#f0ede8] transition-colors shrink-0" aria-label="Close">
                    <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2"><path d="M6 18L18 6M6 6l12 12" /></svg>
                  </button>
                </div>
              </div>
              <form onSubmit={handleCreateCamp} className="p-6 space-y-6" noValidate>
                {createError && (
                  <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-700/40 text-red-700 dark:text-red-300 rounded-xl p-4 text-sm font-medium">{createError}</div>
                )}

                {/* Basic Information */}
                <section aria-labelledby="camp-basic-heading">
                  <h3 id="camp-basic-heading" className="text-xs font-extrabold uppercase tracking-[0.12em] text-[var(--color-primary)] mb-4">Basic Information</h3>
                  <div className="grid sm:grid-cols-2 gap-4">
                    <div className="sm:col-span-2">
                      <label htmlFor="camp-name" className="block text-[11px] font-extrabold text-[var(--text-muted)] uppercase tracking-wider mb-1.5">Camp Name *</label>
                      <Input id="camp-name" type="text" name="name" value={formData.name} onChange={handleChange} placeholder="e.g., Summer Blood Drive 2025" required />
                    </div>
                    <div className="sm:col-span-2">
                      <label htmlFor="camp-org" className="block text-[11px] font-extrabold text-[var(--text-muted)] uppercase tracking-wider mb-1.5">Organization Name *</label>
                      <Input id="camp-org" type="text" name="organization_name" value={formData.organization_name} onChange={handleChange} placeholder="e.g., Rotary Club of Pune" required />
                    </div>
                  </div>
                </section>

                {/* When & Where */}
                <section aria-labelledby="camp-when-heading">
                  <h3 id="camp-when-heading" className="text-xs font-extrabold uppercase tracking-[0.12em] text-[var(--color-primary)] mb-4">When & Where</h3>
                  <div className="grid sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="camp-address" className="block text-[11px] font-extrabold text-[var(--text-muted)] uppercase tracking-wider mb-1.5">Address *</label>
                      <Input id="camp-address" type="text" name="address" value={formData.address} onChange={handleChange} placeholder="Full venue address" required />
                    </div>
                    <div>
                      <label htmlFor="camp-city" className="block text-[11px] font-extrabold text-[var(--text-muted)] uppercase tracking-wider mb-1.5">City *</label>
                      <Input id="camp-city" type="text" name="city" value={formData.city} onChange={handleChange} placeholder="e.g., Pune" required />
                    </div>
                    <div>
                      <label htmlFor="camp-date" className="block text-[11px] font-extrabold text-[var(--text-muted)] uppercase tracking-wider mb-1.5">Date *</label>
                      <Input id="camp-date" type="date" name="date" value={formData.date} onChange={handleChange} required min={new Date().toISOString().split('T')[0]} />
                    </div>
                    <div>
                      <label htmlFor="camp-start" className="block text-[11px] font-extrabold text-[var(--text-muted)] uppercase tracking-wider mb-1.5">Start Time *</label>
                      <Input id="camp-start" type="time" name="start_time" value={formData.start_time} onChange={handleChange} required />
                    </div>
                    <div>
                      <label htmlFor="camp-end" className="block text-[11px] font-extrabold text-[var(--text-muted)] uppercase tracking-wider mb-1.5">End Time *</label>
                      <Input id="camp-end" type="time" name="end_time" value={formData.end_time} onChange={handleChange} required />
                    </div>
                  </div>
                </section>

                {/* Donation Goal */}
                <section aria-labelledby="camp-goal-heading">
                  <h3 id="camp-goal-heading" className="text-xs font-extrabold uppercase tracking-[0.12em] text-[var(--color-primary)] mb-4">Donation Goal</h3>
                  <div className="grid sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="camp-target" className="block text-[11px] font-extrabold text-[var(--text-muted)] uppercase tracking-wider mb-1.5">Target Units *</label>
                      <Input id="camp-target" type="number" name="target_units" value={formData.target_units} onChange={handleChange} placeholder="50" min="1" required />
                    </div>
                    <div>
                      <label htmlFor="camp-contact-name" className="block text-[11px] font-extrabold text-[var(--text-muted)] uppercase tracking-wider mb-1.5">Contact Name *</label>
                      <Input id="camp-contact-name" type="text" name="contact_name" value={formData.contact_name} onChange={handleChange} placeholder="e.g., Dr. Rajesh Kumar" required />
                    </div>
                  </div>
                </section>

                {/* Details */}
                <section aria-labelledby="camp-details-heading">
                  <h3 id="camp-details-heading" className="text-xs font-extrabold uppercase tracking-[0.12em] text-[var(--color-primary)] mb-4">Details</h3>
                  <div className="grid sm:grid-cols-2 gap-4">
                    <div className="sm:col-span-2">
                      <label htmlFor="camp-desc" className="block text-[11px] font-extrabold text-[var(--text-muted)] uppercase tracking-wider mb-1.5">Description</label>
                      <textarea id="camp-desc" name="description" value={formData.description} onChange={handleChange} placeholder="Optional: Brief description of the camp, special notes, etc." className="w-full h-24 px-3 py-2.5 bg-[var(--bg-surface-secondary)] border border-[var(--border-subtle)] rounded-xl text-sm text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:ring-2 focus:ring-[var(--color-primary)]/20 focus:border-[var(--color-primary)] outline-none resize-none transition-all" />
                    </div>
                    <div>
                      <label htmlFor="camp-phone" className="block text-[11px] font-extrabold text-[var(--text-muted)] uppercase tracking-wider mb-1.5">Contact Phone *</label>
                      <Input id="camp-phone" type="tel" name="contact_phone" value={formData.contact_phone} onChange={handleChange} placeholder="e.g., +91 98765 43210" required />
                    </div>
                  </div>
                </section>

                <div className="flex justify-end gap-3 pt-4 border-t border-[var(--border-subtle)]">
                  <Button type="button" variant="secondary" onClick={() => setShowCreateModal(false)} disabled={creating}>Cancel</Button>
                  <Button type="submit" variant="primary" disabled={creating} loading={creating}>
                    {creating ? 'Creating…' : 'Create Camp'}
                  </Button>
                </div>
              </form>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};