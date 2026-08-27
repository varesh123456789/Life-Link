import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useAuth } from '../../context/AuthContext';
import { Input } from '../common/Input';
import { Select } from '../common/Select';
import { Button } from '../common/Button';
import { BLOOD_GROUPS } from '../../utils/bloodGroups';
import { INDIAN_CITIES } from '../../utils/cities';
import { calculateAge } from '../../utils/ageCalculator';

const donorSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters'),
  email: z.string().email('Invalid email address'),
  password: z.string()
    .min(8, 'Password must be at least 8 characters')
    .regex(/[A-Z]/, 'Must contain at least one uppercase letter')
    .regex(/[a-z]/, 'Must contain at least one lowercase letter')
    .regex(/[0-9]/, 'Must contain at least one number'),
  confirmPassword: z.string(),
  phone: z.string().regex(/^[0-9]{10}$/, 'Phone must be 10 digits'),
  city: z.string().min(1, 'City is required'),
  bloodGroup: z.enum(['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'], {
    errorMap: () => ({ message: 'Please select a blood group' }),
  }),
  dateOfBirth: z.string().min(1, 'Date of birth is required'),
  lastDonationDate: z.string().optional(),
}).refine((data) => data.password === data.confirmPassword, {
  message: "Passwords don't match",
  path: ['confirmPassword'],
}).refine((data) => {
  if (data.dateOfBirth) {
    const age = calculateAge(data.dateOfBirth);
    return age >= 18;
  }
  return true;
}, {
  message: 'You must be at least 18 years old to register as a donor',
  path: ['dateOfBirth'],
});

export const DonorRegistrationForm = ({ onBack }) => {
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);
  const { signUp } = useAuth();
  const navigate = useNavigate();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(donorSchema),
  });

  const onSubmit = async (data) => {
    setLoading(true);
    setError('');
    setSuccess('');

    try {
      const result = await signUp({
        email: data.email,
        password: data.password,
        userData: {
          name: data.name,
          phone: data.phone,
          city: data.city,
          blood_group: data.bloodGroup,
          date_of_birth: data.dateOfBirth,
          last_donation_date: data.lastDonationDate || null,
        },
        role: 'donor',
      });

      if (!result.success) {
        throw new Error(result.error);
      }

      setSuccess('Registration successful! Please check your email to verify your account.');
      setTimeout(() => {
        navigate('/login');
      }, 3000);
    } catch (err) {
      console.error('Registration error:', err);
      setError(err.message || 'Registration failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-[var(--bg-surface)] rounded-3xl border border-[var(--border-subtle)] shadow-[var(--modal-shadow)] p-7 sm:p-9 text-[var(--text-primary)]">
      
      <div className="flex items-center justify-between pb-6 border-b border-[var(--border-subtle)] mb-8">
        <div className="flex items-center space-x-3.5">
          <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-2xl">
            👤
          </div>
          <div>
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--text-primary)]">
              Donor Registration
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Join the voluntary network to help patients during emergencies
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onBack}
          className="text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors py-1.5 px-3 rounded-lg hover:bg-[var(--bg-surface-secondary)] cursor-pointer"
        >
          ← Change Role
        </button>
      </div>

      {error && (
        <div className="bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400 px-4 py-3 rounded-xl mb-6 text-xs sm:text-sm font-medium flex items-start gap-2">
          <span className="text-base leading-none">⚠</span>
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 px-4 py-3 rounded-xl mb-6 text-xs sm:text-sm font-medium flex items-start gap-2">
          <span className="text-base leading-none">✓</span>
          <span>{success}</span>
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)}>
        <div className="grid md:grid-cols-2 gap-4">
          <Input
            label="Full Name"
            register={register('name')}
            error={errors.name}
            required
            placeholder="e.g. Rahul Sharma"
          />

          <Input
            label="Email Address"
            type="email"
            register={register('email')}
            error={errors.email}
            required
            placeholder="rahul@example.com"
          />

          <Input
            label="Password"
            type="password"
            register={register('password')}
            error={errors.password}
            required
            placeholder="Min 8 chars, uppercase, digit"
          />

          <Input
            label="Confirm Password"
            type="password"
            register={register('confirmPassword')}
            error={errors.confirmPassword}
            required
            placeholder="Re-enter your password"
          />

          <Input
            label="Phone Number"
            type="tel"
            register={register('phone')}
            error={errors.phone}
            required
            placeholder="10-digit mobile number"
          />

          <Select
            label="City"
            options={INDIAN_CITIES}
            register={register('city')}
            error={errors.city}
            required
            placeholder="Select your city"
          />

          <Select
            label="Blood Group"
            options={BLOOD_GROUPS}
            register={register('bloodGroup')}
            error={errors.bloodGroup}
            required
            placeholder="Select your blood group"
          />

          <Input
            label="Date of Birth"
            type="date"
            register={register('dateOfBirth')}
            error={errors.dateOfBirth}
            required
            helperText="Must be 18 years or older to donate"
          />

          <div className="md:col-span-2">
            <Input
              label="Last Donation Date (Optional)"
              type="date"
              register={register('lastDonationDate')}
              error={errors.lastDonationDate}
              max={new Date().toISOString().split('T')[0]}
              helperText="Leave empty if this is your first time donating"
            />
          </div>
        </div>

        <div className="mt-8 pt-6 border-t border-[var(--border-subtle)] flex flex-wrap gap-4">
          <Button
            type="button"
            variant="secondary"
            onClick={onBack}
            className="flex-1 text-sm py-2.5"
          >
            ← Back
          </Button>
          <Button
            type="submit"
            variant="primary"
            disabled={loading}
            className="flex-2 text-sm py-2.5 shadow-md font-bold"
          >
            {loading ? 'Creating Account…' : 'Register as Blood Donor'}
          </Button>
        </div>
      </form>
    </div>
  );
};
