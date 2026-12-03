import React, { useState, useEffect, useCallback } from 'react';
import { supabase } from '../../lib/supabaseClient';
import { useAuth } from '../../context/AuthContext';
import { Navbar } from '../../components/common/Navbar';
import { Card } from '../../components/common/Card';
import { Button } from '../../components/common/Button';
import { Spinner } from '../../components/common/Spinner';
import { Input } from '../../components/common/Input';
import { Select } from '../../components/common/Select';
import { autoCorrectText, handleSpaceAutoCorrect } from '../../utils/textAutoCorrect';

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
    google_maps_url: '',
    date: '',
    start_time: '09:00',
    end_time: '17:00',
    target_units: '50',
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
    
    // Mandatory Google Maps Link
    if (!formData.google_maps_url.trim()) {
      errors.push('Google Maps location link is required so donors can navigate to the camp');
    } else {
      const gmapsVal = formData.google_maps_url.trim();
      const isGmaps = /^https?:\/\/(?:(?:www|maps)\.)?(?:google\.[a-z.]+\/maps|maps\.app\.goo\.gl|goo\.gl\/maps)/i.test(gmapsVal);
      if (!isGmaps) {
        errors.push('Location link must be a valid Google Maps URL (e.g. https://maps.app.goo.gl/... or https://google.com/maps/...)');
      }
    }
    
    if (!formData.date) {
      errors.push('Date is required');
    } else {
      // Date bounds - strictly between today and max 1 year in future
      const today = new Date().toISOString().split('T')[0];
      const maxFutureDate = new Date();
      maxFutureDate.setFullYear(maxFutureDate.getFullYear() + 1);
      const maxDateStr = maxFutureDate.toISOString().split('T')[0];

      if (formData.date < today) {
        errors.push('Camp date cannot be in the past');
      } else if (formData.date > maxDateStr) {
        errors.push('Camp date cannot exceed 1 year into the future');
      }
    }
    
    if (!formData.start_time) errors.push('Start Time is required');
    if (!formData.end_time) errors.push('End Time is required');
    if (!formData.contact_name.trim()) errors.push('Contact Name is required');
    if (!formData.contact_phone.trim()) errors.push('Contact Phone is required');
    if (!formData.target_units || parseInt(formData.target_units) <= 0) errors.push('Target Units must be a positive number');

    // Time validation
    if (formData.start_time && formData.end_time && formData.start_time >= formData.end_time) {
      errors.push('End Time must be after Start Time');
    }

    if (errors.length > 0) {
      setCreateError(errors.join('. '));
      setCreating(false);
      return;
    }

    // Package Google Maps URL into description cleanly for universal database support
    let finalDescription = formData.description.trim();
    if (formData.google_maps_url.trim()) {
      const gmapsLine = `[Google Maps](${formData.google_maps_url.trim()})`;
      finalDescription = finalDescription ? `${finalDescription}\n\n${gmapsLine}` : gmapsLine;
    }

    try {
      const { data, error } = await supabase
        .from('blood_camps')
        .insert({
          organizer_id: userProfile.id,
          organization_name: formData.organization_name.trim(),
          name: formData.name.trim(),
          description: finalDescription || null,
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
        name: '', organization_name: '', description: '', address: '', city: '', google_maps_url: '',
        date: '', start_time: '09:00', end_time: '17:00', target_units: '50',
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
    const { name, value, selectionStart } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));

    // Instant space-triggered autocorrect on text fields
    if (['name', 'organization_name', 'address', 'city', 'contact_name', 'description'].includes(name)) {
      const result = handleSpaceAutoCorrect(value, selectionStart);
      if (result) {
        setFormData(prev => ({ ...prev, [name]: result.newText }));
        // Preserve user's cursor position after replacement
        const target = e.target;
        requestAnimationFrame(() => {
          if (target && target.setSelectionRange) {
            target.setSelectionRange(result.newCursorPos, result.newCursorPos);
          }
        });
      }
    }
  };

  // Blur-triggered autocorrect (catches the very last word if user tabs or clicks away without pressing space)
  const handleBlurAutoCorrect = (e) => {
    const { name, value } = e.target;
    if (['name', 'organization_name', 'address', 'city', 'contact_name', 'description'].includes(name)) {
      const corrected = autoCorrectText(value);
      if (corrected !== value) {
        setFormData(prev => ({ ...prev, [name]: corrected }));
      }
    }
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
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight mb-1">Camp organizer dashboard</h1>
            <p className="text-[var(--text-secondary)] text-sm">Manage attendance and schedule blood donation drives</p>
          </div>
          <Button
            variant="primary"
            size="md"
            onClick={() => setShowCreateModal(true)}
            disabled={creating}
            loading={creating}
            className="inline-flex items-center gap-2"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M5 12h14M12 5v14" />
            </svg>
            <span>Create blood camp</span>
          </Button>
        </div>

        {loading ? (
          <div className="flex justify-center py-16"><Spinner size="md" /></div>
        ) : camps.length === 0 ? (
          <Card className="text-center py-12 rounded-xl">
            <p className="text-sm text-[var(--text-muted)] mb-4">No camps organized yet</p>
            <Button variant="primary" onClick={() => setShowCreateModal(true)}>Create your first camp</Button>
          </Card>
        ) : !selectedCampId ? (
          <div className="grid md:grid-cols-2 gap-4">
            {camps.map(camp => (
              <button
                key={camp.id}
                type="button"
                onClick={() => openCamp(camp.id)}
                className="text-left bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-xl p-5 hover:border-[var(--color-primary)] transition-colors duration-150 cursor-pointer"
              >
                <div className="flex justify-between items-start gap-3 mb-2">
                  <h2 className="font-medium text-base text-[var(--text-primary)] truncate">{camp.name}</h2>
                  <span className={`inline-flex items-center gap-1.5 text-xs font-medium shrink-0 ${camp.verified ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}>
                    <span className={`w-1.5 h-1.5 rounded-full ${camp.verified ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                    {camp.verified ? 'Verified' : 'Pending'}
                  </span>
                </div>
                <p className="text-xs text-[var(--text-muted)] tabular-nums mb-3">{formatDate(camp.date)} · {camp.city}</p>
                <span className={`text-xs font-medium capitalize ${camp.status === 'upcoming' ? 'text-[var(--color-primary)]' : camp.status === 'completed' ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-500'}`}>
                  {camp.status}
                </span>
              </button>
            ))}
          </div>
        ) : (
          <div>
            <button
              type="button"
              onClick={() => { setSelectedCampId(null); setRegistrations([]); }}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] mb-4 cursor-pointer transition-colors duration-150"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="m12 19-7-7 7-7M19 12H5" />
              </svg>
              <span>Back to all camps</span>
            </button>
            {selectedCamp && (
              <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-xl p-5 mb-6">
                <h2 className="font-semibold text-lg text-[var(--text-primary)]">{selectedCamp.name}</h2>
                <p className="text-xs text-[var(--text-muted)] tabular-nums mt-1">{selectedCamp.organization_name} · {formatDate(selectedCamp.date)} · {selectedCamp.city}</p>
                <div className="flex flex-wrap gap-6 mt-4 pt-3 border-t border-[var(--border-subtle)] text-xs font-medium">
                  <span className="text-[var(--text-secondary)]">Registered <span className="text-[var(--text-primary)] tabular-nums ml-1">{registrations.length}</span></span>
                  <span className="text-[var(--text-secondary)]">Attended <span className="text-emerald-600 dark:text-emerald-400 tabular-nums ml-1">{attendedCount}</span></span>
                  <span className="text-[var(--text-secondary)]">No-show <span className="text-red-500 tabular-nums ml-1">{registrations.filter(r => r.attendance_status === 'no_show').length}</span></span>
                </div>
              </div>
            )}

            {regsLoading ? (
              <div className="flex justify-center py-12"><Spinner size="sm" /></div>
            ) : registrations.length === 0 ? (
              <Card className="rounded-xl"><p className="text-sm text-[var(--text-muted)] text-center py-8">No donors registered yet</p></Card>
            ) : (
              <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-xl overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[var(--bg-surface-secondary)] border-b border-[var(--border-subtle)] text-[var(--text-muted)] font-medium text-xs">
                    <tr>
                      <th className="px-4 py-3">Donor</th>
                      <th className="px-4 py-3">Registered</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {registrations.map(reg => (
                      <tr key={reg.id} className="hover:bg-[var(--bg-surface-secondary)]/60 transition-colors duration-150">
                        <td className="px-4 py-3.5 font-medium text-[var(--text-primary)]">
                          {reg.users?.name || reg.users?.email || (reg.donor_id ? `Donor (${reg.donor_id.slice(0, 8)})` : 'Anonymous Donor')}
                        </td>
                        <td className="px-4 py-3.5 tabular-nums text-[var(--text-muted)]">{new Date(reg.registered_at).toLocaleDateString('en-IN')}</td>
                        <td className="px-4 py-3.5">
                          <span className={`font-medium capitalize ${reg.attendance_status === 'attended' ? 'text-emerald-600 dark:text-emerald-400' : reg.attendance_status === 'no_show' ? 'text-red-500' : 'text-[var(--color-primary)]'}`}>
                            {reg.attendance_status === 'registered' ? 'Registered' : reg.attendance_status === 'attended' ? 'Attended' : 'No-show'}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-right space-x-2">
                          {reg.attendance_status === 'registered' ? (
                            <>
                              <Button size="sm" variant="success" className="text-xs py-1 px-2.5" disabled={!!updatingId} loading={updatingId === reg.id} onClick={() => updateAttendance(reg.id, 'attended')}>Mark attended</Button>
                              <Button size="sm" variant="danger" className="text-xs py-1 px-2.5" disabled={!!updatingId} loading={updatingId === reg.id} onClick={() => updateAttendance(reg.id, 'no_show')}>Mark no-show</Button>
                            </>
                          ) : (
                            <span className="text-xs text-[var(--text-muted)]">Finalized</span>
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
          <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/70" onClick={(e) => { if (e.target === e.currentTarget) setShowCreateModal(false); }}>
            <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-xl w-full max-w-6xl max-h-[96vh] flex flex-col overflow-hidden">
              
              {/* Modal Header */}
              <div className="px-6 py-4 border-b border-[var(--border-subtle)] flex justify-between items-center gap-4 shrink-0">
                <div>
                  <h2 className="text-lg font-semibold text-[var(--text-primary)] tracking-tight">Create blood donation camp</h2>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5">Enter details below to schedule an accredited donation drive</p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-secondary)] transition-colors duration-150 shrink-0 cursor-pointer"
                  aria-label="Close"
                >
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg>
                </button>
              </div>

              {/* Modal Body */}
              <form onSubmit={handleCreateCamp} className="p-5 sm:p-6 flex flex-col justify-between overflow-y-auto lg:overflow-visible space-y-4" noValidate>
                {createError && (
                  <div className="bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400 rounded-lg p-3 text-xs font-medium">
                    {createError}
                  </div>
                )}

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 lg:gap-6 items-start">
                  {/* Left Column */}
                  <div className="space-y-4">
                    <section aria-labelledby="camp-basic-heading" className="bg-[var(--bg-surface-secondary)]/30 p-4 rounded-xl border border-[var(--border-subtle)] space-y-3">
                      <h3 id="camp-basic-heading" className="text-xs font-medium text-[var(--text-secondary)]">
                        1. Camp identification
                      </h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label htmlFor="camp-name" className="block text-xs font-medium text-[var(--text-primary)] mb-1">Camp name *</label>
                          <Input id="camp-name" type="text" name="name" value={formData.name} onChange={handleChange} onBlur={handleBlurAutoCorrect} placeholder="e.g. Pune City Blood Drive" required className="h-9 text-xs bg-[var(--bg-surface)]" />
                        </div>
                        <div>
                          <label htmlFor="camp-org" className="block text-xs font-medium text-[var(--text-primary)] mb-1">Camp organization *</label>
                          <Input id="camp-org" type="text" name="organization_name" value={formData.organization_name} onChange={handleChange} onBlur={handleBlurAutoCorrect} placeholder="e.g. Rotary Club" required className="h-9 text-xs bg-[var(--bg-surface)]" />
                        </div>
                      </div>
                    </section>

                    <section aria-labelledby="camp-where-heading" className="bg-[var(--bg-surface-secondary)]/30 p-4 rounded-xl border border-[var(--border-subtle)] space-y-3">
                      <h3 id="camp-where-heading" className="text-xs font-medium text-[var(--text-secondary)]">
                        2. Venue and navigation
                      </h3>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="sm:col-span-2">
                          <label htmlFor="camp-address" className="block text-xs font-medium text-[var(--text-primary)] mb-1">Venue address *</label>
                          <Input id="camp-address" type="text" name="address" value={formData.address} onChange={handleChange} onBlur={handleBlurAutoCorrect} placeholder="Auditorium, road, or center" required className="h-9 text-xs bg-[var(--bg-surface)]" />
                        </div>
                        <div>
                          <label htmlFor="camp-city" className="block text-xs font-medium text-[var(--text-primary)] mb-1">City *</label>
                          <Input id="camp-city" type="text" name="city" value={formData.city} onChange={handleChange} onBlur={handleBlurAutoCorrect} placeholder="e.g. Pune" required className="h-9 text-xs bg-[var(--bg-surface)]" />
                        </div>
                        <div className="sm:col-span-3">
                          <label htmlFor="camp-maps" className="block text-xs font-medium text-[var(--text-primary)] mb-1 flex items-center justify-between">
                            <span>Google Maps link *</span>
                            <span className="text-xs text-[var(--text-muted)] font-normal">Valid Google Maps URL</span>
                          </label>
                          <Input id="camp-maps" type="url" name="google_maps_url" value={formData.google_maps_url} onChange={handleChange} placeholder="https://maps.app.goo.gl/..." required className="h-9 text-xs bg-[var(--bg-surface)]" />
                        </div>
                      </div>
                    </section>

                    <section aria-labelledby="camp-notes-heading" className="bg-[var(--bg-surface-secondary)]/30 p-4 rounded-xl border border-[var(--border-subtle)] space-y-2">
                      <label htmlFor="camp-desc" className="block text-xs font-medium text-[var(--text-primary)]">
                        Donor notes and eligibility (optional)
                      </label>
                      <textarea
                        id="camp-desc"
                        name="description"
                        value={formData.description}
                        onChange={handleChange}
                        onBlur={handleBlurAutoCorrect}
                        placeholder="Refreshments provided, parking directions"
                        className="w-full h-14 px-3 py-1.5 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-lg text-xs text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:ring-2 focus:ring-[var(--color-primary)]/20 focus:border-[var(--color-primary)] outline-none resize-none transition-colors duration-150"
                      />
                    </section>
                  </div>

                  {/* Right Column */}
                  <div className="space-y-4">
                    <section aria-labelledby="camp-schedule-heading" className="bg-[var(--bg-surface-secondary)]/30 p-4 rounded-xl border border-[var(--border-subtle)] space-y-3">
                      <h3 id="camp-schedule-heading" className="text-xs font-medium text-[var(--text-secondary)]">
                        3. Schedule and timings
                      </h3>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label htmlFor="camp-date" className="block text-xs font-medium text-[var(--text-primary)] mb-1">Camp date *</label>
                          <Input
                            id="camp-date"
                            type="date"
                            name="date"
                            value={formData.date}
                            onChange={handleChange}
                            required
                            min={new Date().toISOString().split('T')[0]}
                            max={(() => {
                              const d = new Date();
                              d.setFullYear(d.getFullYear() + 1);
                              return d.toISOString().split('T')[0];
                            })()}
                            className="h-9 text-xs bg-[var(--bg-surface)] tabular-nums"
                          />
                        </div>
                        <div>
                          <label htmlFor="camp-start-time" className="block text-xs font-medium text-[var(--text-primary)] mb-1">Start time *</label>
                          <div className="relative">
                            <select
                              id="camp-start-time"
                              name="start_time"
                              value={formData.start_time}
                              onChange={handleChange}
                              className="w-full h-9 px-2.5 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-lg text-xs font-medium tabular-nums text-[var(--text-primary)] focus:ring-2 focus:ring-[var(--color-primary)]/20 focus:border-[var(--color-primary)] outline-none cursor-pointer appearance-none"
                            >
                              {Array.from({ length: 24 }).map((_, hour) => {
                                const hStr = hour.toString().padStart(2, '0');
                                const ampm = hour >= 12 ? 'PM' : 'AM';
                                const displayH = hour % 12 || 12;
                                return (
                                  <React.Fragment key={hour}>
                                    <option value={`${hStr}:00`}>{displayH}:00 {ampm}</option>
                                    <option value={`${hStr}:30`}>{displayH}:30 {ampm}</option>
                                  </React.Fragment>
                                );
                              })}
                            </select>
                            <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-[var(--text-muted)]">▾</span>
                          </div>
                        </div>
                        <div>
                          <label htmlFor="camp-end-time" className="block text-xs font-medium text-[var(--text-primary)] mb-1">End time *</label>
                          <div className="relative">
                            <select
                              id="camp-end-time"
                              name="end_time"
                              value={formData.end_time}
                              onChange={handleChange}
                              className="w-full h-9 px-2.5 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-lg text-xs font-medium tabular-nums text-[var(--text-primary)] focus:ring-2 focus:ring-[var(--color-primary)]/20 focus:border-[var(--color-primary)] outline-none cursor-pointer appearance-none"
                            >
                              {Array.from({ length: 24 }).map((_, hour) => {
                                const hStr = hour.toString().padStart(2, '0');
                                const ampm = hour >= 12 ? 'PM' : 'AM';
                                const displayH = hour % 12 || 12;
                                return (
                                  <React.Fragment key={hour}>
                                    <option value={`${hStr}:00`}>{displayH}:00 {ampm}</option>
                                    <option value={`${hStr}:30`}>{displayH}:30 {ampm}</option>
                                  </React.Fragment>
                                );
                              })}
                            </select>
                            <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-[var(--text-muted)]">▾</span>
                          </div>
                        </div>
                      </div>
                    </section>

                    <section aria-labelledby="camp-target-heading" className="bg-[var(--bg-surface-secondary)]/30 p-4 rounded-xl border border-[var(--border-subtle)] space-y-3">
                      <h3 id="camp-target-heading" className="text-xs font-medium text-[var(--text-secondary)]">
                        4. Target units
                      </h3>
                      <div>
                        <Input
                          id="camp-target"
                          type="number"
                          name="target_units"
                          value={formData.target_units}
                          onChange={handleChange}
                          onWheel={(e) => e.target.blur()}
                          placeholder="50"
                          min="1"
                          max="5000"
                          required
                          className="h-9 w-full sm:w-48 text-xs bg-[var(--bg-surface)] font-medium tabular-nums"
                        />
                      </div>
                    </section>

                    <section aria-labelledby="camp-contact-heading" className="bg-[var(--bg-surface-secondary)]/30 p-4 rounded-xl border border-[var(--border-subtle)] space-y-3">
                      <h3 id="camp-contact-heading" className="text-xs font-medium text-[var(--text-secondary)]">
                        5. Contact person
                      </h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label htmlFor="camp-contact-name" className="block text-xs font-medium text-[var(--text-primary)] mb-1">Coordinator name *</label>
                          <Input id="camp-contact-name" type="text" name="contact_name" value={formData.contact_name} onChange={handleChange} onBlur={handleBlurAutoCorrect} placeholder="e.g. Dr. Rajesh Kumar" required className="h-9 text-xs bg-[var(--bg-surface)]" />
                        </div>
                        <div>
                          <label htmlFor="camp-phone" className="block text-xs font-medium text-[var(--text-primary)] mb-1">Emergency phone *</label>
                          <Input id="camp-phone" type="tel" name="contact_phone" value={formData.contact_phone} onChange={handleChange} placeholder="+91 98765 43210" required className="h-9 text-xs bg-[var(--bg-surface)] tabular-nums" />
                        </div>
                      </div>
                    </section>
                  </div>
                </div>

                {/* Footer Actions */}
                <div className="flex items-center justify-between pt-3 border-t border-[var(--border-subtle)] shrink-0">
                  <div className="text-xs text-[var(--text-muted)] hidden sm:block">
                    Camps are submitted for verification before appearing publicly
                  </div>
                  <div className="flex items-center gap-2.5 ml-auto">
                    <Button type="button" variant="secondary" onClick={() => setShowCreateModal(false)} disabled={creating} className="h-9 px-4 text-xs font-medium">
                      Cancel
                    </Button>
                    <Button type="submit" variant="primary" disabled={creating} loading={creating} className="h-9 px-5 text-xs font-medium">
                      {creating ? 'Submitting…' : 'Create camp'}
                    </Button>
                  </div>
                </div>
              </form>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};