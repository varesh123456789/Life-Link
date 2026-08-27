import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useAuth } from '../../context/AuthContext';
import { Input } from '../common/Input';
import { Select } from '../common/Select';
import { Button } from '../common/Button';
import { INDIAN_CITIES } from '../../utils/cities';

const hospitalAdminSchema = z.object({
  adminName: z.string().min(2, 'Name must be at least 2 characters'),
  adminEmail: z.string().email('Invalid email address'),
  password: z.string()
    .min(8, 'Password must be at least 8 characters')
    .regex(/[A-Z]/, 'Must contain at least one uppercase letter')
    .regex(/[a-z]/, 'Must contain at least one lowercase letter')
    .regex(/[0-9]/, 'Must contain at least one number'),
  confirmPassword: z.string(),
  adminPhone: z.string().regex(/^[0-9]{10}$/, 'Phone must be 10 digits'),
  hospitalName: z.string().min(2, 'Hospital name is required'),
  hospitalAddress: z.string().min(5, 'Address must be at least 5 characters'),
  hospitalCity: z.string().min(1, 'City is required'),
  hospitalPhone: z.string().regex(/^[0-9]{10,11}$/, 'Phone must be 10-11 digits'),
  licenseNumber: z.string().min(3, 'License number is required'),
}).refine((data) => data.password === data.confirmPassword, {
  message: "Passwords don't match",
  path: ['confirmPassword'],
});

export const HospitalAdminRegistrationForm = ({ onBack }) => {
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
    resolver: zodResolver(hospitalAdminSchema),
  });

  const onSubmit = async (data) => {
    setLoading(true);
    setError('');
    setSuccess('');

    try {
      const result = await signUp({
        email: data.adminEmail,
        password: data.password,
        userData: {
          name: data.adminName,
          phone: data.adminPhone,
          city: data.hospitalCity,
          hospital_name: data.hospitalName,
          address: data.hospitalAddress,
          license_number: data.licenseNumber,
        },
        role: 'hospital_admin',
      });

      if (!result.success) {
        throw new Error(result.error);
      }

      setSuccess(
        'Registration submitted! Your facility account is pending verification by a Super Administrator. Please check your email to verify your address.'
      );
      setTimeout(() => {
        navigate('/login');
      }, 5000);
    } catch (err) {
      console.error('Registration error:', err);
      setError(err.message || 'Registration failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-[var(--bg-surface)] rounded-3xl border border-[var(--border-subtle)] shadow-[var(--modal-shadow)] p-7 sm:p-9 text-[var(--text-primary)]">
      
      <div className="flex items-center justify-between pb-6 border-b border-[var(--border-subtle)] mb-6">
        <div className="flex items-center space-x-3.5">
          <div className="w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-2xl">
            🏥
          </div>
          <div>
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--text-primary)]">
              Hospital Facility Registration
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Register an institutional hospital to coordinate verified clinical blood requests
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

      {/* High-visibility notice banner */}
      <div className="bg-amber-500/10 border border-amber-500/20 text-amber-700 dark:text-amber-300 p-4 rounded-2xl mb-6 text-xs sm:text-sm font-medium flex items-start gap-3">
        <span className="text-lg leading-none">⚠️</span>
        <div>
          <p className="font-bold">Institutional Verification Required</p>
          <p className="text-xs opacity-90 mt-0.5">
            Hospital accounts require medical license verification by a Super Administrator before clinical request management is enabled.
          </p>
        </div>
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
        {/* Administrator Details */}
        <div className="mb-8">
          <div className="flex items-center space-x-2 pb-2 mb-4 border-b border-[var(--border-subtle)]">
            <span className="w-2 h-2 rounded-full bg-[#C8102E] dark:bg-[#E21A3A]" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
              1. Designated Hospital Administrator
            </h3>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            <Input
              label="Admin Full Name"
              register={register('adminName')}
              error={errors.adminName}
              required
              placeholder="e.g. Dr. Ramesh Gupta"
            />

            <Input
              label="Admin Official Email"
              type="email"
              register={register('adminEmail')}
              error={errors.adminEmail}
              required
              placeholder="dr.gupta@cityhospital.com"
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
              placeholder="Re-enter password"
            />

            <Input
              label="Admin Mobile Number"
              type="tel"
              register={register('adminPhone')}
              error={errors.adminPhone}
              required
              placeholder="10-digit mobile number"
            />
          </div>
        </div>

        {/* Hospital Facility Details */}
        <div className="mb-8">
          <div className="flex items-center space-x-2 pb-2 mb-4 border-b border-[var(--border-subtle)]">
            <span className="w-2 h-2 rounded-full bg-amber-500" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
              2. Clinical Facility Details
            </h3>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            <Input
              label="Hospital Name"
              register={register('hospitalName')}
              error={errors.hospitalName}
              required
              placeholder="e.g. City Apollo General Hospital"
            />

            <Input
              label="Hospital Landline / Reception Phone"
              type="tel"
              register={register('hospitalPhone')}
              error={errors.hospitalPhone}
              required
              placeholder="e.g. 08023456789"
            />

            <div className="md:col-span-2">
              <Input
                label="Full Hospital Address"
                register={register('hospitalAddress')}
                error={errors.hospitalAddress}
                required
                placeholder="Building No, Street, Landmark, Area"
              />
            </div>

            <Select
              label="City"
              options={INDIAN_CITIES}
              register={register('hospitalCity')}
              error={errors.hospitalCity}
              required
              placeholder="Select facility city"
            />

            <Input
              label="Medical License / Registration Number"
              register={register('licenseNumber')}
              error={errors.licenseNumber}
              required
              placeholder="e.g. NABH/2024/7890"
              helperText="Official license used by Super Admin for verification"
            />
          </div>
        </div>

        <div className="pt-6 border-t border-[var(--border-subtle)] flex flex-wrap gap-4">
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
            {loading ? 'Submitting Application…' : 'Submit Hospital Registration'}
          </Button>
        </div>
      </form>
    </div>
  );
};
