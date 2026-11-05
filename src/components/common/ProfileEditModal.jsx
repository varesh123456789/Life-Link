import { useState, useEffect } from 'react';
import { supabase } from '../../lib/supabaseClient';
import { INDIAN_CITIES } from '../../utils/cities';
import { BLOOD_GROUPS } from '../../utils/bloodGroups';
import { Button } from './Button';

export const ProfileEditModal = ({
  isOpen,
  onClose,
  userProfile,
  donorProfile,
  onProfileUpdated,
}) => {
  const [phone, setPhone] = useState(userProfile?.phone || '');
  const [city, setCity] = useState(userProfile?.city || '');
  const [bloodGroup, setBloodGroup] = useState(donorProfile?.blood_group || '');
  const [availability, setAvailability] = useState(donorProfile?.availability ?? true);
  const [availabilityModified, setAvailabilityModified] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Synchronize state whenever the modal opens or input props update
  useEffect(() => {
    if (isOpen) {
      setPhone(userProfile?.phone || '');
      setCity(userProfile?.city || '');
      setBloodGroup(donorProfile?.blood_group || '');
      setAvailability(donorProfile?.availability ?? true);
      setAvailabilityModified(false);
      setError('');
      setSuccessMsg('');
    }
  }, [isOpen, userProfile, donorProfile]);

  if (!isOpen) return null;

  const isDonor = userProfile?.role === 'donor';

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');

    if (!phone.trim()) {
      setError('Phone number is required.');
      return;
    }
    if (!city) {
      setError('Please select a city.');
      return;
    }
    if (isDonor && !bloodGroup) {
      setError('Please select a blood group.');
      return;
    }

    setSaving(true);
    try {
      // 1. Update public.users
      const { error: userError } = await supabase
        .from('users')
        .update({
          phone: phone.trim(),
          city: city,
        })
        .eq('id', userProfile.id);

      if (userError) throw userError;

      // 2. If donor, update public.donor_profiles
      if (isDonor) {
        const donorUpdates = {
          blood_group: bloodGroup,
        };
        // Preserve newer availability settings unless explicitly toggled in this session
        if (availabilityModified) {
          donorUpdates.availability = availability;
        }

        const { error: donorError } = await supabase
          .from('donor_profiles')
          .update(donorUpdates)
          .eq('user_id', userProfile.id);

        if (donorError) throw donorError;
      }

      setSuccessMsg('Profile updated successfully!');
      if (onProfileUpdated) {
        await onProfileUpdated();
      }
      setTimeout(() => {
        onClose();
      }, 700);
    } catch (err) {
      console.error('Error updating profile:', err);
      setError(err.message || 'Failed to update profile. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
      <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl max-w-lg w-full p-6 sm:p-8 shadow-[var(--modal-shadow)] relative overflow-hidden text-[var(--text-primary)]">
        
        <div className="flex items-center justify-between pb-4 border-b border-[var(--border-subtle)] mb-6">
          <div>
            <h3 className="text-xl font-bold tracking-tight text-[var(--text-primary)]">
              Edit Profile
            </h3>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">Update your contact and network details</p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close modal"
            className="text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors p-1.5 rounded-lg hover:bg-[var(--bg-surface-secondary)] cursor-pointer"
          >
            ✕
          </button>
        </div>

        {error && (
          <div className="app-status-danger px-4 py-3 rounded-md border mb-4 text-xs font-medium">
            {error}
          </div>
        )}

        {successMsg && (
          <div className="app-status-success px-4 py-3 rounded-md border mb-4 text-xs font-medium">
            ✓ {successMsg}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Full Name (Read-only) */}
          <div>
            <label className="block text-xs font-bold text-[var(--text-secondary)] uppercase tracking-wider mb-1.5">
              Full Name
            </label>
            <input
              type="text"
              disabled
              value={userProfile?.name || ''}
              className="w-full px-4 py-2.5 bg-[var(--bg-surface-secondary)] border border-[var(--border-subtle)] rounded-md text-[var(--text-muted)] cursor-not-allowed text-sm font-medium"
            />
          </div>

          {/* Email (Read-only) */}
          <div>
            <label className="block text-xs font-bold text-[var(--text-secondary)] uppercase tracking-wider mb-1.5">
              Email Address
            </label>
            <input
              type="email"
              disabled
              value={userProfile?.email || ''}
              className="w-full px-4 py-2.5 bg-[var(--bg-surface-secondary)] border border-[var(--border-subtle)] rounded-md text-[var(--text-muted)] cursor-not-allowed text-sm font-medium font-mono"
            />
          </div>

          {/* Phone */}
          <div>
            <label className="block text-xs font-bold text-[var(--text-secondary)] uppercase tracking-wider mb-1.5">
              Phone Number <span className="text-[var(--color-primary)]">*</span>
            </label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="e.g. 9876543210"
              className="w-full px-4 py-2.5 bg-[var(--bg-surface)] border border-[var(--border-medium)] rounded-md text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:ring-2 focus:ring-[var(--color-primary)]/20 focus:border-[var(--color-primary)] outline-none transition-all text-sm font-medium"
            />
          </div>

          {/* City */}
          <div>
            <label className="block text-xs font-bold text-[var(--text-secondary)] uppercase tracking-wider mb-1.5">
              Designated City <span className="text-[var(--color-primary)]">*</span>
            </label>
            <select
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="w-full px-4 py-2.5 bg-[var(--bg-surface)] border border-[var(--border-medium)] rounded-md text-[var(--text-primary)] focus:ring-2 focus:ring-[var(--color-primary)]/20 focus:border-[var(--color-primary)] outline-none transition-all text-sm font-medium cursor-pointer"
            >
              <option value="" className="text-[var(--text-muted)]">Select your city</option>
              {INDIAN_CITIES.map((c) => (
                <option key={c} value={c} className="text-[var(--text-primary)] bg-[var(--bg-surface)]">
                  {c}
                </option>
              ))}
            </select>
          </div>

          {/* Donor specific fields */}
          {isDonor && (
            <>
              <div>
                <label className="block text-xs font-bold text-[var(--text-secondary)] uppercase tracking-wider mb-1.5">
                  Blood Group <span className="text-[var(--color-primary)]">*</span>
                </label>
                <select
                  value={bloodGroup}
                  onChange={(e) => setBloodGroup(e.target.value)}
                  className="w-full px-4 py-2.5 bg-[var(--bg-surface)] border border-[var(--border-medium)] rounded-md text-[var(--text-primary)] focus:ring-2 focus:ring-[var(--color-primary)]/20 focus:border-[var(--color-primary)] outline-none transition-all text-sm font-medium cursor-pointer"
                >
                  <option value="" className="text-[var(--text-muted)]">Select blood group</option>
                  {BLOOD_GROUPS.map((bg) => (
                    <option key={bg} value={bg} className="text-[var(--text-primary)] bg-[var(--bg-surface)]">
                      {bg}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center justify-between p-3.5 bg-[var(--bg-surface-secondary)] rounded-md border border-[var(--border-subtle)]">
                <div>
                  <p className="text-sm font-bold text-[var(--text-primary)]">Donation Availability</p>
                  <p className="text-xs text-[var(--text-muted)]">Ready for emergency match alerts</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setAvailability(!availability);
                    setAvailabilityModified(true);
                  }}
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none cursor-pointer ${
                    availability ? 'bg-[var(--color-success)]' : 'bg-[var(--border-medium)]'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-md transition-transform ${
                      availability ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
            </>
          )}

          <div className="flex gap-3 pt-6 border-t border-[var(--border-subtle)] mt-6">
            <Button
              type="button"
              variant="secondary"
              className="flex-1 text-sm py-2"
              onClick={onClose}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              className="flex-1 text-sm py-2"
              disabled={saving}
            >
              {saving ? 'Saving…' : 'Save Changes'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};
